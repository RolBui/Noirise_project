from __future__ import annotations

from datetime import datetime, timezone

from fastapi import HTTPException
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from app import models, schemas


ACTIVE_SESSION_STATUSES = ("open", "payment_pending", "paid", "reserved")


def default_table_dimensions(capacity: int, shape: str = "rectangle") -> tuple[float, float]:
    if shape == "circle":
        if capacity <= 2:
            return (88.0, 88.0)
        if capacity <= 4:
            return (106.0, 106.0)
        if capacity <= 6:
            return (124.0, 124.0)
        return (140.0, 140.0)
    if capacity <= 2:
        return (112.0, 76.0)
    if capacity <= 4:
        return (138.0, 86.0)
    if capacity <= 6:
        return (178.0, 92.0)
    if capacity <= 8:
        return (200.0, 106.0)
    return (220.0, 114.0)


def next_auto_table_position(
    db: Session,
    *,
    branch_id: str,
    area_id: str,
    width: float,
    height: float,
) -> tuple[float, float]:
    count = (
        db.scalar(
            select(func.count(models.DiningTable.id)).where(
                models.DiningTable.branch_id == branch_id,
                models.DiningTable.area_id == area_id,
                models.DiningTable.active.is_(True),
            )
        )
        or 0
    )
    cols = 4
    col = count % cols
    row = count // cols
    x = 160.0 + col * 240.0 + max(0.0, (180.0 - width) / 2.0)
    y = 95.0 + row * 190.0 + max(0.0, (110.0 - height) / 2.0)
    return (round(x, 1), round(y, 1))


def ensure_floor_plan(
    db: Session, *, branch_id: str, area: models.DiningArea
) -> models.FloorPlan:
    plan = db.scalar(
        select(models.FloorPlan).where(models.FloorPlan.area_id == area.id)
    )
    if plan is not None:
        return plan
    plan = models.FloorPlan(
        branch_id=branch_id,
        area_id=area.id,
        canvas_width=1200,
        canvas_height=720,
        entrance_x=48.0,
        entrance_y=320.0,
        entrance_rotation=0.0,
        version=1,
    )
    db.add(plan)
    db.flush()
    return plan


def serialize_floor_plan(plan: models.FloorPlan) -> dict:
    return {
        "id": plan.id,
        "area_id": plan.area_id,
        "canvas_width": plan.canvas_width,
        "canvas_height": plan.canvas_height,
        "entrance_x": plan.entrance_x,
        "entrance_y": plan.entrance_y,
        "entrance_rotation": plan.entrance_rotation,
        "version": plan.version,
        "updated_at": plan.updated_at.replace(tzinfo=timezone.utc).isoformat()
        if plan.updated_at
        else None,
    }


def active_table_session(
    db: Session, table_id: str, branch_id: str
) -> models.DiningTableSession | None:
    link = db.scalar(
        select(models.SessionTable)
        .join(models.DiningTableSession)
        .where(
            models.SessionTable.table_id == table_id,
            models.SessionTable.branch_id == branch_id,
            models.SessionTable.released_at.is_(None),
            models.DiningTableSession.status.in_(ACTIVE_SESSION_STATUSES),
        )
        .options(selectinload(models.SessionTable.session))
        .order_by(models.SessionTable.assigned_at.desc())
    )
    if link and link.session:
        return link.session
    return db.scalar(
        select(models.DiningTableSession)
        .where(
            models.DiningTableSession.table_id == table_id,
            models.DiningTableSession.branch_id == branch_id,
            models.DiningTableSession.status.in_(ACTIVE_SESSION_STATUSES),
        )
        .order_by(models.DiningTableSession.opened_at.desc())
    )


