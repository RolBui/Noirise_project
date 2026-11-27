from __future__ import annotations

import re
import unicodedata
from datetime import datetime
from secrets import token_urlsafe

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app import models, schemas
from app.core.auth import AuthenticatedUser, require_permission
from app.db.session import get_db
from app.services import (
    create_stock_document,
    get_default_branch,
    get_default_warehouse,
    next_purchase_order_no,
    serialize_purchase_order,
)

router = APIRouter()


def normalize_inventory_name(value: str) -> str:
    normalized = unicodedata.normalize("NFD", value.strip().lower())
    normalized = "".join(
        character for character in normalized if unicodedata.category(character) != "Mn"
    )
    return re.sub(r"\s+", " ", normalized.replace("đ", "d"))


def next_auto_ingredient_sku(db: Session) -> str:
    while True:
        sku = f"AUTO-{models.new_id().replace('-', '')[:16].upper()}"
        exists = db.scalar(
            select(models.Ingredient.id).where(models.Ingredient.sku == sku)
        )
        if exists is None:
            return sku


def resolve_purchase_order_line_ingredient(
    db: Session,
    *,
    order: models.PurchaseOrder,
    line: models.PurchaseOrderLine,
    unit_cost: float,
) -> models.Ingredient:
    if line.ingredient_id:
        ingredient = db.get(models.Ingredient, line.ingredient_id)
        if ingredient is not None:
            return ingredient

    item_name = (line.ingredient_name or "").strip()
    if not item_name:
        raise HTTPException(status_code=400, detail="Dòng PO chưa có tên mặt hàng")

    unit = line.unit
    if unit is None and line.unit_name:
        unit = db.scalar(select(models.Unit).where(models.Unit.symbol == line.unit_name))
    if unit is None:
        raise HTTPException(
            status_code=400,
            detail=f'Dòng "{item_name}" chưa có đơn vị nhập kho',
        )

    category_name = (
        (line.category_name or "").strip()
        or ((order.supplier.category or "").strip() if order.supplier else "")
        or "Khác"
    )
    normalized_name = normalize_inventory_name(item_name)
    candidates = db.scalars(
        select(models.Ingredient).where(
            models.Ingredient.branch_id == order.branch_id,
            models.Ingredient.category == category_name,
            models.Ingredient.unit_id == unit.id,
        )
    ).all()
    ingredient = next(
        (
            candidate
            for candidate in candidates
            if normalize_inventory_name(candidate.name) == normalized_name
        ),
        None,
    )

    if ingredient is None:
        ingredient = models.Ingredient(
            branch_id=order.branch_id,
            unit_id=unit.id,
            supplier_id=order.supplier_id,
            sku=next_auto_ingredient_sku(db),
            name=item_name,
            category=category_name,
            current_stock=0,
            minimum_stock=0,
            latest_unit_cost=unit_cost,
            active=True,
            status="active",
        )
        db.add(ingredient)
        db.flush()

    line.ingredient_id = ingredient.id
    line.category_name = category_name
    line.unit_id = unit.id
    line.unit_name = unit.symbol
    db.add(line)

    if order.supplier_id:
        supplier_link = db.scalar(
            select(models.SupplierIngredient).where(
                models.SupplierIngredient.supplier_id == order.supplier_id,
                models.SupplierIngredient.ingredient_id == ingredient.id,
                models.SupplierIngredient.purchase_unit_id == unit.id,
            )
        )
        if supplier_link is None:
            db.add(
                models.SupplierIngredient(
                    supplier_id=order.supplier_id,
                    ingredient_id=ingredient.id,
                    supplier_sku=item_name,
                    purchase_unit_id=unit.id,
                    pack_to_base_factor=1,
                    last_purchase_price=unit_cost,
                    is_preferred=ingredient.supplier_id == order.supplier_id,
                )
            )
        else:
            supplier_link.supplier_sku = supplier_link.supplier_sku or item_name
            supplier_link.last_purchase_price = unit_cost
            db.add(supplier_link)

    return ingredient


def purchase_order_query():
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


def get_purchase_order_or_404(order_id: str, db: Session) -> models.PurchaseOrder:
    order = db.scalar(
        purchase_order_query().where(models.PurchaseOrder.id == order_id)
    )
    if order is None:
        raise HTTPException(status_code=404, detail="Purchase order not found")
    return order


def get_purchase_order_by_token_or_404(
    token: str, db: Session
) -> models.PurchaseOrder:
    order = db.scalar(
        purchase_order_query().where(models.PurchaseOrder.public_token == token)
    )
    if order is None:
        raise HTTPException(status_code=404, detail="Purchase order link not found")
    return order


