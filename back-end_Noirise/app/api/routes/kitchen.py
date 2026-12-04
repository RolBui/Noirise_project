from __future__ import annotations

from datetime import datetime, timedelta, timezone
from hashlib import sha1
import secrets

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app import models, schemas
from app.core.auth import (
    AuthenticatedUser,
    canonical_role,
    expand_permissions,
    require_internal_user,
    role_permissions,
)
from app.db.session import get_db
from app.promotion_service import catalog_menu_prices, quote_order, release_order_promotion
from app.services import get_default_branch, record_pos_sale_consumption
from app.table_service import (
    ACTIVE_SESSION_STATUSES,
    active_table_session,
    checkout_table_session,
    default_table_dimensions,
    ensure_floor_plan,
    mark_session_paid,
    mark_table_cleaned,
    next_auto_table_position,
    checkin_reserved_table,
    open_table_session,
    reserve_table_session,
    record_table_event,
    request_session_payment,
    resume_session_ordering,
    save_area_layout,
    serialize_floor_plan,
    serialize_pos_table,
    transfer_table_session,
    update_session_guests,
)


router = APIRouter()

KITCHEN_ROLES = {
    "admin",
    "branch_manager",
    "kitchen_staff",
    "cashier",
    "server",
}
KITCHEN_MANAGER_ROLES = {"admin", "branch_manager", "kitchen_staff"}
POS_ROLES = {"admin", "branch_manager", "cashier", "server"}
# Cấu hình sơ đồ/khu/bàn là quyền quản trị vận hành, không phải thao tác thu ngân.
POS_SHIFT_MANAGER_ROLES = {"admin", "branch_manager"}

def context_role(context: AuthenticatedUser) -> str:
    membership = context.restaurant_membership
    return canonical_role(membership.role if membership else context.user.account_type)


def utc_iso(value: datetime | None) -> str | None:
    """Serialize the existing UTC-naive database timestamps unambiguously."""
    return value.replace(tzinfo=timezone.utc).isoformat() if value else None


def context_permissions(context: AuthenticatedUser) -> set[str]:
    membership = context.restaurant_membership
    if membership is None:
        return set()
    permissions = set(role_permissions(membership.role))
    permissions.update(permission.permission_code for permission in membership.permissions)
    return expand_permissions(permissions)


def require_kitchen_role(
    context: AuthenticatedUser, *, manager: bool = False
) -> None:
    required_permission = "kitchen.manage" if manager else "kitchen.use"
    if required_permission not in context_permissions(context):
        raise HTTPException(status_code=403, detail="Kitchen access is not enabled.")


def require_pos_role(context: AuthenticatedUser) -> None:
    if "pos.view" not in context_permissions(context):
        raise HTTPException(status_code=403, detail="POS access is not enabled.")


def require_ticket_create_access(context: AuthenticatedUser) -> None:
    """Allow POS to send tickets and kitchen users to create manual tickets.

    Creating a ticket is a hand-off action between the two workspaces.  It is
    deliberately separate from access to the KDS board, which remains guarded
    by ``kitchen.use`` / ``kitchen.manage`` on the read and management routes.
    """
    permissions = context_permissions(context)
    if not permissions.intersection({"pos.view", "kitchen.use"}):
        raise HTTPException(
            status_code=403,
            detail="POS or kitchen access is required to create a kitchen ticket.",
        )


def require_pos_shift_manager(context: AuthenticatedUser) -> None:
    require_pos_role(context)
    if "pos.manage" not in context_permissions(context):
        raise HTTPException(status_code=403, detail="Shift table management access is required.")


def context_branch_id(context: AuthenticatedUser, db: Session) -> str:
    return context.branch_id or get_default_branch(db).id


def station_query(branch_id: str):
    return (
        select(models.KitchenStation)
        .where(models.KitchenStation.branch_id == branch_id)
        .order_by(
            models.KitchenStation.display_order,
            models.KitchenStation.name,
        )
    )


def ticket_query(branch_id: str):
    return (
        select(models.KitchenTicket)
        .where(models.KitchenTicket.branch_id == branch_id)
        .options(
            selectinload(models.KitchenTicket.items).selectinload(
                models.KitchenTicketItem.station
            ),
            selectinload(models.KitchenTicket.items).selectinload(
                models.KitchenTicketItem.menu_item
            ),
        )
        .order_by(models.KitchenTicket.opened_at.asc())
    )


def get_ticket(db: Session, ticket_id: str, branch_id: str) -> models.KitchenTicket:
    ticket = db.scalar(
        ticket_query(branch_id).where(models.KitchenTicket.id == ticket_id)
    )
    if ticket is None:
        raise HTTPException(status_code=404, detail="Kitchen ticket not found.")
    return ticket


def serialize_station(station: models.KitchenStation) -> dict:
    return {
        "id": station.id,
        "code": station.code,
        "name": station.name,
        "station_type": station.station_type,
        "display_order": station.display_order,
        "active": station.active,
    }


def serialize_ticket_item(item: models.KitchenTicketItem) -> dict:
    return {
        "id": item.id,
        "menu_item_id": item.menu_item_id,
        "item_name": item.item_name,
        "quantity": item.quantity,
        "course": item.course,
        "priority": item.priority,
        "note": item.note,
        "station_id": item.station_id,
        "station_code": item.station.code,
        "station_name": item.station.name,
        "created_at": utc_iso(item.created_at),
        "updated_at": utc_iso(item.updated_at),
    }