def derive_table_status(
    table: models.DiningTable,
    session: models.DiningTableSession | None = None,
) -> str:
    if not table.active or not table.service_active or table.status == "disabled":
        return "disabled"
    if session and session.status in ACTIVE_SESSION_STATUSES:
        if session.status == "reserved":
            return "reserved"
        if session.status == "payment_pending":
            return "payment_pending"
        if session.status == "paid":
            return "paid"
        return "occupied"
    if table.cleaning_required or table.status in {"cleaning", "dirty"}:
        return "cleaning"
    if table.status == "reserved":
        return "reserved"
    return "available"


def serialize_pos_table(
    table: models.DiningTable,
    session: models.DiningTableSession | None = None,
    order_summary: dict | None = None,
) -> dict:
    summary = order_summary or {}
    derived_status = derive_table_status(table, session)
    guest_count = session.covers if session and session.status in ACTIVE_SESSION_STATUSES else 0
    return {
        "id": table.id,
        "code": table.code,
        "name": table.name,
        "capacity": table.capacity,
        "shape": table.shape or "rectangle",
        "status": derived_status,
        "area_id": table.area_id,
        "area_name": table.area.name,
        "table_type": table.table_type,
        "service_active": table.service_active,
        "cleaning_required": bool(table.cleaning_required),
        "guest_count": guest_count,
        "available_seats": max(0, table.capacity - guest_count),
        "layout": {
            "x": float(table.position_x),
            "y": float(table.position_y),
            "width": float(table.width),
            "height": float(table.height),
            "rotation": float(table.rotation),
            "shape": table.shape or "rectangle",
        },
        "session": (
            {
                "id": session.id,
                "status": session.status,
                "covers": session.covers,
                "guest_name": session.guest_name,
                "guest_phone": session.guest_phone,
                "server_name": session.server_name,
                "note": session.note,
                "version": session.version,
                "opened_at": session.opened_at.replace(tzinfo=timezone.utc).isoformat(),
            }
            if session and session.status in ACTIVE_SESSION_STATUSES
            else None
        ),
        "active_ticket_count": summary.get("ticket_count", 0),
        "current_total": summary.get("total", 0),
    }


def record_table_event(
    db: Session,
    *,
    branch_id: str,
    event_type: str,
    performed_by: str,
    session_id: str | None = None,
    table_id: str | None = None,
    old_data: dict | None = None,
    new_data: dict | None = None,
) -> models.TableEvent:
    event = models.TableEvent(
        branch_id=branch_id,
        session_id=session_id,
        table_id=table_id,
        event_type=event_type,
        old_data=old_data,
        new_data=new_data,
        performed_by=performed_by,
    )
    db.add(event)
    return event


def _lock_table(
    db: Session, *, table_id: str, branch_id: str
) -> models.DiningTable:
    stmt = (
        select(models.DiningTable)
        .where(
            models.DiningTable.id == table_id,
            models.DiningTable.branch_id == branch_id,
            models.DiningTable.active.is_(True),
        )
        .options(selectinload(models.DiningTable.area))
    )
    if db.bind and db.bind.dialect.name != "sqlite":
        stmt = stmt.with_for_update()
    table = db.scalar(stmt)
    if table is None:
        raise HTTPException(status_code=404, detail="Dining table not found.")
    return table


def _get_session_with_table(
    db: Session, *, session_id: str, branch_id: str
) -> models.DiningTableSession:
    stmt = select(models.DiningTableSession).where(
        models.DiningTableSession.id == session_id,
        models.DiningTableSession.branch_id == branch_id,
    )
    if db.bind and db.bind.dialect.name != "sqlite":
        stmt = stmt.with_for_update()
    session = db.scalar(stmt)
    if session is None:
        raise HTTPException(status_code=404, detail="Table session not found.")
    return session


def _ensure_session_link(
    db: Session, *, branch_id: str, session: models.DiningTableSession, table_id: str
) -> models.SessionTable:
    link = db.scalar(
        select(models.SessionTable).where(
            models.SessionTable.session_id == session.id,
            models.SessionTable.table_id == table_id,
            models.SessionTable.released_at.is_(None),
        )
    )
    if link is not None:
        return link
    link = models.SessionTable(
        branch_id=branch_id,
        session_id=session.id,
        table_id=table_id,
        allocated_guests=session.covers,
    )
    db.add(link)
    return link