@router.get("")
def list_purchase_orders(
    status: str | None = None,
    context: AuthenticatedUser = Depends(require_permission("purchasing.manage")),
    db: Session = Depends(get_db),
) -> list[dict]:
    query = purchase_order_query()
    if status:
        query = query.where(models.PurchaseOrder.status == status)
    orders = db.scalars(query).all()
    return [serialize_purchase_order(order) for order in orders]


@router.post("", status_code=201)
def create_purchase_order(
    payload: schemas.PurchaseOrderCreate,
    context: AuthenticatedUser = Depends(require_permission("purchasing.manage")),
    db: Session = Depends(get_db),
) -> dict:
    branch = db.get(models.Branch, payload.branch_id) if payload.branch_id else None
    branch = branch or get_default_branch(db)
    warehouse = (
        db.get(models.Warehouse, payload.warehouse_id)
        if payload.warehouse_id
        else get_default_warehouse(db, branch)
    )
    supplier = (
        db.get(models.Supplier, payload.supplier_id)
        if payload.supplier_id
        else None
    )
    if warehouse is None:
        raise HTTPException(status_code=400, detail="Warehouse not found")
    if not payload.lines:
        raise HTTPException(status_code=400, detail="Purchase order needs lines")

    order = models.PurchaseOrder(
        branch_id=branch.id,
        warehouse_id=warehouse.id,
        supplier_id=supplier.id if supplier else None,
        order_no=next_purchase_order_no(db),
        status="draft",
        source_channel=payload.source_channel,
        supplier_name=payload.supplier_name or (supplier.name if supplier else None),
        contact_name=payload.contact_name or (supplier.contact_name if supplier else None),
        contact_phone=payload.contact_phone or (supplier.phone if supplier else None),
        needed_at=payload.needed_at,
        delivery_note=payload.delivery_note,
        note=payload.note,
        created_by=payload.created_by or context.user.full_name,
    )
    db.add(order)
    db.flush()

    for line_payload in payload.lines:
        ingredient = (
            db.get(models.Ingredient, line_payload.ingredient_id)
            if line_payload.ingredient_id
            else None
        )
        ingredient_name = (line_payload.ingredient_name or "").strip()
        category_name = (line_payload.category_name or "").strip()
        if ingredient is None and not ingredient_name:
            raise HTTPException(
                status_code=400,
                detail="Each purchase order line needs an ingredient or ingredient name",
            )
        if ingredient is None and not category_name:
            raise HTTPException(
                status_code=400,
                detail="Free-text purchase order lines need a category",
            )

        unit = db.get(models.Unit, line_payload.unit_id) if line_payload.unit_id else None
        if unit is None and ingredient is not None:
            unit = ingredient.unit
        if ingredient is not None and unit is None:
            raise HTTPException(status_code=400, detail="Unit not found")
        if unit is None and not (line_payload.unit_name or "").strip():
            raise HTTPException(
                status_code=400,
                detail="Each purchase order line needs a unit",
            )

        proposed_unit_price = (
            line_payload.proposed_unit_price
            if line_payload.proposed_unit_price is not None
            else (ingredient.latest_unit_cost if ingredient is not None else 0)
        )
        if supplier and ingredient and unit:
            supplier_link = db.scalar(
                select(models.SupplierIngredient).where(
                    models.SupplierIngredient.supplier_id == supplier.id,
                    models.SupplierIngredient.ingredient_id == ingredient.id,
                    models.SupplierIngredient.purchase_unit_id == unit.id,
                )
            )
            if supplier_link is None:
                supplier_link = models.SupplierIngredient(
                    supplier_id=supplier.id,
                    ingredient_id=ingredient.id,
                    purchase_unit_id=unit.id,
                    pack_to_base_factor=1,
                    last_purchase_price=proposed_unit_price,
                    is_preferred=ingredient.supplier_id is None,
                )
                db.add(supplier_link)
            else:
                supplier_link.last_purchase_price = proposed_unit_price
                db.add(supplier_link)
            if ingredient.supplier_id is None:
                ingredient.supplier_id = supplier.id
                db.add(ingredient)
        order.lines.append(
            models.PurchaseOrderLine(
                ingredient_id=ingredient.id if ingredient else None,
                ingredient_name=ingredient.name if ingredient else ingredient_name,
                category_name=ingredient.category if ingredient else category_name,
                unit_id=unit.id if unit else None,
                unit_name=(unit.symbol if unit else (line_payload.unit_name or "").strip()),
                ordered_qty=line_payload.ordered_qty,
                proposed_unit_price=proposed_unit_price,
                status="pending",
                note=line_payload.note,
            )
        )

    db.add(
        models.AuditLog(
            branch_id=branch.id,
            actor=payload.created_by or context.user.full_name,
            action="created",
            entity_type="purchase_order",
            entity_id=order.id,
            before=None,
            after={"order_no": order.order_no, "status": order.status},
        )
    )
    db.commit()
    order = get_purchase_order_or_404(order.id, db)
    return serialize_purchase_order(order)


