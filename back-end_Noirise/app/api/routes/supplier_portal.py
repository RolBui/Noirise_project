from __future__ import annotations

from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app import models, schemas
from app.core.auth import AuthenticatedUser, require_supplier_user
from app.db.session import get_db
from app.services import serialize_purchase_order


router = APIRouter()


def supplier_order_query():
    return (
        select(models.PurchaseOrder)
        .options(
            selectinload(models.PurchaseOrder.supplier),
            selectinload(models.PurchaseOrder.warehouse),
            selectinload(models.PurchaseOrder.lines)
            .selectinload(models.PurchaseOrderLine.ingredient)
            .selectinload(models.Ingredient.unit),
            selectinload(models.PurchaseOrder.lines).selectinload(
                models.PurchaseOrderLine.unit
            ),
        )
        .order_by(models.PurchaseOrder.created_at.desc())
    )


def get_supplier_order_or_404(
    order_id: str,
    supplier_id: str,
    db: Session,
) -> models.PurchaseOrder:
    order = db.scalar(
        supplier_order_query().where(
            models.PurchaseOrder.id == order_id,
            models.PurchaseOrder.supplier_id == supplier_id,
            models.PurchaseOrder.status != "draft",
        )
    )
    if order is None:
        raise HTTPException(status_code=404, detail="Purchase order not found")
    return order


@router.get("/purchase-orders")
def list_supplier_purchase_orders(
    status: str | None = None,
    context: AuthenticatedUser = Depends(require_supplier_user),
    db: Session = Depends(get_db),
) -> list[dict]:
    query = supplier_order_query().where(
        models.PurchaseOrder.supplier_id == context.supplier_id,
        models.PurchaseOrder.status != "draft",
    )
    if status:
        query = query.where(models.PurchaseOrder.status == status)
    orders = db.scalars(query).all()
    return [serialize_purchase_order(order) for order in orders]


@router.get("/purchase-orders/{order_id}")
def get_supplier_purchase_order(
    order_id: str,
    context: AuthenticatedUser = Depends(require_supplier_user),
    db: Session = Depends(get_db),
) -> dict:
    order = get_supplier_order_or_404(order_id, context.supplier_id or "", db)
    if order.status == "sent" and order.supplier_viewed_at is None:
        order.status = "viewed"
        order.supplier_viewed_at = datetime.utcnow()
        db.add(order)
        db.commit()
        order = get_supplier_order_or_404(order.id, context.supplier_id or "", db)
    return serialize_purchase_order(order)


@router.post("/purchase-orders/{order_id}/confirm")
def confirm_supplier_purchase_order(
    order_id: str,
    payload: schemas.PurchaseOrderSupplierConfirm,
    context: AuthenticatedUser = Depends(require_supplier_user),
    db: Session = Depends(get_db),
) -> dict:
    order = get_supplier_order_or_404(order_id, context.supplier_id or "", db)
    if order.status in {"received", "cancelled"}:
        raise HTTPException(status_code=400, detail="Order is already closed")

    lines_by_id = {line.id: line for line in order.lines}
    for line_payload in payload.lines:
        line = lines_by_id.get(line_payload.line_id)
        if line is None:
            raise HTTPException(status_code=400, detail="Order line not found")
        if line_payload.confirmed_qty < 0:
            raise HTTPException(status_code=400, detail="Quantity cannot be negative")
        line.confirmed_qty = line_payload.confirmed_qty
        line.confirmed_unit_price = (
            line_payload.confirmed_unit_price
            if line_payload.confirmed_unit_price is not None
            else line.proposed_unit_price
        )
        line.status = line_payload.status
        line.supplier_note = line_payload.supplier_note
        db.add(line)

    order.contact_name = payload.contact_name or order.contact_name
    order.contact_phone = payload.contact_phone or order.contact_phone
    order.delivery_note = payload.delivery_note or order.delivery_note
    order.supplier_confirmed_at = datetime.utcnow()
    active_lines = [line for line in order.lines if line.status != "out_of_stock"]
    if not active_lines:
        order.status = "rejected"
    elif any(
        line.status != "confirmed"
        or (line.confirmed_qty is not None and line.confirmed_qty < line.ordered_qty)
        for line in order.lines
    ):
        order.status = "partially_confirmed"
    else:
        order.status = "confirmed"
    db.add(order)
    db.commit()
    order = get_supplier_order_or_404(order.id, context.supplier_id or "", db)
    return serialize_purchase_order(order)