def open_table_session(
    db: Session,
    *,
    table_id: str,
    branch_id: str,
    payload: schemas.TableOpenRequest,
    actor: str,
) -> tuple[models.DiningTable, models.DiningTableSession]:
    table = _lock_table(db, table_id=table_id, branch_id=branch_id)
    if not table.service_active or table.status == "disabled":
        raise HTTPException(status_code=409, detail="Bàn hiện đang ngừng phục vụ.")
    if table.cleaning_required or table.status in {"cleaning", "dirty"}:
        raise HTTPException(status_code=409, detail="Bàn đang chờ dọn, vui lòng xác nhận dọn xong trước.")
    existing = active_table_session(db, table.id, branch_id)
    if table.status == "reserved" or (existing is not None and existing.status == "reserved"):
        raise HTTPException(
            status_code=409,
            detail="Bàn đã được đặt trước, không thể nhận khách vãng lai.",
        )
    if existing is not None:
        raise HTTPException(status_code=409, detail="Bàn đang có nhóm khách phục vụ.")
    if payload.guest_count > table.capacity:
        raise HTTPException(
            status_code=422,
            detail=f"Số khách ({payload.guest_count}) vượt quá sức chứa của bàn ({table.capacity} ghế).",
        )

    session = models.DiningTableSession(
        branch_id=branch_id,
        table_id=table.id,
        status="open",
        covers=payload.guest_count,
        guest_name=payload.guest_name.strip() or None if payload.guest_name else None,
        guest_phone=payload.guest_phone.strip() or None if payload.guest_phone else None,
        server_name=(payload.server_name.strip() or None if payload.server_name else actor),
        note=payload.note.strip() or None if payload.note else None,
        version=1,
    )
    db.add(session)
    db.flush()
    _ensure_session_link(db, branch_id=branch_id, session=session, table_id=table.id)
    table.status = "occupied"
    table.cleaning_required = False
    db.add(table)
    record_table_event(
        db,
        branch_id=branch_id,
        session_id=session.id,
        table_id=table.id,
        event_type="TABLE_OPENED",
        old_data={"status": "available"},
        new_data={"status": "occupied", "guest_count": session.covers},
        performed_by=actor,
    )
    return table, session


def reserve_table_session(
    db: Session,
    *,
    table_id: str,
    branch_id: str,
    payload: schemas.TableOpenRequest,
    actor: str,
) -> tuple[models.DiningTable, models.DiningTableSession]:
    table = _lock_table(db, table_id=table_id, branch_id=branch_id)
    if not table.service_active or table.status == "disabled":
        raise HTTPException(status_code=409, detail="Bàn hiện đang ngừng phục vụ.")
    if table.cleaning_required or table.status in {"cleaning", "dirty"}:
        raise HTTPException(status_code=409, detail="Bàn đang chờ dọn, vui lòng xác nhận dọn xong trước.")
    existing = active_table_session(db, table.id, branch_id)
    if table.status == "reserved" or existing is not None:
        raise HTTPException(status_code=409, detail="Bàn đã được đặt trước hoặc đang có khách.")
    if payload.guest_count > table.capacity:
        raise HTTPException(
            status_code=422,
            detail=f"Số khách ({payload.guest_count}) vượt quá sức chứa của bàn ({table.capacity} ghế).",
        )

    session = models.DiningTableSession(
        branch_id=branch_id,
        table_id=table.id,
        status="reserved",
        covers=payload.guest_count,
        guest_name=payload.guest_name.strip() or None if payload.guest_name else None,
        guest_phone=payload.guest_phone.strip() or None if payload.guest_phone else None,
        server_name=(payload.server_name.strip() or None if payload.server_name else actor),
        note=payload.note.strip() or None if payload.note else None,
        version=1,
    )
    db.add(session)
    db.flush()
    _ensure_session_link(db, branch_id=branch_id, session=session, table_id=table.id)
    table.status = "reserved"
    table.cleaning_required = False
    db.add(table)
    record_table_event(
        db,
        branch_id=branch_id,
        session_id=session.id,
        table_id=table.id,
        event_type="TABLE_RESERVED",
        old_data={"status": "available"},
        new_data={
            "status": "reserved",
            "guest_count": session.covers,
            "guest_name": session.guest_name,
        },
        performed_by=actor,
    )
    return table, session