@router.post("/{order_id}/send-link")
def send_purchase_order_link(
    order_id: str,
    payload: schemas.PurchaseOrderSend,
    context: AuthenticatedUser = Depends(require_permission("purchasing.manage")),
    db: Session = Depends(get_db),
) -> dict:
    order = get_purchase_order_or_404(order_id, db)
    if order.status in {"received", "cancelled"}:
        raise HTTPException(status_code=400, detail="Order is already closed")
    if not order.public_token:
        order.public_token = token_urlsafe(24)
    order.source_channel = payload.channel
    order.status = "sent"
    order.sent_at = datetime.utcnow()
    db.add(order)
    db.commit()
    order = get_purchase_order_or_404(order.id, db)
    return serialize_purchase_order(order)


@router.get("/public/{token}")
def get_public_purchase_order(token: str, db: Session = Depends(get_db)) -> dict:
    order = get_purchase_order_by_token_or_404(token, db)
    if order.status == "sent" and order.supplier_viewed_at is None:
        order.status = "viewed"
        order.supplier_viewed_at = datetime.utcnow()
        db.add(order)
        db.commit()
        order = get_purchase_order_by_token_or_404(token, db)
    return serialize_purchase_order(order)


@router.post("/public/{token}/confirm")
def confirm_public_purchase_order(
    token: str,
    payload: schemas.PurchaseOrderSupplierConfirm,
    db: Session = Depends(get_db),
) -> dict:
    order = get_purchase_order_by_token_or_404(token, db)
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
    order = get_purchase_order_by_token_or_404(token, db)
    return serialize_purchase_order(order)


@router.post("/{order_id}/receive")
def receive_purchase_order(
    order_id: str,
    payload: schemas.PurchaseOrderReceive,
    context: AuthenticatedUser = Depends(require_permission("purchasing.manage")),
    db: Session = Depends(get_db),
) -> dict:
    order = get_purchase_order_or_404(order_id, db)
    if order.status in {"received", "cancelled"}:
        raise HTTPException(status_code=400, detail="Order is already closed")
    if not payload.lines:
        raise HTTPException(status_code=400, detail="Receipt needs lines")

    lines_by_id = {line.id: line for line in order.lines}
    stock_lines: list[schemas.StockDocumentLineCreate] = []
    for line_payload in payload.lines:
        line = lines_by_id.get(line_payload.line_id)
        if line is None:
            raise HTTPException(status_code=400, detail="Order line not found")
        if line_payload.received_qty <= 0:
            continue
        unit_cost = (
            line_payload.unit_cost
            if line_payload.unit_cost is not None
            else (
                line.confirmed_unit_price
                if line.confirmed_unit_price is not None
                else line.proposed_unit_price
            )
        )
        ingredient = resolve_purchase_order_line_ingredient(
            db,
            order=order,
            line=line,
            unit_cost=unit_cost,
        )
        line.received_qty = line_payload.received_qty
        db.add(line)
        stock_lines.append(
            schemas.StockDocumentLineCreate(
                ingredient_id=ingredient.id,
                quantity=line_payload.received_qty,
                source_unit_id=line.unit_id,
                source_quantity=line_payload.received_qty,
                conversion_factor=1,
                unit_cost=unit_cost,
                note=line_payload.note or line.note,
            )
        )

    if not stock_lines:
        raise HTTPException(status_code=400, detail="Receipt quantity must be positive")

    document = create_stock_document(
        db,
        payload=schemas.StockDocumentCreate(
            document_type="receipt",
            warehouse_id=order.warehouse_id,
            partner_name=order.supplier_name
            or (order.supplier.name if order.supplier else None),
            occurred_at=payload.occurred_at,
            reference_type="purchase_order",
            reference_id=order.order_no,
            reason_code="supplier_po",
            reason="Nhập hàng từ đơn đặt NCC",
            note=payload.note,
            created_by=payload.received_by or context.user.full_name,
            posted_by=payload.received_by or context.user.full_name,
            branch_id=order.branch_id,
            post_now=True,
            idempotency_key=f"po-receive-{order.id}",
            lines=stock_lines,
        ),
    )
    order.status = "received"
    order.received_at = datetime.utcnow()
    order.received_document_id = document.id
    order.invoice_no = payload.invoice_no
    db.add(order)
    db.commit()
    order = get_purchase_order_or_404(order.id, db)
    return serialize_purchase_order(order)
