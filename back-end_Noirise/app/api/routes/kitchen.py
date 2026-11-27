from __future__ import annotations

from datetime import datetime, timedelta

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
from app.services import get_default_branch, record_pos_sale_consumption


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
POS_SHIFT_MANAGER_ROLES = {"admin", "branch_manager", "cashier"}

def context_role(context: AuthenticatedUser) -> str:
    membership = context.restaurant_membership
    return canonical_role(membership.role if membership else context.user.account_type)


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


def active_table_session(
    db: Session, table_id: str, branch_id: str
) -> models.DiningTableSession | None:
    return db.scalar(
        select(models.DiningTableSession)
        .where(
            models.DiningTableSession.table_id == table_id,
            models.DiningTableSession.branch_id == branch_id,
            models.DiningTableSession.status == "open",
        )
        .order_by(models.DiningTableSession.opened_at.desc())
    )


def serialize_pos_table(
    table: models.DiningTable,
    session: models.DiningTableSession | None = None,
    order_summary: dict | None = None,
) -> dict:
    summary = order_summary or {}
    return {
        "id": table.id,
        "code": table.code,
        "name": table.name,
        "capacity": table.capacity,
        "status": table.status,
        "area_id": table.area_id,
        "area_name": table.area.name,
        "table_type": table.table_type,
        "service_active": table.service_active,
        "session": (
            {
                "id": session.id,
                "covers": session.covers,
                "guest_name": session.guest_name,
                "guest_phone": session.guest_phone,
                "server_name": session.server_name,
                "note": session.note,
                "opened_at": session.opened_at.isoformat(),
            }
            if session
            else None
        ),
        "active_ticket_count": summary.get("ticket_count", 0),
        "current_total": summary.get("total", 0),
    }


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
        "created_at": item.created_at.isoformat(),
        "updated_at": item.updated_at.isoformat(),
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
        "printed_at": ticket.printed_at.isoformat() if ticket.printed_at else None,
        "last_printed_by": ticket.last_printed_by,
        "opened_at": ticket.opened_at.isoformat(),
        "updated_at": ticket.updated_at.isoformat(),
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
    table = models.DiningTable(
        branch_id=branch_id,
        area_id=area.id,
        code=f"pos-{models.new_id()}",
        name=payload.name.strip(),
        capacity=payload.capacity,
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
    updates = payload.model_dump(exclude_unset=True)
    if updates.get("area_id"):
        area = db.scalar(
            select(models.DiningArea).where(
                models.DiningArea.id == updates["area_id"],
                models.DiningArea.branch_id == branch_id,
                models.DiningArea.active.is_(True),
            )
        )
        if area is None:
            raise HTTPException(status_code=404, detail="Active dining area not found.")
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
    else:
        for field, value in values.items():
            setattr(session, field, value)
    table.status = "occupied"
    db.add_all([session, table])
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
    if session:
        session.status = "closed"
        session.closed_at = datetime.utcnow()
        db.add(session)
    table.status = "available" if table.service_active else "disabled"
    db.add(table)
    db.commit()
    return serialize_pos_table(get_pos_table(db, table.id, branch_id))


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
            models.DiningTableSession.status == "open",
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
    return {
        "branch_id": branch_id,
        "role": context_role(context),
        "can_manage_shift_tables": context_role(context) in POS_SHIFT_MANAGER_ROLES,
        "areas": [
            {"id": area.id, "name": area.name}
            for area in db.scalars(
                select(models.DiningArea)
                .where(
                    models.DiningArea.branch_id == branch_id,
                    models.DiningArea.active.is_(True),
                )
                .order_by(models.DiningArea.display_order, models.DiningArea.name)
            ).all()
        ],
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
        "tax_amt": order.tax_amt,
        "total_amt": order.total_amt,
        "payment_method": order.payment_method,
        "cashier_name": order.cashier_name,
        "cancel_reason": order.cancel_reason,
        "note": order.note,
        "created_at": order.created_at.isoformat(),
        "completed_at": order.completed_at.isoformat() if order.completed_at else None,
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
    count = db.scalar(
        select(func.count(models.PosOrder.id)).where(models.PosOrder.branch_id == branch_id)
    ) or 0
    order_code = f"#{1020 + count + 1}"

    now = datetime.utcnow()
    new_order = models.PosOrder(
        branch_id=branch_id,
        order_code=order_code,
        table_id=payload.table_id,
        table_name=payload.table_name,
        order_type=payload.order_type,
        status=payload.status,
        subtotal=payload.subtotal,
        discount_amt=payload.discount_amt,
        discount_code=payload.discount_code,
        tax_amt=payload.tax_amt,
        total_amt=payload.total_amt,
        payment_method=payload.payment_method,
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
                table.status = "occupied"
                session = active_table_session(db, table.id, branch_id)
                if session is None:
                    session = models.DiningTableSession(
                        branch_id=branch_id,
                        table_id=table.id,
                        status="open",
                        opened_at=now,
                        server_name=context.user.full_name,
                    )
                    db.add(session)
                    db.flush()
                new_order.table_session_id = session.id
                db.add(table)
            elif payload.status == "completed":
                session = active_table_session(db, table.id, branch_id)
                if session:
                    session.status = "closed"
                    session.closed_at = now
                    db.add(session)
                table.status = "available" if table.service_active else "disabled"
                db.add(table)

    db.add(new_order)
    db.flush()

    for it in payload.items:
        order_item = models.PosOrderItem(
            order_id=new_order.id,
            menu_item_id=it.menu_item_id,
            item_name=it.item_name,
            quantity=it.quantity,
            unit_price=it.unit_price,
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

    order.payment_method = payload.payment_method
    if payload.discount_amt is not None:
        order.discount_amt = payload.discount_amt
        order.discount_code = payload.discount_code
        discounted = max(0, order.subtotal - order.discount_amt)
        order.tax_amt = round(discounted * 0.1)
        order.total_amt = discounted + order.tax_amt

    now = datetime.utcnow()
    order.status = "completed"
    order.completed_at = now
    db.add(order)

    try:
        record_pos_sale_consumption(
            db,
            order=order,
            branch_id=branch_id,
            actor=context.user.full_name or context.user.email,
        )
    except ValueError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail=str(exc)) from exc

    # Release table if no other serving order remains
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
            session = active_table_session(db, order.table_id, branch_id)
            if session:
                session.status = "closed"
                session.closed_at = now
                db.add(session)
            table = db.scalar(
                select(models.DiningTable).where(
                    models.DiningTable.id == order.table_id,
                    models.DiningTable.branch_id == branch_id,
                )
            )
            if table:
                table.status = "available" if table.service_active else "disabled"
                db.add(table)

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

    # Release table if no other serving order remains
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
            session = active_table_session(db, order.table_id, branch_id)
            if session:
                session.status = "closed"
                session.closed_at = now
                db.add(session)
            table = db.scalar(
                select(models.DiningTable).where(
                    models.DiningTable.id == order.table_id,
                    models.DiningTable.branch_id == branch_id,
                )
            )
            if table:
                table.status = "available" if table.service_active else "disabled"
                db.add(table)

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