def checkin_reserved_table(
    db: Session,
    *,
    table_id: str,
    branch_id: str,
    actor: str,
) -> tuple[models.DiningTable, models.DiningTableSession]:
    table = _lock_table(db, table_id=table_id, branch_id=branch_id)
    session = active_table_session(db, table.id, branch_id)
    if session is None or session.status != "reserved":
        raise HTTPException(status_code=409, detail="Bàn không ở trạng thái đã đặt trước.")
    session.status = "open"
    session.opened_at = datetime.utcnow()
    session.version += 1
    table.status = "occupied"
    table.cleaning_required = False
    db.add(session)
    db.add(table)
    record_table_event(
        db,
        branch_id=branch_id,
        session_id=session.id,
        table_id=table.id,
        event_type="TABLE_CHECKED_IN",
        old_data={"status": "reserved"},
        new_data={"status": "occupied", "guest_count": session.covers},
        performed_by=actor,
    )
    return table, session


def update_session_guests(
    db: Session,
    *,
    session_id: str,
    branch_id: str,
    payload: schemas.SessionGuestsUpdate,
    actor: str,
) -> tuple[models.DiningTable, models.DiningTableSession]:
    if payload.delta is not None and payload.guest_count is not None:
        raise HTTPException(
            status_code=422,
            detail="Chỉ truyền delta hoặc guest_count, không truyền đồng thời cả hai.",
        )
    if payload.delta is None and payload.guest_count is None:
        raise HTTPException(status_code=422, detail="Cần truyền delta hoặc guest_count.")

    session = _get_session_with_table(db, session_id=session_id, branch_id=branch_id)
    if session.status != "open":
        raise HTTPException(
            status_code=409,
            detail="Chỉ có thể cập nhật số khách khi bàn đang ở trạng thái phục vụ.",
        )
    if payload.version is not None and payload.version != session.version:
        raise HTTPException(status_code=409, detail="STALE_VERSION: Phiên bàn đã được cập nhật ở thiết bị khác.")

    table = _lock_table(db, table_id=session.table_id, branch_id=branch_id)
    old_count = session.covers
    next_count = (
        old_count + payload.delta if payload.delta is not None else int(payload.guest_count or 1)
    )
    if next_count < 1 or next_count > table.capacity:
        raise HTTPException(
            status_code=422,
            detail=f"Số khách phải nằm trong khoảng từ 1 đến {table.capacity} ghế.",
        )

    session.covers = next_count
    session.version += 1
    db.add(session)
    link = _ensure_session_link(db, branch_id=branch_id, session=session, table_id=table.id)
    link.allocated_guests = next_count
    db.add(link)

    if payload.guest_count is not None and payload.reason:
        event_type = "GUEST_COUNT_CORRECTED"
    elif next_count >= old_count:
        event_type = "GUEST_ADDED"
    else:
        event_type = "GUEST_REMOVED"

    record_table_event(
        db,
        branch_id=branch_id,
        session_id=session.id,
        table_id=table.id,
        event_type=event_type,
        old_data={"guest_count": old_count},
        new_data={"guest_count": next_count, "reason": payload.reason},
        performed_by=actor,
    )
    return table, session