def serialize_ticket(ticket: models.KitchenTicket) -> dict:
    now = datetime.utcnow()
    # Nếu đơn đã in (Lịch sử bếp), chốt thời gian chế biến tại thời điểm bấm in đơn (printed_at)
    if ticket.print_status == "printed":
        end_time = ticket.printed_at or ticket.updated_at or now
    else:
        end_time = now
    elapsed_minutes = max(0, int((end_time - ticket.opened_at).total_seconds() // 60))
    items = sorted(ticket.items, key=lambda item: (item.created_at, item.item_name))
    return {
        "id": ticket.id,
        "ticket_no": ticket.ticket_no,
        "source_order_id": ticket.source_order_id,
        "table_name": ticket.table_name,
        "order_type": ticket.order_type,
        "priority": ticket.priority,
        "note": ticket.note,
        "created_by": ticket.created_by,
        "print_status": ticket.print_status,
        "print_count": ticket.print_count,
        "printed_at": utc_iso(ticket.printed_at),
        "last_printed_by": ticket.last_printed_by,
        "opened_at": utc_iso(ticket.opened_at),
        "updated_at": utc_iso(ticket.updated_at),
        "elapsed_minutes": elapsed_minutes,
        "items": [serialize_ticket_item(item) for item in items],
    }


def add_event(
    db: Session,
    *,
    ticket: models.KitchenTicket,
    event_type: str,
    actor: str,
    item: models.KitchenTicketItem | None = None,
    note: str | None = None,
) -> None:
    db.add(
        models.KitchenTicketEvent(
            ticket_id=ticket.id,
            ticket_item_id=item.id if item else None,
            event_type=event_type,
            actor=actor,
            note=note,
        )
    )


def resolve_station(
    db: Session,
    *,
    branch_id: str,
    line: schemas.KitchenTicketItemCreate,
    menu_item: models.MenuItem | None,
) -> models.KitchenStation:
    station = None
    if line.station_id:
        station = db.scalar(
            station_query(branch_id).where(
                models.KitchenStation.id == line.station_id,
                models.KitchenStation.active.is_(True),
            )
        )
    elif line.station_code:
        station = db.scalar(
            station_query(branch_id).where(
                models.KitchenStation.code == line.station_code,
                models.KitchenStation.active.is_(True),
            )
        )
    elif menu_item:
        route = db.scalar(
            select(models.KitchenMenuRoute)
            .where(
                models.KitchenMenuRoute.branch_id == branch_id,
                models.KitchenMenuRoute.menu_item_id == menu_item.id,
                models.KitchenMenuRoute.active.is_(True),
            )
            .options(selectinload(models.KitchenMenuRoute.station))
        )
        if route and route.station.active:
            station = route.station

    if station is None:
        station = db.scalar(
            station_query(branch_id).where(
                models.KitchenStation.active.is_(True),
                models.KitchenStation.station_type != "expo",
            )
        )
    if station is None:
        raise HTTPException(
            status_code=400,
            detail="No active kitchen station is available for this item.",
        )
    return station


@router.get("/bootstrap")
def kitchen_bootstrap(
    context: AuthenticatedUser = Depends(require_internal_user),
    db: Session = Depends(get_db),
) -> dict:
    require_kitchen_role(context)
    branch_id = context_branch_id(context, db)
    stations = db.scalars(
        station_query(branch_id).where(models.KitchenStation.active.is_(True))
    ).all()
    tickets = db.scalars(
        ticket_query(branch_id).where(
            models.KitchenTicket.opened_at >= datetime.utcnow() - timedelta(hours=24),
        )
    ).all()
    return {
        "stations": [serialize_station(station) for station in stations],
        "tickets": [serialize_ticket(ticket) for ticket in tickets],
        "role": context_role(context),
        "branch_id": branch_id,
    }


def get_pos_table(
    db: Session, table_id: str, branch_id: str
) -> models.DiningTable:
    table = db.scalar(
        select(models.DiningTable)
        .where(
            models.DiningTable.id == table_id,
            models.DiningTable.branch_id == branch_id,
            models.DiningTable.active.is_(True),
        )
        .options(selectinload(models.DiningTable.area))
    )
    if table is None:
        raise HTTPException(status_code=404, detail="Dining table not found.")
    return table


def _slugify_area_code(name: str, existing_codes: set[str]) -> str:
    ascii_text = (
        name.replace("đ", "d")
        .replace("Đ", "d")
        .lower()
        .strip()
    )
    import unicodedata, re

    normalized = unicodedata.normalize("NFD", ascii_text)
    normalized = "".join(ch for ch in normalized if unicodedata.category(ch) != "Mn")
    base = re.sub(r"[^a-z0-9]+", "-", normalized).strip("-") or "khu-vuc"
    base = base[:32]
    candidate = base
    suffix = 2
    while candidate in existing_codes:
        candidate = f"{base[:28]}-{suffix}"
        suffix += 1
    return candidate


@router.post("/pos/areas", status_code=201)
def create_pos_area(
    payload: schemas.PosDiningAreaCreate,
    context: AuthenticatedUser = Depends(require_internal_user),
    db: Session = Depends(get_db),
) -> dict:
    require_pos_shift_manager(context)
    branch_id = context_branch_id(context, db)
    name = payload.name.strip()
    existing_codes = set(
        db.scalars(
            select(models.DiningArea.code).where(
                models.DiningArea.branch_id == branch_id
            )
        ).all()
    )
    if payload.code:
        candidate_code = _slugify_area_code(payload.code, set())
        if candidate_code in existing_codes:
            raise HTTPException(
                status_code=409, detail="Dining area code already exists."
            )
        code = candidate_code
    else:
        code = _slugify_area_code(name, existing_codes)

    max_order = db.scalar(
        select(func.max(models.DiningArea.display_order)).where(
            models.DiningArea.branch_id == branch_id
        )
    )
    display_order = (
        payload.display_order
        if payload.display_order > 0
        else (int(max_order or 0) + 10)
    )
    area = models.DiningArea(
        branch_id=branch_id,
        name=name,
        code=code,
        display_order=display_order,
    )
    db.add(area)
    db.flush()
    plan = ensure_floor_plan(db, branch_id=branch_id, area=area)
    db.commit()
    db.refresh(area)
    return {
        "id": area.id,
        "name": area.name,
        "code": area.code,
        "display_order": area.display_order,
        "floor_plan": serialize_floor_plan(plan),
    }


@router.post("/pos/tables/temporary", status_code=201)
def create_temporary_pos_table(
    payload: schemas.TemporaryDiningTableCreate,
    context: AuthenticatedUser = Depends(require_internal_user),
    db: Session = Depends(get_db),
) -> dict:
    require_pos_shift_manager(context)
    branch_id = context_branch_id(context, db)
    area = db.scalar(
        select(models.DiningArea).where(
            models.DiningArea.id == payload.area_id,
            models.DiningArea.branch_id == branch_id,
            models.DiningArea.active.is_(True),
        )
    )
    if area is None:
        raise HTTPException(status_code=404, detail="Active dining area not found.")
    width, height = default_table_dimensions(payload.capacity, payload.shape)
    pos_x, pos_y = next_auto_table_position(
        db,
        branch_id=branch_id,
        area_id=area.id,
        width=width,
        height=height,
    )
    table = models.DiningTable(
        branch_id=branch_id,
        area_id=area.id,
        code=f"t-{models.new_id()[:6]}",
        name=payload.name.strip(),
        capacity=payload.capacity,
        shape=payload.shape,
        position_x=pos_x,
        position_y=pos_y,
        width=width,
        height=height,
        status="available",
        table_type=payload.table_type,
        service_active=True,
    )
    db.add(table)
    db.commit()
    return serialize_pos_table(get_pos_table(db, table.id, branch_id))


@router.patch("/pos/tables/{table_id}")
def update_pos_table(
    table_id: str,
    payload: schemas.PosDiningTableUpdate,
    context: AuthenticatedUser = Depends(require_internal_user),
    db: Session = Depends(get_db),
) -> dict:
    require_pos_shift_manager(context)
    branch_id = context_branch_id(context, db)
    table = get_pos_table(db, table_id, branch_id)
    active_session = active_table_session(db, table.id, branch_id)
    updates = payload.model_dump(exclude_unset=True)
    if updates.get("area_id") and updates["area_id"] != table.area_id:
        if active_session is not None:
            raise HTTPException(
                status_code=409,
                detail="Không thể đổi khu vực khi bàn đang có khách phục vụ.",
            )
        area = db.scalar(
            select(models.DiningArea).where(
                models.DiningArea.id == updates["area_id"],
                models.DiningArea.branch_id == branch_id,
                models.DiningArea.active.is_(True),
            )
        )
        if area is None:
            raise HTTPException(status_code=404, detail="Active dining area not found.")
    if updates.get("capacity") is not None and active_session is not None:
        if updates["capacity"] < active_session.covers:
            raise HTTPException(
                status_code=409,
                detail=f"Sức chứa không thể nhỏ hơn số khách đang ngồi ({active_session.covers}).",
            )
    if updates.get("code"):
        code = "-".join(updates["code"].strip().lower().split())
        existing = db.scalar(
            select(models.DiningTable).where(
                models.DiningTable.branch_id == branch_id,
                models.DiningTable.code == code,
                models.DiningTable.id != table.id,
            )
        )
        if existing:
            raise HTTPException(status_code=409, detail="Dining table code already exists.")
        updates["code"] = code
    if updates.get("name"):
        updates["name"] = updates["name"].strip()
    if updates.get("shape") and updates["shape"] != table.shape:
        w, h = default_table_dimensions(
            updates.get("capacity") or table.capacity, updates["shape"]
        )
        table.width = w
        table.height = h
    for field, value in updates.items():
        setattr(table, field, value)
    db.add(table)
    db.commit()
    return serialize_pos_table(
        get_pos_table(db, table.id, branch_id),
        active_table_session(db, table.id, branch_id),
    )


@router.delete("/pos/tables/{table_id}")
def delete_pos_table(
    table_id: str,
    context: AuthenticatedUser = Depends(require_internal_user),
    db: Session = Depends(get_db),
) -> dict:
    require_pos_shift_manager(context)
    branch_id = context_branch_id(context, db)
    table = get_pos_table(db, table_id, branch_id)
    if active_table_session(db, table.id, branch_id):
        raise HTTPException(
            status_code=409,
            detail="Close the active table session before deleting this table.",
        )
    session_count = db.scalar(
        select(func.count(models.DiningTableSession.id)).where(
            models.DiningTableSession.table_id == table.id
        )
    ) or 0
    ticket_count = db.scalar(
        select(func.count(models.KitchenTicket.id)).where(
            models.KitchenTicket.table_id == table.id
        )
    ) or 0
    archived = table.table_type == "permanent" or session_count > 0 or ticket_count > 0
    if archived:
        table.active = False
        table.service_active = False
        table.status = "disabled"
        db.add(table)
    else:
        db.delete(table)
    db.commit()
    return {"id": table_id, "deleted": True, "archived": archived}


@router.patch("/pos/tables/{table_id}/shift")
def update_pos_table_shift(
    table_id: str,
    payload: schemas.DiningTableShiftUpdate,
    context: AuthenticatedUser = Depends(require_internal_user),
    db: Session = Depends(get_db),
) -> dict:
    require_pos_shift_manager(context)
    branch_id = context_branch_id(context, db)
    table = get_pos_table(db, table_id, branch_id)
    updates = payload.model_dump(exclude_unset=True)
    if updates.get("service_active") is False:
        if active_table_session(db, table.id, branch_id):
            raise HTTPException(
                status_code=409,
                detail="Close the active table session before disabling this table.",
            )
        updates["status"] = "disabled"
    elif updates.get("service_active") is True and table.status == "disabled":
        updates.setdefault("status", "available")
    for field, value in updates.items():
        setattr(table, field, value)
    db.add(table)
    db.commit()
    return serialize_pos_table(
        get_pos_table(db, table.id, branch_id),
        active_table_session(db, table.id, branch_id),
    )


@router.put("/pos/tables/{table_id}/session")
def upsert_pos_table_session(
    table_id: str,
    payload: schemas.DiningTableSessionUpsert,
    context: AuthenticatedUser = Depends(require_internal_user),
    db: Session = Depends(get_db),
) -> dict:
    require_pos_role(context)
    branch_id = context_branch_id(context, db)
    table = get_pos_table(db, table_id, branch_id)
    if not table.service_active or table.status == "disabled":
        raise HTTPException(status_code=409, detail="This table is not active for the shift.")
    session = active_table_session(db, table.id, branch_id)
    values = payload.model_dump()
    for field in ("guest_name", "guest_phone", "server_name", "note"):
        value = values[field]
        values[field] = value.strip() or None if value is not None else None
    if session is None:
        session = models.DiningTableSession(
            branch_id=branch_id,
            table_id=table.id,
            **values,
        )
        db.add(session)
        db.flush()
        db.add(
            models.SessionTable(
                branch_id=branch_id,
                session_id=session.id,
                table_id=table.id,
                allocated_guests=session.covers,
            )
        )
    else:
        for field, value in values.items():
            setattr(session, field, value)
        session.version += 1
        db.add(session)
    table.status = "occupied"
    table.cleaning_required = False
    db.add(table)
    db.commit()
    db.refresh(session)
    return serialize_pos_table(get_pos_table(db, table.id, branch_id), session)


@router.post("/pos/tables/{table_id}/session/close")
def close_pos_table_session(
    table_id: str,
    context: AuthenticatedUser = Depends(require_internal_user),
    db: Session = Depends(get_db),
) -> dict:
    require_pos_role(context)
    branch_id = context_branch_id(context, db)
    table = get_pos_table(db, table_id, branch_id)
    session = active_table_session(db, table.id, branch_id)
    now = datetime.utcnow()
    if session:
        has_order = db.scalar(
            select(func.count(models.PosOrder.id)).where(
                models.PosOrder.branch_id == branch_id,
                models.PosOrder.table_session_id == session.id,
                models.PosOrder.status != "cancelled",
            )
        ) or 0
        has_ticket = db.scalar(
            select(func.count(models.KitchenTicket.id)).where(
                models.KitchenTicket.branch_id == branch_id,
                models.KitchenTicket.table_session_id == session.id,
            )
        ) or 0
        if has_order or has_ticket:
            raise HTTPException(
                status_code=409,
                detail="Bàn đã có món hoặc hóa đơn. Hãy xử lý thanh toán/trả bàn theo quy trình.",
            )

        session.status = "cancelled"
        session.closed_at = now
        session.version += 1
        db.add(session)
        for link in db.scalars(
            select(models.SessionTable).where(
                models.SessionTable.session_id == session.id,
                models.SessionTable.released_at.is_(None),
            )
        ).all():
            link.released_at = now
            db.add(link)
        record_table_event(
            db,
            branch_id=branch_id,
            session_id=session.id,
            table_id=table.id,
            event_type="TABLE_OPEN_CANCELLED",
            old_data={"status": "open", "guest_count": session.covers},
            new_data={"status": "available", "reason": "guest_left_without_order"},
            performed_by=context.user.full_name or context.user.email,
        )
    table.cleaning_required = False
    table.status = "available" if table.service_active else "disabled"
    db.add(table)
    db.commit()
    return serialize_pos_table(get_pos_table(db, table.id, branch_id))


@router.post("/pos/tables/{table_id}/open")
def open_pos_table(
    table_id: str,
    payload: schemas.TableOpenRequest,
    context: AuthenticatedUser = Depends(require_internal_user),
    db: Session = Depends(get_db),
) -> dict:
    require_pos_role(context)
    branch_id = context_branch_id(context, db)
    actor = context.user.full_name or context.user.email
    table, session = open_table_session(
        db,
        table_id=table_id,
        branch_id=branch_id,
        payload=payload,
        actor=actor,
    )
    db.commit()
    db.refresh(session)
    return serialize_pos_table(get_pos_table(db, table.id, branch_id), session)


@router.post("/pos/tables/{table_id}/reserve")
def reserve_pos_table(
    table_id: str,
    payload: schemas.TableOpenRequest,
    context: AuthenticatedUser = Depends(require_internal_user),
    db: Session = Depends(get_db),
) -> dict:
    require_pos_role(context)
    branch_id = context_branch_id(context, db)
    actor = context.user.full_name or context.user.email
    table, session = reserve_table_session(
        db,
        table_id=table_id,
        branch_id=branch_id,
        payload=payload,
        actor=actor,
    )
    db.commit()
    db.refresh(session)
    return serialize_pos_table(get_pos_table(db, table.id, branch_id), session)


@router.post("/pos/tables/{table_id}/checkin")
def checkin_pos_table(
    table_id: str,
    context: AuthenticatedUser = Depends(require_internal_user),
    db: Session = Depends(get_db),
) -> dict:
    require_pos_role(context)
    branch_id = context_branch_id(context, db)
    actor = context.user.full_name or context.user.email
    table, session = checkin_reserved_table(
        db,
        table_id=table_id,
        branch_id=branch_id,
        actor=actor,
    )
    db.commit()
    db.refresh(session)
    return serialize_pos_table(get_pos_table(db, table.id, branch_id), session)


@router.patch("/pos/sessions/{session_id}/guests")
def patch_pos_session_guests(
    session_id: str,
    payload: schemas.SessionGuestsUpdate,
    context: AuthenticatedUser = Depends(require_internal_user),
    db: Session = Depends(get_db),
) -> dict:
    require_pos_role(context)
    branch_id = context_branch_id(context, db)
    actor = context.user.full_name or context.user.email
    table, session = update_session_guests(
        db,
        session_id=session_id,
        branch_id=branch_id,
        payload=payload,
        actor=actor,
    )
    db.commit()
    db.refresh(session)
    return serialize_pos_table(get_pos_table(db, table.id, branch_id), session)


@router.post("/pos/sessions/{session_id}/transfer")
def post_transfer_pos_session(
    session_id: str,
    payload: schemas.SessionTransferRequest,
    context: AuthenticatedUser = Depends(require_internal_user),
    db: Session = Depends(get_db),
) -> dict:
    require_pos_role(context)
    branch_id = context_branch_id(context, db)
    actor = context.user.full_name or context.user.email
    source, target, session = transfer_table_session(
        db,
        session_id=session_id,
        branch_id=branch_id,
        payload=payload,
        actor=actor,
    )
    db.commit()
    db.refresh(session)
    return {
        "source_table": serialize_pos_table(get_pos_table(db, source.id, branch_id)),
        "target_table": serialize_pos_table(get_pos_table(db, target.id, branch_id), session),
    }


@router.post("/pos/sessions/{session_id}/request-payment")
def post_request_pos_session_payment(
    session_id: str,
    payload: schemas.SessionVersionActionRequest | None = None,
    context: AuthenticatedUser = Depends(require_internal_user),
    db: Session = Depends(get_db),
) -> dict:
    require_pos_role(context)
    branch_id = context_branch_id(context, db)
    actor = context.user.full_name or context.user.email
    table, session = request_session_payment(
        db,
        session_id=session_id,
        branch_id=branch_id,
        payload=payload,
        actor=actor,
    )
    db.commit()
    db.refresh(session)
    return serialize_pos_table(get_pos_table(db, table.id, branch_id), session)


@router.post("/pos/sessions/{session_id}/resume")
def post_resume_pos_session(
    session_id: str,
    payload: schemas.SessionVersionActionRequest | None = None,
    context: AuthenticatedUser = Depends(require_internal_user),
    db: Session = Depends(get_db),
) -> dict:
    require_pos_role(context)
    branch_id = context_branch_id(context, db)
    actor = context.user.full_name or context.user.email
    table, session = resume_session_ordering(
        db,
        session_id=session_id,
        branch_id=branch_id,
        payload=payload,
        actor=actor,
    )
    db.commit()
    db.refresh(session)
    return serialize_pos_table(get_pos_table(db, table.id, branch_id), session)


@router.post("/pos/sessions/{session_id}/checkout")
def post_checkout_pos_session(
    session_id: str,
    payload: schemas.SessionVersionActionRequest | None = None,
    context: AuthenticatedUser = Depends(require_internal_user),
    db: Session = Depends(get_db),
) -> dict:
    require_pos_role(context)
    branch_id = context_branch_id(context, db)
    actor = context.user.full_name or context.user.email
    table = checkout_table_session(
        db,
        session_id=session_id,
        branch_id=branch_id,
        payload=payload,
        actor=actor,
    )
    db.commit()
    return serialize_pos_table(get_pos_table(db, table.id, branch_id))


@router.post("/pos/tables/{table_id}/cleaned")
def post_pos_table_cleaned(
    table_id: str,
    context: AuthenticatedUser = Depends(require_internal_user),
    db: Session = Depends(get_db),
) -> dict:
    require_pos_role(context)
    branch_id = context_branch_id(context, db)
    actor = context.user.full_name or context.user.email
    table = mark_table_cleaned(
        db,
        table_id=table_id,
        branch_id=branch_id,
        actor=actor,
    )
    db.commit()
    return serialize_pos_table(get_pos_table(db, table.id, branch_id))


@router.get("/pos/areas/{area_id}/layout")
def get_pos_area_layout(
    area_id: str,
    context: AuthenticatedUser = Depends(require_internal_user),
    db: Session = Depends(get_db),
) -> dict:
    require_pos_role(context)
    branch_id = context_branch_id(context, db)
    area = db.scalar(
        select(models.DiningArea).where(
            models.DiningArea.id == area_id,
            models.DiningArea.branch_id == branch_id,
            models.DiningArea.active.is_(True),
        )
    )
    if area is None:
        raise HTTPException(status_code=404, detail="Dining area not found.")
    plan = ensure_floor_plan(db, branch_id=branch_id, area=area)
    db.commit()
    return serialize_floor_plan(plan)


@router.put("/pos/areas/{area_id}/layout")
def put_pos_area_layout(
    area_id: str,
    payload: schemas.FloorPlanSaveRequest,
    context: AuthenticatedUser = Depends(require_internal_user),
    db: Session = Depends(get_db),
) -> dict:
    require_pos_shift_manager(context)
    branch_id = context_branch_id(context, db)
    area = db.scalar(
        select(models.DiningArea).where(
            models.DiningArea.id == area_id,
            models.DiningArea.branch_id == branch_id,
            models.DiningArea.active.is_(True),
        )
    )
    if area is None:
        raise HTTPException(status_code=404, detail="Dining area not found.")
    actor = context.user.full_name or context.user.email
    plan, updated_tables = save_area_layout(
        db,
        area=area,
        branch_id=branch_id,
        payload=payload,
        actor=actor,
    )
    db.commit()
    return {
        "floor_plan": serialize_floor_plan(plan),
        "tables": [
            serialize_pos_table(table, active_table_session(db, table.id, branch_id))
            for table in updated_tables
        ],
    }


@router.get("/pos/tables/{table_id}/history")
def get_pos_table_history(
    table_id: str,
    context: AuthenticatedUser = Depends(require_internal_user),
    db: Session = Depends(get_db),
) -> list[dict]:
    require_pos_role(context)
    branch_id = context_branch_id(context, db)
    get_pos_table(db, table_id, branch_id)
    events = db.scalars(
        select(models.TableEvent)
        .where(
            models.TableEvent.branch_id == branch_id,
            models.TableEvent.table_id == table_id,
        )
        .order_by(models.TableEvent.created_at.desc())
        .limit(40)
    ).all()
    return [
        {
            "id": event.id,
            "event_type": event.event_type,
            "old_data": event.old_data,
            "new_data": event.new_data,
            "performed_by": event.performed_by,
            "created_at": utc_iso(event.created_at),
        }
        for event in events
    ]


@router.get("/pos/bootstrap")
def pos_bootstrap(
    context: AuthenticatedUser = Depends(require_internal_user),
    db: Session = Depends(get_db),
) -> dict:
    require_pos_role(context)
    branch_id = context_branch_id(context, db)
    menu_items = db.scalars(
        select(models.MenuItem)
        .where(
            models.MenuItem.branch_id == branch_id,
            models.MenuItem.active.is_(True),
        )
        .options(selectinload(models.MenuItem.menu_category))
        .order_by(models.MenuItem.category, models.MenuItem.name)
    ).all()
    menu_items = [
        item
        for item in menu_items
        if item.menu_category is None or item.menu_category.active
    ]
    menu_categories = db.scalars(
        select(models.MenuCategory)
        .where(
            models.MenuCategory.branch_id == branch_id,
            models.MenuCategory.active.is_(True),
        )
        .order_by(models.MenuCategory.display_order, models.MenuCategory.name)
    ).all()
    routes = {
        route.menu_item_id: route
        for route in db.scalars(
            select(models.KitchenMenuRoute)
            .where(
                models.KitchenMenuRoute.branch_id == branch_id,
                models.KitchenMenuRoute.active.is_(True),
            )
            .options(selectinload(models.KitchenMenuRoute.station))
        ).all()
        if route.station.active
    }
    dining_tables = db.scalars(
        select(models.DiningTable)
        .join(models.DiningTable.area)
        .where(
            models.DiningTable.branch_id == branch_id,
            models.DiningTable.active.is_(True),
            models.DiningArea.active.is_(True),
        )
        .options(selectinload(models.DiningTable.area))
        .order_by(
            models.DiningArea.display_order,
            models.DiningTable.display_order,
            models.DiningTable.name,
        )
    ).all()
    sessions = db.scalars(
        select(models.DiningTableSession).where(
            models.DiningTableSession.branch_id == branch_id,
            models.DiningTableSession.status.in_(ACTIVE_SESSION_STATUSES),
        )
    ).all()
    session_by_table = {session.table_id: session for session in sessions}
    session_ids = [session.id for session in sessions]
    order_summaries: dict[str, dict] = {}
    if session_ids:
        active_tickets = db.scalars(
            select(models.KitchenTicket)
            .where(
                models.KitchenTicket.branch_id == branch_id,
                models.KitchenTicket.table_session_id.in_(session_ids),
            )
            .options(selectinload(models.KitchenTicket.items))
        ).unique().all()
        for ticket in active_tickets:
            summary = order_summaries.setdefault(
                ticket.table_session_id,
                {"ticket_count": 0, "total": 0.0},
            )
            summary["ticket_count"] += 1
            summary["total"] += sum(
                item.quantity * (item.unit_price or 0) for item in ticket.items
            )
        serving_orders = db.scalars(
            select(models.PosOrder)
            .where(
                models.PosOrder.branch_id == branch_id,
                models.PosOrder.status == "serving",
            )
        ).all()
        for so in serving_orders:
            if so.table_session_id and so.table_session_id in session_ids:
                summary = order_summaries.setdefault(
                    so.table_session_id,
                    {"ticket_count": 0, "total": 0.0},
                )
                if summary["total"] == 0 and so.total_amt > 0:
                    summary["total"] = so.total_amt
                if summary["ticket_count"] == 0:
                    summary["ticket_count"] = 1
    active_areas = db.scalars(
        select(models.DiningArea)
        .where(
            models.DiningArea.branch_id == branch_id,
            models.DiningArea.active.is_(True),
        )
        .order_by(models.DiningArea.display_order, models.DiningArea.name)
    ).all()
    area_payloads = []
    for area in active_areas:
        plan = ensure_floor_plan(db, branch_id=branch_id, area=area)
        area_payloads.append(
            {
                "id": area.id,
                "name": area.name,
                "code": area.code,
                "display_order": area.display_order,
                "floor_plan": serialize_floor_plan(plan),
            }
        )
    db.commit()
    return {
        "branch_id": branch_id,
        "role": context_role(context),
        "can_manage_shift_tables": context_role(context) in POS_SHIFT_MANAGER_ROLES,
        "areas": area_payloads,
        "tables": [
            serialize_pos_table(
                table,
                session_by_table.get(table.id),
                order_summaries.get(session_by_table[table.id].id)
                if table.id in session_by_table
                else None,
            )
            for table in dining_tables
        ],
        "menu_categories": [
            {
                "id": category.id,
                "name": category.name,
                "display_order": category.display_order,
            }
            for category in menu_categories
        ],
        "menu_items": [
            {
                "id": item.id,
                "name": item.name,
                "category_id": item.category_id,
                "category": item.category,
                "selling_price": item.selling_price,
                "image_url": item.image_url,
                "station_id": routes[item.id].station_id if item.id in routes else None,
                "station_name": routes[item.id].station.name if item.id in routes else None,
                "prep_time_minutes": (
                    routes[item.id].prep_time_minutes if item.id in routes else 15
                ),
            }
            for item in menu_items
        ],
    }


def serialize_pos_order(order: models.PosOrder) -> dict:
    return {
        "id": order.id,
        "order_code": order.order_code,
        "table_id": order.table_id,
        "table_session_id": order.table_session_id,
        "table_name": order.table_name,
        "order_type": order.order_type,
        "status": order.status,
        "subtotal": order.subtotal,
        "discount_amt": order.discount_amt,
        "discount_code": order.discount_code,
        "promotion_id": order.promotion_id,
        "promotion_name": order.promotion_name,
        "tax_amt": order.tax_amt,
        "total_amt": order.total_amt,
        "payment_method": order.payment_method,
        "payment_status": order.payment_status,
        "cash_received_amount": order.cash_received_amount,
        "cash_change_amount": order.cash_change_amount,
        "payment_reference": order.payment_reference,
        "payment_requested_at": utc_iso(order.payment_requested_at),
        "cashier_name": order.cashier_name,
        "cancel_reason": order.cancel_reason,
        "note": order.note,
        "created_at": utc_iso(order.created_at),
        "completed_at": utc_iso(order.completed_at),
        "items": [
            {
                "id": it.id,
                "menu_item_id": it.menu_item_id,
                "item_name": it.item_name,
                "quantity": it.quantity,
                "unit_price": it.unit_price,
                "note": it.note,
            }
            for it in order.items
        ],
    }


@router.get("/pos/orders")
def list_pos_orders(
    status: str | None = None,
    q: str | None = None,
    context: AuthenticatedUser = Depends(require_internal_user),
    db: Session = Depends(get_db),
) -> list[dict]:
    require_pos_role(context)
    branch_id = context_branch_id(context, db)
    query = (
        select(models.PosOrder)
        .where(models.PosOrder.branch_id == branch_id)
        .options(selectinload(models.PosOrder.items))
        .order_by(models.PosOrder.created_at.desc())
    )
    if status and status != "all":
        query = query.where(models.PosOrder.status == status)
    orders = db.scalars(query).all()
    if q and q.strip():
        search = q.strip().lower()
        orders = [
            ord
            for ord in orders
            if search in ord.order_code.lower()
            or search in ord.table_name.lower()
            or search in ord.cashier_name.lower()
            or any(search in it.item_name.lower() for it in ord.items)
        ]
    return [serialize_pos_order(ord) for ord in orders]


@router.post("/pos/orders", status_code=201)
def create_pos_order(
    payload: schemas.PosOrderCreate,
    context: AuthenticatedUser = Depends(require_internal_user),
    db: Session = Depends(get_db),
) -> dict:
    require_pos_role(context)
    branch_id = context_branch_id(context, db)
    branch = db.get(models.Branch, branch_id)
    if branch is None:
        raise HTTPException(status_code=404, detail="Branch not found")
    count = db.scalar(
        select(func.count(models.PosOrder.id)).where(models.PosOrder.branch_id == branch_id)
    ) or 0
    order_code = f"#{1020 + count + 1}"

    now = datetime.utcnow()
    quote = quote_order(
        db,
        branch,
        items=payload.items,
        order_type=payload.order_type,
        code=payload.discount_code,
    )
    promotion_payload = quote["promotion"]
    new_order = models.PosOrder(
        branch_id=branch_id,
        order_code=order_code,
        table_id=payload.table_id,
        table_name=payload.table_name,
        order_type=payload.order_type,
        status=payload.status,
        subtotal=quote["subtotal"],
        discount_amt=quote["discount_amt"],
        discount_code=promotion_payload["code"] if promotion_payload else None,
        promotion_id=promotion_payload["id"] if promotion_payload else None,
        promotion_name=promotion_payload["name"] if promotion_payload else None,
        tax_amt=quote["tax_amt"],
        total_amt=quote["total_amt"],
        payment_method=payload.payment_method,
        payment_status="paid" if payload.status == "completed" else "unpaid",
        cashier_name=context.user.full_name or "Thu ngân",
        note=payload.note,
        created_at=now,
        completed_at=now if payload.status == "completed" else None,
    )

    # Automatic Table Session & Status Lifecycle
    if payload.table_id:
        table = db.scalar(
            select(models.DiningTable).where(
                models.DiningTable.id == payload.table_id,
                models.DiningTable.branch_id == branch_id,
            )
        )
        if table:
            if payload.status == "serving":
                session = active_table_session(db, table.id, branch_id)
                if session is not None and session.status == "payment_pending":
                    raise HTTPException(
                        status_code=409,
                        detail="Bàn đang chờ thanh toán. Vui lòng quay lại phục vụ trước khi gọi thêm món.",
                    )
                if session is None:
                    session = models.DiningTableSession(
                        branch_id=branch_id,
                        table_id=table.id,
                        status="open",
                        covers=1,
                        opened_at=now,
                        server_name=context.user.full_name,
                        version=1,
                    )
                    db.add(session)
                    db.flush()
                    db.add(
                        models.SessionTable(
                            branch_id=branch_id,
                            session_id=session.id,
                            table_id=table.id,
                            allocated_guests=session.covers,
                        )
                    )
                    record_table_event(
                        db,
                        branch_id=branch_id,
                        session_id=session.id,
                        table_id=table.id,
                        event_type="TABLE_OPENED",
                        new_data={"status": "occupied", "guest_count": session.covers},
                        performed_by=context.user.full_name or context.user.email,
                    )
                table.status = "occupied"
                table.cleaning_required = False
                new_order.table_session_id = session.id
                db.add(table)
            elif payload.status == "completed":
                session = active_table_session(db, table.id, branch_id)
                if session:
                    mark_session_paid(
                        db,
                        table_id=table.id,
                        branch_id=branch_id,
                        actor=context.user.full_name or context.user.email,
                        session_id=session.id,
                    )
                    new_order.table_session_id = session.id

    db.add(new_order)
    db.flush()

    if promotion_payload:
        promotion = db.scalar(
            select(models.Promotion)
            .where(models.Promotion.id == promotion_payload["id"])
            .with_for_update()
        )
        if promotion is None:
            raise HTTPException(status_code=422, detail="Mã khuyến mãi không còn hiệu lực.")
        # Resolve the promotion again with a database lock so quota cannot be exceeded
        # when two cashiers submit at exactly the same time.
        from app.promotion_service import resolve_promotion

        locked_promotion, locked_discount = resolve_promotion(
            db,
            branch,
            code=promotion.code,
            subtotal=new_order.subtotal,
            order_type=new_order.order_type,
            lock=True,
        )
        if locked_promotion is None:
            raise HTTPException(status_code=422, detail="Mã khuyến mãi không còn hiệu lực.")
        if locked_discount != new_order.discount_amt:
            taxable_subtotal = max(0, new_order.subtotal - locked_discount)
            new_order.discount_amt = locked_discount
            new_order.tax_amt = round(taxable_subtotal * 0.1)
            new_order.total_amt = taxable_subtotal + new_order.tax_amt
        locked_promotion.usage_count += 1
        db.add(locked_promotion)
        db.add(
            models.PromotionRedemption(
                branch_id=branch_id,
                promotion_id=locked_promotion.id,
                order_id=new_order.id,
                code=locked_promotion.code,
                promotion_name=locked_promotion.name,
                subtotal_amt=new_order.subtotal,
                discount_amt=new_order.discount_amt,
                applied_by=context.user.full_name or context.user.email,
            )
        )

    menu_prices = catalog_menu_prices(db, branch_id, payload.items)
    for it in payload.items:
        order_item = models.PosOrderItem(
            order_id=new_order.id,
            menu_item_id=it.menu_item_id,
            item_name=it.item_name,
            quantity=it.quantity,
            unit_price=menu_prices.get(it.menu_item_id or "", it.unit_price),
            note=it.note,
            created_at=now,
        )
        db.add(order_item)

    if payload.status == "completed":
        db.flush()
        try:
            record_pos_sale_consumption(
                db,
                order=new_order,
                branch_id=branch_id,
                actor=context.user.full_name or context.user.email,
            )
        except ValueError as exc:
            db.rollback()
            raise HTTPException(status_code=409, detail=str(exc)) from exc

    db.commit()
    db.refresh(new_order)
    return serialize_pos_order(new_order)


def complete_pos_order(
    db: Session,
    *,
    order: models.PosOrder,
    branch_id: str,
    payment_method: str,
    actor: str,
    cash_received_amount: float | None = None,
    cash_change_amount: float | None = None,
    payment_reference: str | None = None,
) -> None:
    if order.status == "completed":
        return
    now = datetime.utcnow()
    order.payment_method = payment_method
    order.payment_status = "paid"
    order.cash_received_amount = cash_received_amount
    order.cash_change_amount = cash_change_amount
    order.payment_reference = payment_reference
    order.status = "completed"
    order.completed_at = now
    db.add(order)

    try:
        record_pos_sale_consumption(
            db,
            order=order,
            branch_id=branch_id,
            actor=actor,
        )
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc

    # Mark session as PAID when no unpaid serving order remains (Thanh toán != trả bàn)
    if order.table_id:
        other_serving_count = db.scalar(
            select(func.count(models.PosOrder.id)).where(
                models.PosOrder.branch_id == branch_id,
                models.PosOrder.table_id == order.table_id,
                models.PosOrder.status == "serving",
                models.PosOrder.id != order.id,
            )
        ) or 0
        if other_serving_count == 0:
            mark_session_paid(
                db,
                table_id=order.table_id,
                branch_id=branch_id,
                actor=actor,
                session_id=order.table_session_id,
            )


@router.post("/pos/orders/{order_id}/pay")
def pay_pos_order(
    order_id: str,
    payload: schemas.PosOrderPay,
    context: AuthenticatedUser = Depends(require_internal_user),
    db: Session = Depends(get_db),
) -> dict:
    require_pos_role(context)
    branch_id = context_branch_id(context, db)
    order = db.scalar(
        select(models.PosOrder)
        .where(models.PosOrder.id == order_id, models.PosOrder.branch_id == branch_id)
        .options(selectinload(models.PosOrder.items))
    )
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")

    if order.status == "completed":
        raise HTTPException(status_code=409, detail="Order is already paid")
    if order.status == "cancelled":
        raise HTTPException(status_code=409, detail="Cancelled order cannot be paid")
    if payload.payment_method == "qr":
        raise HTTPException(
            status_code=409,
            detail="QR payments must be completed by the SePay webhook.",
        )

    cash_received_amount: float | None = None
    cash_change_amount: float | None = None
    payment_reference: str | None = None
    if payload.payment_method == "cash":
        if payload.cash_received_amount is None:
            raise HTTPException(
                status_code=422,
                detail="Cash received amount is required for cash payments.",
            )
        if payload.cash_received_amount < order.total_amt:
            raise HTTPException(
                status_code=422,
                detail="Cash received amount cannot be less than the order total.",
            )
        cash_received_amount = round(payload.cash_received_amount)
        cash_change_amount = round(cash_received_amount - order.total_amt)
    else:
        payment_reference = (payload.card_reference or "").strip() or None

    pending_qr_payment = db.scalar(
        select(models.PosPayment)
        .where(
            models.PosPayment.order_id == order.id,
            models.PosPayment.status == "pending",
        )
        .order_by(models.PosPayment.created_at.desc())
    )
    if pending_qr_payment:
        pending_qr_payment.status = "cancelled"
        db.add(pending_qr_payment)

    complete_pos_order(
        db,
        order=order,
        branch_id=branch_id,
        payment_method=payload.payment_method,
        actor=context.user.full_name or context.user.email,
        cash_received_amount=cash_received_amount,
        cash_change_amount=cash_change_amount,
        payment_reference=payment_reference,
    )

    db.add(
        models.PosPayment(
            order_id=order.id,
            provider=payload.payment_method,
            payment_code=f"{payload.payment_method.upper()}{secrets.token_hex(6).upper()}",
            expected_amount=round(order.total_amt),
            received_amount=round(order.total_amt),
            status="paid",
            expires_at=datetime.utcnow(),
            paid_at=datetime.utcnow(),
        )
    )

    db.commit()
    db.refresh(order)
    return serialize_pos_order(order)


@router.post("/pos/orders/{order_id}/cancel")
def cancel_pos_order(
    order_id: str,
    payload: schemas.PosOrderCancel,
    context: AuthenticatedUser = Depends(require_internal_user),
    db: Session = Depends(get_db),
) -> dict:
    require_pos_role(context)
    branch_id = context_branch_id(context, db)
    order = db.scalar(
        select(models.PosOrder)
        .where(models.PosOrder.id == order_id, models.PosOrder.branch_id == branch_id)
        .options(selectinload(models.PosOrder.items))
    )
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")

    now = datetime.utcnow()
    order.status = "cancelled"
    order.cancel_reason = payload.cancel_reason
    db.add(order)
    if order.payment_status != "paid":
        release_order_promotion(db, order)

    # Mark session as PAID when no unpaid serving order remains (Thanh toán != trả bàn)
    if order.table_id:
        other_serving_count = db.scalar(
            select(func.count(models.PosOrder.id)).where(
                models.PosOrder.branch_id == branch_id,
                models.PosOrder.table_id == order.table_id,
                models.PosOrder.status == "serving",
                models.PosOrder.id != order.id,
            )
        ) or 0
        if other_serving_count == 0:
            mark_session_paid(
                db,
                table_id=order.table_id,
                branch_id=branch_id,
                actor=context.user.full_name or context.user.email,
                session_id=order.table_session_id,
            )

    db.commit()
    db.refresh(order)
    return serialize_pos_order(order)


@router.get("/pos/tables/{table_id}/active-order")
def get_table_active_order(
    table_id: str,
    context: AuthenticatedUser = Depends(require_internal_user),
    db: Session = Depends(get_db),
) -> dict | None:
    require_pos_role(context)
    branch_id = context_branch_id(context, db)
    order = db.scalar(
        select(models.PosOrder)
        .where(
            models.PosOrder.branch_id == branch_id,
            models.PosOrder.table_id == table_id,
            models.PosOrder.status == "serving",
        )
        .options(selectinload(models.PosOrder.items))
        .order_by(models.PosOrder.created_at.desc())
    )
    if not order:
        return None
    return serialize_pos_order(order)


@router.get("/stations")
def list_stations(
    include_inactive: bool = False,
    context: AuthenticatedUser = Depends(require_internal_user),
    db: Session = Depends(get_db),
) -> list[dict]:
    # Menu managers need to choose a kitchen station while editing a dish.
    # Operational KDS endpoints below still require kitchen.use separately.
    if not context_permissions(context).intersection({"kitchen.use", "menu.view", "menu.manage"}):
        raise HTTPException(status_code=403, detail="Kitchen or menu access is not enabled.")
    branch_id = context_branch_id(context, db)
    query = station_query(branch_id)
    if not include_inactive:
        query = query.where(models.KitchenStation.active.is_(True))
    return [serialize_station(station) for station in db.scalars(query).all()]


@router.post("/stations", status_code=201)
def create_station(
    payload: schemas.KitchenStationCreate,
    context: AuthenticatedUser = Depends(require_internal_user),
    db: Session = Depends(get_db),
) -> dict:
    require_kitchen_role(context, manager=True)
    branch_id = context_branch_id(context, db)
    code_base = (payload.code or payload.name).strip().lower().replace(" ", "-")
    if not code_base or not payload.name.strip():
        raise HTTPException(status_code=422, detail="Kitchen station name is required.")
    code = code_base
    suffix = 2
    while db.scalar(
        station_query(branch_id).where(models.KitchenStation.code == code)
    ):
        code = f"{code_base}-{suffix}"
        suffix += 1
    station = models.KitchenStation(
        branch_id=branch_id,
        code=code,
        name=payload.name.strip(),
        station_type=payload.station_type,
        display_order=payload.display_order,
    )
    db.add(station)
    db.commit()
    db.refresh(station)
    return serialize_station(station)


@router.delete("/stations/{station_id}")
def delete_station(
    station_id: str,
    context: AuthenticatedUser = Depends(require_internal_user),
    db: Session = Depends(get_db),
) -> dict:
    require_kitchen_role(context, manager=True)
    branch_id = context_branch_id(context, db)
    station = db.scalar(
        station_query(branch_id).where(models.KitchenStation.id == station_id)
    )
    if station is None:
        raise HTTPException(status_code=404, detail="Kitchen station not found.")

    routes = db.scalars(
        select(models.KitchenMenuRoute).where(
            models.KitchenMenuRoute.branch_id == branch_id,
            models.KitchenMenuRoute.station_id == station.id,
        )
    ).all()
    ticket_item_count = db.scalar(
        select(func.count(models.KitchenTicketItem.id))
        .join(models.KitchenTicket)
        .where(
            models.KitchenTicket.branch_id == branch_id,
            models.KitchenTicketItem.station_id == station.id,
        )
    ) or 0

    if ticket_item_count:
        station.active = False
        for route in routes:
            route.active = False
            db.add(route)
        db.add(station)
        db.commit()
        return {
            "id": station.id,
            "mode": "archived",
            "detached_routes": len(routes),
        }

    for route in routes:
        db.delete(route)
    db.delete(station)
    db.commit()
    return {
        "id": station.id,
        "mode": "deleted",
        "detached_routes": len(routes),
    }


@router.patch("/stations/{station_id}")
def update_station(
    station_id: str,
    payload: schemas.KitchenStationUpdate,
    context: AuthenticatedUser = Depends(require_internal_user),
    db: Session = Depends(get_db),
) -> dict:
    require_kitchen_role(context, manager=True)
    branch_id = context_branch_id(context, db)
    station = db.scalar(
        station_query(branch_id).where(models.KitchenStation.id == station_id)
    )
    if station is None:
        raise HTTPException(status_code=404, detail="Kitchen station not found.")
    updates = payload.model_dump(exclude_unset=True)
    for field, value in updates.items():
        setattr(station, field, value.strip() if field == "name" and value else value)
    db.add(station)
    db.commit()
    db.refresh(station)
    return serialize_station(station)


@router.get("/menu-routes")
def list_menu_routes(
    context: AuthenticatedUser = Depends(require_internal_user),
    db: Session = Depends(get_db),
) -> list[dict]:
    require_kitchen_role(context, manager=True)
    branch_id = context_branch_id(context, db)
    routes = db.scalars(
        select(models.KitchenMenuRoute)
        .join(models.KitchenMenuRoute.menu_item)
        .where(models.KitchenMenuRoute.branch_id == branch_id)
        .options(
            selectinload(models.KitchenMenuRoute.menu_item),
            selectinload(models.KitchenMenuRoute.station),
        )
        .order_by(models.MenuItem.name)
    ).all()
    return [
        {
            "id": route.id,
            "menu_item_id": route.menu_item_id,
            "menu_item_name": route.menu_item.name,
            "station_id": route.station_id,
            "station_name": route.station.name,
            "prep_time_minutes": route.prep_time_minutes,
            "active": route.active,
        }
        for route in routes
    ]


@router.put("/menu-routes/{menu_item_id}")
def upsert_menu_route(
    menu_item_id: str,
    payload: schemas.KitchenMenuRouteUpsert,
    context: AuthenticatedUser = Depends(require_internal_user),
    db: Session = Depends(get_db),
) -> dict:
    require_kitchen_role(context, manager=True)
    branch_id = context_branch_id(context, db)
    menu_item = db.scalar(
        select(models.MenuItem).where(
            models.MenuItem.id == menu_item_id,
            models.MenuItem.branch_id == branch_id,
        )
    )
    station = db.scalar(
        station_query(branch_id).where(
            models.KitchenStation.id == payload.station_id,
            models.KitchenStation.active.is_(True),
        )
    )
    if menu_item is None or station is None:
        raise HTTPException(status_code=404, detail="Menu item or station not found.")
    route = db.scalar(
        select(models.KitchenMenuRoute).where(
            models.KitchenMenuRoute.branch_id == branch_id,
            models.KitchenMenuRoute.menu_item_id == menu_item_id,
        )
    )
    if route is None:
        route = models.KitchenMenuRoute(
            branch_id=branch_id,
            menu_item_id=menu_item_id,
            station_id=station.id,
        )
    route.station_id = station.id
    route.prep_time_minutes = payload.prep_time_minutes
    route.active = True
    db.add(route)
    db.commit()
    return {
        "id": route.id,
        "menu_item_id": menu_item.id,
        "menu_item_name": menu_item.name,
        "station_id": station.id,
        "station_name": station.name,
        "prep_time_minutes": route.prep_time_minutes,
        "active": route.active,
    }


@router.get("/tickets")
def list_tickets(
    station_id: str | None = None,
    print_status: str | None = None,
    context: AuthenticatedUser = Depends(require_internal_user),
    db: Session = Depends(get_db),
) -> list[dict]:
    require_kitchen_role(context)
    branch_id = context_branch_id(context, db)
    query = ticket_query(branch_id)
    if print_status:
        if print_status not in {"pending", "printed"}:
            raise HTTPException(status_code=400, detail="Invalid print status.")
        query = query.where(models.KitchenTicket.print_status == print_status)
    tickets = db.scalars(query).unique().all()
    if station_id:
        tickets = [
            ticket
            for ticket in tickets
            if any(item.station_id == station_id for item in ticket.items)
        ]
    return [serialize_ticket(ticket) for ticket in tickets]


@router.post("/tickets", status_code=201)
def create_ticket(
    payload: schemas.KitchenTicketCreate,
    context: AuthenticatedUser = Depends(require_internal_user),
    db: Session = Depends(get_db),
) -> dict:
    # POS staff send tickets to the kitchen; kitchen staff can also create a
    # manual ticket. Reading or managing the KDS board remains guarded above.
    require_ticket_create_access(context)
    branch_id = context_branch_id(context, db)
    if not payload.table_name.strip() or not payload.items:
        raise HTTPException(status_code=400, detail="Table and ticket items are required.")
    dining_table = None
    if payload.table_id:
        dining_table = db.scalar(
            select(models.DiningTable).where(
                models.DiningTable.id == payload.table_id,
                models.DiningTable.branch_id == branch_id,
                models.DiningTable.active.is_(True),
            )
        )
        if dining_table is None:
            raise HTTPException(status_code=404, detail="Dining table not found.")
    if payload.source_order_id:
        existing = db.scalar(
            ticket_query(branch_id).where(
                models.KitchenTicket.source_order_id == payload.source_order_id
            )
        )
        if existing:
            return serialize_ticket(existing)

    count = db.scalar(select(func.count(models.KitchenTicket.id))) or 0
    table_session = (
        active_table_session(db, dining_table.id, branch_id)
        if dining_table is not None and payload.order_type == "dine_in"
        else None
    )
    if dining_table is not None and payload.order_type == "dine_in" and table_session is None:
        table_session = models.DiningTableSession(
            branch_id=branch_id,
            table_id=dining_table.id,
            covers=1,
            server_name=context.user.full_name,
        )
        db.add(table_session)
        db.flush()
    ticket = models.KitchenTicket(
        branch_id=branch_id,
        table_id=dining_table.id if dining_table else None,
        table_session_id=table_session.id if table_session else None,
        ticket_no=f"KDS-{count + 1:05d}",
        source_order_id=payload.source_order_id,
        table_name=dining_table.name if dining_table else payload.table_name.strip(),
        order_type=payload.order_type,
        priority=payload.priority,
        note=payload.note,
        created_by=context.user.full_name,
    )
    db.add(ticket)
    db.flush()

    for line in payload.items:
        menu_item = None
        if line.menu_item_id:
            menu_item = db.scalar(
                select(models.MenuItem).where(
                    models.MenuItem.id == line.menu_item_id,
                    models.MenuItem.branch_id == branch_id,
                )
            )
            if menu_item is None:
                raise HTTPException(status_code=404, detail="Menu item not found.")
        item_name = (line.item_name or (menu_item.name if menu_item else "")).strip()
        if not item_name:
            raise HTTPException(status_code=400, detail="Item name is required.")
        station = resolve_station(
            db,
            branch_id=branch_id,
            line=line,
            menu_item=menu_item,
        )
        ticket.items.append(
            models.KitchenTicketItem(
                menu_item_id=menu_item.id if menu_item else None,
                station_id=station.id,
                item_name=item_name,
                quantity=line.quantity,
                unit_price=line.unit_price,
                course=line.course.strip() or "main",
                priority=(
                    "urgent"
                    if payload.priority == "urgent" or line.priority == "urgent"
                    else "normal"
                ),
                note=line.note,
            )
        )

    add_event(
        db,
        ticket=ticket,
        event_type="ticket_created",
        actor=context.user.full_name,
        note=payload.note,
    )
    db.add(
        models.AuditLog(
            branch_id=branch_id,
            actor=context.user.full_name,
            action="created",
            entity_type="kitchen_ticket",
            entity_id=ticket.id,
            before=None,
            after={
                "ticket_no": ticket.ticket_no,
                "print_status": ticket.print_status,
            },
        )
    )
    if dining_table is not None and payload.order_type == "dine_in":
        dining_table.status = "occupied"
        db.add(dining_table)
    db.commit()
    return serialize_ticket(get_ticket(db, ticket.id, branch_id))


@router.post("/tickets/batch", status_code=201)
def create_ticket_batch(
    payload: schemas.KitchenTicketCreate,
    context: AuthenticatedUser = Depends(require_internal_user),
    db: Session = Depends(get_db),
) -> dict:
    """Create one independent kitchen ticket per ordered dish.

    A POS order can contain many dishes, but each dish needs its own KOT so the
    kitchen and runners can print, finish, and hand off it independently. The
    original order id is deterministically expanded into a per-line source id,
    preserving retry idempotency without changing the legacy unique constraint.
    """
    require_ticket_create_access(context)
    if not payload.source_order_id:
        raise HTTPException(
            status_code=400,
            detail="source_order_id is required when creating per-dish tickets.",
        )
    if not payload.items:
        raise HTTPException(status_code=400, detail="Ticket items are required.")

    tickets: list[dict] = []
    base_payload = payload.model_dump(exclude={"items", "source_order_id"})
    for index, line in enumerate(payload.items, start=1):
        line_data = line.model_dump()
        line_fingerprint = sha1(
            "|".join(
                [
                    payload.source_order_id,
                    str(index),
                    str(line_data.get("menu_item_id") or ""),
                    str(line_data.get("item_name") or ""),
                    str(line_data.get("quantity") or ""),
                    str(line_data.get("note") or ""),
                ]
            ).encode("utf-8")
        ).hexdigest()[:10]
        line_source_id = f"{payload.source_order_id[:52]}-dish-{index}-{line_fingerprint}"
        ticket_payload = schemas.KitchenTicketCreate(
            **base_payload,
            source_order_id=line_source_id,
            items=[line_data],
        )
        tickets.append(create_ticket(ticket_payload, context, db))

    return {"tickets": tickets}



@router.post("/tickets/{ticket_id}/print")
def mark_ticket_printed(
    ticket_id: str,
    context: AuthenticatedUser = Depends(require_internal_user),
    db: Session = Depends(get_db),
) -> dict:
    require_kitchen_role(context)
    branch_id = context_branch_id(context, db)
    ticket = get_ticket(db, ticket_id, branch_id)
    previous_status = ticket.print_status
    now = datetime.utcnow()

    ticket.print_status = "printed"
    ticket.print_count += 1
    ticket.printed_at = now
    ticket.last_printed_by = context.user.full_name
    ticket.updated_at = now
    add_event(
        db,
        ticket=ticket,
        event_type="ticket_print_requested",
        actor=context.user.full_name,
        note=(
            f"Print request #{ticket.print_count}; "
            f"previous print status: {previous_status}"
        ),
    )
    db.add_all(
        [
            ticket,
            models.AuditLog(
                branch_id=branch_id,
                actor=context.user.full_name,
                action="printed",
                entity_type="kitchen_ticket",
                entity_id=ticket.id,
                before={"print_status": previous_status},
                after={
                    "print_status": ticket.print_status,
                    "print_count": ticket.print_count,
                },
            ),
        ]
    )
    db.commit()
    return serialize_ticket(get_ticket(db, ticket.id, branch_id))


@router.post("/tickets/{ticket_id}/unprint")
def mark_ticket_unprinted(
    ticket_id: str,
    context: AuthenticatedUser = Depends(require_internal_user),
    db: Session = Depends(get_db),
) -> dict:
    require_kitchen_role(context)
    branch_id = context_branch_id(context, db)
    ticket = get_ticket(db, ticket_id, branch_id)
    previous_status = ticket.print_status
    now = datetime.utcnow()

    ticket.print_status = "pending"
    ticket.printed_at = None
    ticket.updated_at = now
    add_event(
        db,
        ticket=ticket,
        event_type="ticket_unprinted",
        actor=context.user.full_name,
        note=f"Reverted to pending from {previous_status}",
    )
    db.add(ticket)
    db.commit()
    return serialize_ticket(get_ticket(db, ticket.id, branch_id))