def transfer_table_session(
    db: Session,
    *,
    session_id: str,
    branch_id: str,
    payload: schemas.SessionTransferRequest,
    actor: str,
) -> tuple[models.DiningTable, models.DiningTable, models.DiningTableSession]:
    session = _get_session_with_table(db, session_id=session_id, branch_id=branch_id)
    if session.status != "open":
        raise HTTPException(
            status_code=409,
            detail="Chỉ có thể chuyển bàn khi phiên đang ở trạng thái phục vụ (OPEN).",
        )
    if payload.version is not None and payload.version != session.version:
        raise HTTPException(status_code=409, detail="STALE_VERSION: Phiên bàn đã thay đổi ở thiết bị khác.")
    if payload.target_table_id == session.table_id:
        raise HTTPException(status_code=422, detail="Không thể chuyển sang chính bàn hiện tại.")

    first_id, second_id = sorted([session.table_id, payload.target_table_id])
    locked_first = _lock_table(db, table_id=first_id, branch_id=branch_id)
    locked_second = _lock_table(db, table_id=second_id, branch_id=branch_id)
    source = locked_first if locked_first.id == session.table_id else locked_second
    target = locked_second if locked_second.id == payload.target_table_id else locked_first

    if not target.service_active or target.status == "disabled":
        raise HTTPException(status_code=409, detail="Bàn đích hiện đang ngừng phục vụ.")
    if target.cleaning_required or target.status in {"cleaning", "dirty"}:
        raise HTTPException(status_code=409, detail="Bàn đích đang chờ dọn.")
    if target.status == "reserved" or active_table_session(db, target.id, branch_id) is not None:
        raise HTTPException(status_code=409, detail="Bàn đích đang có khách hoặc đã được giữ chỗ.")
    if target.capacity < session.covers:
        raise HTTPException(
            status_code=422,
            detail=f"Bàn đích ({target.capacity} ghế) không đủ chỗ cho {session.covers} khách.",
        )

    now = datetime.utcnow()
    source_link = db.scalar(
        select(models.SessionTable).where(
            models.SessionTable.session_id == session.id,
            models.SessionTable.table_id == source.id,
            models.SessionTable.released_at.is_(None),
        )
    )
    if source_link is not None:
        source_link.released_at = now
        db.add(source_link)

    session.table_id = target.id
    session.version += 1
    db.add(session)
    db.add(
        models.SessionTable(
            branch_id=branch_id,
            session_id=session.id,
            table_id=target.id,
            allocated_guests=session.covers,
            assigned_at=now,
        )
    )

    source.cleaning_required = True
    source.status = "cleaning"
    target.cleaning_required = False
    target.status = "occupied"
    db.add_all([source, target])

    serving_orders = db.scalars(
        select(models.PosOrder).where(
            models.PosOrder.branch_id == branch_id,
            models.PosOrder.status == "serving",
            or_(
                models.PosOrder.table_session_id == session.id,
                models.PosOrder.table_id == source.id,
            ),
        )
    ).all()
    for order in serving_orders:
        order.table_id = target.id
        order.table_name = target.name
        order.table_session_id = session.id
        db.add(order)

    active_tickets = db.scalars(
        select(models.KitchenTicket).where(
            models.KitchenTicket.branch_id == branch_id,
            or_(
                models.KitchenTicket.table_session_id == session.id,
                models.KitchenTicket.table_id == source.id,
            ),
        )
    ).all()
    for ticket in active_tickets:
        ticket.table_id = target.id
        ticket.table_name = target.name
        ticket.table_session_id = session.id
        db.add(ticket)

    record_table_event(
        db,
        branch_id=branch_id,
        session_id=session.id,
        table_id=target.id,
        event_type="TABLE_TRANSFERRED",
        old_data={"table_id": source.id, "table_name": source.name},
        new_data={"table_id": target.id, "table_name": target.name, "guest_count": session.covers},
        performed_by=actor,
    )
    return source, target, session


def request_session_payment(
    db: Session,
    *,
    session_id: str,
    branch_id: str,
    payload: schemas.SessionVersionActionRequest | None,
    actor: str,
) -> tuple[models.DiningTable, models.DiningTableSession]:
    session = _get_session_with_table(db, session_id=session_id, branch_id=branch_id)
    if payload and payload.version is not None and payload.version != session.version:
        raise HTTPException(status_code=409, detail="STALE_VERSION: Phiên bàn đã thay đổi ở thiết bị khác.")
    if session.status != "open":
        raise HTTPException(status_code=409, detail="Chỉ có thể yêu cầu tính tiền khi bàn đang phục vụ.")
    table = _lock_table(db, table_id=session.table_id, branch_id=branch_id)
    session.status = "payment_pending"
    session.version += 1
    table.status = "payment_pending"
    db.add_all([session, table])
    record_table_event(
        db,
        branch_id=branch_id,
        session_id=session.id,
        table_id=table.id,
        event_type="PAYMENT_REQUESTED",
        old_data={"status": "open"},
        new_data={"status": "payment_pending"},
        performed_by=actor,
    )
    return table, session


def resume_session_ordering(
    db: Session,
    *,
    session_id: str,
    branch_id: str,
    payload: schemas.SessionVersionActionRequest | None,
    actor: str,
) -> tuple[models.DiningTable, models.DiningTableSession]:
    session = _get_session_with_table(db, session_id=session_id, branch_id=branch_id)
    if payload and payload.version is not None and payload.version != session.version:
        raise HTTPException(status_code=409, detail="STALE_VERSION: Phiên bàn đã thay đổi ở thiết bị khác.")
    if session.status != "payment_pending":
        raise HTTPException(status_code=409, detail="Chỉ có thể quay lại gọi món từ trạng thái chờ thanh toán.")
    table = _lock_table(db, table_id=session.table_id, branch_id=branch_id)
    session.status = "open"
    session.version += 1
    table.status = "occupied"
    db.add_all([session, table])
    record_table_event(
        db,
        branch_id=branch_id,
        session_id=session.id,
        table_id=table.id,
        event_type="SESSION_RESUMED",
        old_data={"status": "payment_pending"},
        new_data={"status": "open"},
        performed_by=actor,
    )
    return table, session


def mark_session_paid(
    db: Session,
    *,
    table_id: str,
    branch_id: str,
    actor: str,
    session_id: str | None = None,
) -> models.DiningTableSession | None:
    session = (
        db.get(models.DiningTableSession, session_id)
        if session_id
        else active_table_session(db, table_id, branch_id)
    )
    if session is None or session.status not in {"open", "payment_pending"}:
        return session
    old_status = session.status
    session.status = "paid"
    session.version += 1
    db.add(session)
    table = db.scalar(
        select(models.DiningTable).where(
            models.DiningTable.id == table_id,
            models.DiningTable.branch_id == branch_id,
        )
    )
    if table is not None:
        table.status = "paid"
        db.add(table)
    record_table_event(
        db,
        branch_id=branch_id,
        session_id=session.id,
        table_id=table_id,
        event_type="PAYMENT_COMPLETED",
        old_data={"status": old_status},
        new_data={"status": "paid"},
        performed_by=actor,
    )
    return session


def checkout_table_session(
    db: Session,
    *,
    session_id: str,
    branch_id: str,
    payload: schemas.SessionVersionActionRequest | None,
    actor: str,
) -> models.DiningTable:
    session = _get_session_with_table(db, session_id=session_id, branch_id=branch_id)
    if payload and payload.version is not None and payload.version != session.version:
        raise HTTPException(status_code=409, detail="STALE_VERSION: Phiên bàn đã thay đổi ở thiết bị khác.")
    if session.status not in {"open", "payment_pending", "paid"}:
        raise HTTPException(status_code=409, detail="Phiên bàn đã đóng trước đó.")

    unpaid_orders = (
        db.scalar(
            select(func.count(models.PosOrder.id)).where(
                models.PosOrder.branch_id == branch_id,
                models.PosOrder.table_session_id == session.id,
                models.PosOrder.status == "serving",
            )
        )
        or 0
    )
    if unpaid_orders > 0 and session.status != "paid":
        raise HTTPException(
            status_code=409,
            detail="SESSION_NOT_SETTLED: Bàn còn đơn chưa thanh toán. Vui lòng thanh toán trước khi trả bàn.",
        )

    table = _lock_table(db, table_id=session.table_id, branch_id=branch_id)
    now = datetime.utcnow()
    old_guests = session.covers
    old_status = session.status
    session.status = "closed"
    session.closed_at = now
    session.version += 1
    db.add(session)

    active_links = db.scalars(
        select(models.SessionTable).where(
            models.SessionTable.session_id == session.id,
            models.SessionTable.released_at.is_(None),
        )
    ).all()
    for link in active_links:
        link.released_at = now
        db.add(link)

    table.cleaning_required = True
    table.status = "cleaning" if table.service_active else "disabled"
    db.add(table)

    record_table_event(
        db,
        branch_id=branch_id,
        session_id=session.id,
        table_id=table.id,
        event_type="SESSION_CLOSED",
        old_data={"status": old_status, "guest_count": old_guests},
        new_data={"status": "closed", "table_status": table.status},
        performed_by=actor,
    )
    return table


def mark_table_cleaned(
    db: Session,
    *,
    table_id: str,
    branch_id: str,
    actor: str,
) -> models.DiningTable:
    table = _lock_table(db, table_id=table_id, branch_id=branch_id)
    if active_table_session(db, table.id, branch_id) is not None:
        raise HTTPException(status_code=409, detail="Bàn vẫn đang có khách phục vụ.")
    old_status = derive_table_status(table, None)
    table.cleaning_required = False
    table.status = "available" if table.service_active else "disabled"
    db.add(table)
    record_table_event(
        db,
        branch_id=branch_id,
        table_id=table.id,
        event_type="CLEANING_COMPLETED",
        old_data={"status": old_status},
        new_data={"status": table.status},
        performed_by=actor,
    )
    return table


def save_area_layout(
    db: Session,
    *,
    area: models.DiningArea,
    branch_id: str,
    payload: schemas.FloorPlanSaveRequest,
    actor: str,
) -> tuple[models.FloorPlan, list[models.DiningTable]]:
    plan = ensure_floor_plan(db, branch_id=branch_id, area=area)
    if payload.version != plan.version:
        raise HTTPException(
            status_code=409,
            detail="STALE_VERSION: Sơ đồ khu vực vừa được cập nhật ở thiết bị khác. Vui lòng tải lại.",
        )

    plan.canvas_width = payload.canvas_width
    plan.canvas_height = payload.canvas_height
    plan.entrance_x = min(float(payload.canvas_width - 40), max(0.0, float(payload.entrance_x)))
    plan.entrance_y = min(float(payload.canvas_height - 40), max(0.0, float(payload.entrance_y)))
    plan.entrance_rotation = float(payload.entrance_rotation)
    plan.version += 1
    db.add(plan)

    area_tables = {
        table.id: table
        for table in db.scalars(
            select(models.DiningTable)
            .where(
                models.DiningTable.branch_id == branch_id,
                models.DiningTable.area_id == area.id,
                models.DiningTable.active.is_(True),
            )
            .options(selectinload(models.DiningTable.area))
        ).all()
    }
    for item in payload.tables:
        table = area_tables.get(item.id)
        if table is None:
            continue
        table.position_x = min(float(payload.canvas_width - item.width), max(0.0, float(item.x)))
        table.position_y = min(float(payload.canvas_height - item.height), max(0.0, float(item.y)))
        table.width = float(item.width)
        table.height = float(item.height)
        table.rotation = float(item.rotation)
        if item.shape in {"rectangle", "circle"}:
            table.shape = item.shape
        db.add(table)

    record_table_event(
        db,
        branch_id=branch_id,
        event_type="LAYOUT_UPDATED",
        new_data={"area_id": area.id, "version": plan.version, "table_count": len(payload.tables)},
        performed_by=actor,
    )
    return plan, list(area_tables.values())
