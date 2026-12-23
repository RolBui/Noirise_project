from __future__ import annotations

from collections import defaultdict
from datetime import date, datetime, time, timedelta, timezone
import secrets
from zoneinfo import ZoneInfo

from sqlalchemy import Select, and_, case, func, or_, select
from sqlalchemy.orm import Session, selectinload

from app import models, schemas


def get_default_branch(db: Session) -> models.Branch:
    branch = db.scalar(select(models.Branch).order_by(models.Branch.name))
    if branch is None:
        branch = models.Branch(name="Chi nhánh Quận 1", code="district-1")
        db.add(branch)
        db.commit()
        db.refresh(branch)
    return branch


def get_default_warehouse(db: Session, branch: models.Branch | None = None) -> models.Warehouse:
    branch = branch or get_default_branch(db)
    warehouse = db.scalar(
        select(models.Warehouse)
        .where(models.Warehouse.branch_id == branch.id)
        .where(models.Warehouse.active.is_(True))
        .order_by(models.Warehouse.name)
    )
    if warehouse is None:
        warehouse = models.Warehouse(
            branch_id=branch.id,
            name="Kho chinh",
            code=f"{branch.code}-main",
            kind="store",
        )
        db.add(warehouse)
        db.flush()
        db.add(
            models.StorageLocation(
                warehouse_id=warehouse.id,
                name="Mac dinh",
                code="DEFAULT",
            )
        )
        db.flush()
    return warehouse


def get_default_location(
    db: Session, warehouse: models.Warehouse
) -> models.StorageLocation:
    location = db.scalar(
        select(models.StorageLocation)
        .where(models.StorageLocation.warehouse_id == warehouse.id)
        .order_by(models.StorageLocation.name)
    )
    if location is None:
        location = models.StorageLocation(
            warehouse_id=warehouse.id,
            name="Mac dinh",
            code="DEFAULT",
        )
        db.add(location)
        db.flush()
    return location


def get_ingredient_setting(
    ingredient: models.Ingredient, warehouse_id: str | None = None
) -> models.IngredientWarehouseSetting | None:
    settings = [
        setting
        for setting in ingredient.warehouse_settings
        if setting.is_enabled and (warehouse_id is None or setting.warehouse_id == warehouse_id)
    ]
    return settings[0] if settings else None


def get_ingredient_balance(
    ingredient: models.Ingredient, warehouse_id: str | None = None
) -> models.StockBalance | None:
    balances = [
        balance
        for balance in ingredient.stock_balances
        if warehouse_id is None or balance.warehouse_id == warehouse_id
    ]
    return balances[0] if balances else None


def get_or_create_warehouse_setting(
    db: Session,
    *,
    branch_id: str | None,
    warehouse_id: str,
    ingredient: models.Ingredient,
) -> models.IngredientWarehouseSetting:
    setting = db.scalar(
        select(models.IngredientWarehouseSetting).where(
            models.IngredientWarehouseSetting.ingredient_id == ingredient.id,
            models.IngredientWarehouseSetting.warehouse_id == warehouse_id,
        )
    )
    if setting is None:
        setting = models.IngredientWarehouseSetting(
            branch_id=branch_id,
            warehouse_id=warehouse_id,
            ingredient_id=ingredient.id,
            min_qty=ingredient.minimum_stock,
            target_qty=max(ingredient.minimum_stock * 2, ingredient.current_stock),
            preferred_supplier_id=ingredient.supplier_id,
        )
        db.add(setting)
        db.flush()
    return setting


def get_or_create_stock_balance(
    db: Session,
    *,
    branch_id: str | None,
    warehouse_id: str,
    ingredient: models.Ingredient,
) -> models.StockBalance:
    balance = db.scalar(
        select(models.StockBalance).where(
            models.StockBalance.branch_id == branch_id,
            models.StockBalance.warehouse_id == warehouse_id,
            models.StockBalance.ingredient_id == ingredient.id,
        )
    )
    if balance is None:
        balance = models.StockBalance(
            branch_id=branch_id,
            warehouse_id=warehouse_id,
            ingredient_id=ingredient.id,
            # A newly introduced warehouse must start at zero. Copying the
            # legacy ingredient mirror here would duplicate one warehouse's
            # stock into every new warehouse during the first transfer.
            quantity=0,
            average_unit_cost=ingredient.latest_unit_cost,
        )
        db.add(balance)
        db.flush()
    return balance


def get_ingredient_purchase_cost_trends(
    db: Session,
    *,
    branch_id: str | None,
    ingredient_ids: list[str],
) -> dict[str, tuple[float | None, float | None]]:
    """Return the two most recent inbound costs for each ingredient.

    The stock balance retains the weighted-average cost.  This small history is
    intentionally separate: it lets the UI describe whether the *latest
    purchase price* changed without overwriting the value of prior receipts.
    """
    if not ingredient_ids:
        return {}

    query = (
        select(
            models.InventoryMovement.ingredient_id,
            models.InventoryMovement.unit_cost,
        )
        .where(
            models.InventoryMovement.ingredient_id.in_(ingredient_ids),
            models.InventoryMovement.movement_type.in_(("receipt", "opening_balance")),
            models.InventoryMovement.quantity > 0,
        )
        .order_by(
            models.InventoryMovement.ingredient_id,
            models.InventoryMovement.created_at.desc(),
            models.InventoryMovement.id.desc(),
        )
    )
    if branch_id:
        query = query.where(models.InventoryMovement.branch_id == branch_id)
    rows = db.execute(query).all()

    history: dict[str, list[float]] = defaultdict(list)
    for ingredient_id, unit_cost in rows:
        if len(history[ingredient_id]) < 2 and unit_cost is not None:
            history[ingredient_id].append(float(unit_cost))

    return {
        ingredient_id: (
            costs[0] if costs else None,
            costs[1] if len(costs) > 1 else None,
        )
        for ingredient_id, costs in history.items()
    }


def stock_status(
    *,
    available_qty: float,
    on_hand_qty: float,
    min_qty: float | None,
    max_qty: float | None,
) -> str:
    if available_qty <= 0:
        return "out"
    if min_qty is not None and available_qty <= min_qty:
        return "low_stock"
    if max_qty is not None and on_hand_qty > max_qty:
        return "overstock"
    return "normal"


def stock_status_label(status: str) -> str:
    return {
        "out": "Hết hàng",
        "low_stock": "Sắp hết",
        "overstock": "Dư tồn",
        "normal": "Ổn định",
    }.get(status, status)


def serialize_ingredient(
    ingredient: models.Ingredient,
    *,
    warehouse_id: str | None = None,
    purchase_cost_trend: tuple[float | None, float | None] | None = None,
) -> dict:
    setting = get_ingredient_setting(ingredient, warehouse_id)
    balance = get_ingredient_balance(ingredient, warehouse_id)
    supplier_link = next(
        (link for link in ingredient.supplier_links if link.is_preferred),
        ingredient.supplier_links[0] if ingredient.supplier_links else None,
    )
    preferred_supplier = (
        setting.preferred_supplier if setting and setting.preferred_supplier else None
    )
    supplier = preferred_supplier or ingredient.supplier

    # StockBalance is the canonical inventory source. Ingredient stock/cost fields
    # remain compatibility mirrors for older reports only.
    current_stock = balance.quantity if balance else 0
    reserved_stock = balance.reserved_quantity if balance else 0
    available_stock = current_stock - reserved_stock
    min_qty = (
        setting.min_qty
        if setting and setting.min_qty is not None
        else ingredient.minimum_stock
    )
    target_qty = (
        setting.target_qty
        if setting and setting.target_qty is not None
        else max(min_qty * 2, current_stock)
    )
    max_qty = setting.max_qty if setting else None
    unit_cost = (
        balance.average_unit_cost
        if (balance and balance.average_unit_cost > 0)
        else (ingredient.latest_unit_cost or 0)
    )
    status = stock_status(
        available_qty=available_stock,
        on_hand_qty=current_stock,
        min_qty=min_qty,
        max_qty=max_qty,
    )
    purchase_unit = (
        supplier_link.purchase_unit
        if supplier_link and supplier_link.purchase_unit
        else ingredient.unit
    )
    recipe_unit = ingredient.recipe_unit or ingredient.unit
    purchase_conversions = [
        {
            "id": conversion.id,
            "unit_id": conversion.from_unit_id,
            "unit_symbol": conversion.from_unit.symbol,
            "factor": conversion.factor,
            "label": conversion.label
            or f"1 {conversion.from_unit.symbol} = {conversion.factor:g} {ingredient.unit.symbol}",
        }
        for conversion in ingredient.unit_conversions
        if conversion.effective_to is None and conversion.to_unit_id == ingredient.unit_id
    ]
    supplier_products = [
        {
            "id": link.id,
            "supplier_id": link.supplier_id,
            "supplier_name": link.supplier.name if link.supplier else None,
            "supplier_sku": link.supplier_sku,
            "purchase_unit_id": link.purchase_unit_id,
            "purchase_unit_symbol": link.purchase_unit.symbol if link.purchase_unit else None,
            "inner_unit_id": link.inner_unit_id,
            "inner_unit_symbol": link.inner_unit.symbol if link.inner_unit else None,
            "units_per_purchase": link.units_per_purchase,
            "base_quantity_per_inner": link.base_quantity_per_inner,
            "pack_to_base_factor": link.pack_to_base_factor,
            "package_label": link.package_label,
            "last_purchase_price": link.last_purchase_price,
            "is_preferred": link.is_preferred,
        }
        for link in ingredient.supplier_links
    ]
    latest_purchase_cost, previous_purchase_cost = purchase_cost_trend or (
        ingredient.latest_unit_cost,
        None,
    )
    if latest_purchase_cost is None:
        latest_purchase_cost = ingredient.latest_unit_cost
    price_change_percent = (
        round(
            ((latest_purchase_cost - previous_purchase_cost)
            / previous_purchase_cost)
            * 100,
            1,
        )
        if previous_purchase_cost and previous_purchase_cost > 0
        else None
    )
    return {
        "id": ingredient.id,
        "sku": ingredient.sku,
        "name": ingredient.name,
        "category": ingredient.category,
        "current_stock": current_stock,
        "available_stock": available_stock,
        "reserved_stock": reserved_stock,
        "minimum_stock": min_qty,
        "target_stock": target_qty,
        "maximum_stock": max_qty,
        "average_unit_cost": unit_cost,
        "latest_purchase_cost": latest_purchase_cost,
        "previous_purchase_cost": previous_purchase_cost,
        "latest_purchase_change_percent": price_change_percent,
        # Backward-compatible alias. New clients should use average_unit_cost.
        "latest_unit_cost": unit_cost,
        "unit_id": ingredient.unit_id,
        "unit_symbol": ingredient.unit.symbol,
        "base_unit_id": ingredient.unit_id,
        "base_unit_symbol": ingredient.unit.symbol,
        "recipe_unit_id": recipe_unit.id,
        "recipe_unit_symbol": recipe_unit.symbol,
        "purchase_unit_id": purchase_unit.id,
        "purchase_unit_symbol": purchase_unit.symbol,
        "pack_to_base_factor": supplier_link.pack_to_base_factor
        if supplier_link
        else 1,
        "package_label": supplier_link.package_label if supplier_link else None,
        "purchase_current_stock": (
            round(current_stock / supplier_link.pack_to_base_factor, 2)
            if supplier_link and supplier_link.pack_to_base_factor > 0
            else current_stock
        ),
        "purchase_unit_cost": (
            round(unit_cost * supplier_link.pack_to_base_factor, 2)
            if supplier_link and supplier_link.pack_to_base_factor > 0
            else unit_cost
        ),
        "purchase_latest_cost": (
            round(
                supplier_link.last_purchase_price
                if (supplier_link and supplier_link.last_purchase_price is not None)
                else (latest_purchase_cost * (supplier_link.pack_to_base_factor if supplier_link else 1.0)),
                2,
            )
        ),
        "purchase_conversions": purchase_conversions,
        "supplier_products": supplier_products,
        "supplier_count": len({link.supplier_id for link in ingredient.supplier_links if link.supplier_id}),
        "supplier_id": supplier.id if supplier else None,
        "supplier_name": supplier.name if supplier else None,
        "warehouse_id": balance.warehouse_id if balance else (setting.warehouse_id if setting else None),
        "warehouse_name": balance.warehouse.name if balance and balance.warehouse else None,
        "warehouse_setting_id": setting.id if setting else None,
        "default_location_id": setting.default_location_id if setting else None,
        "default_location_name": setting.default_location.name
        if setting and setting.default_location
        else None,
        "allow_fraction": ingredient.allow_fraction,
        "quantity_precision": ingredient.quantity_precision,
        "track_lot": ingredient.track_lot,
        "track_expiry": ingredient.track_expiry,
        "shelf_life_days_default": ingredient.shelf_life_days_default,
        "expiry_alert_days": ingredient.expiry_alert_days,
        "storage_instruction": ingredient.storage_instruction,
        "status": status,
        "status_label": stock_status_label(status),
        "master_status": ingredient.status,
        "active": ingredient.active and ingredient.status == "active",
    }


def serialize_stock_document(document: models.StockDocument) -> dict:
    return {
        "id": document.id,
        "document_no": document.document_no,
        "document_type": document.document_type,
        "status": document.status,
        "warehouse_id": document.warehouse_id,
        "warehouse_name": document.warehouse.name if document.warehouse else None,
        "occurred_at": document.occurred_at.isoformat()
        if document.occurred_at
        else None,
        "reference_type": document.reference_type,
        "reference_id": document.reference_id,
        "reason_code": document.reason_code,
        "issue_scope": document.issue_scope,
        "reversal_of_id": document.reversal_of_id,
        "partner_name": document.partner_name,
        "supplier_id": document.supplier_id,
        "supplier_name": document.supplier.name if document.supplier else None,
        "recipient_name": document.recipient_name,
        "recipient_phone": document.recipient_phone,
        "destination_address": document.destination_address,
        "delivery_at": document.delivery_at.isoformat() if document.delivery_at else None,
        "reason": document.reason,
        "note": document.note,
        "created_by": document.created_by,
        "posted_by": document.posted_by,
        "created_at": document.created_at.isoformat(),
        "posted_at": document.posted_at.isoformat() if document.posted_at else None,
        "line_count": len(document.lines),
        "total_quantity": sum(line.quantity for line in document.lines),
        "total_cost": sum(line.total_cost for line in document.lines),
        "lines": [
            {
                "id": line.id,
                "ingredient_id": line.ingredient_id,
                "ingredient_name": line.ingredient.name,
                "unit_symbol": line.ingredient.unit.symbol,
                "quantity": line.quantity,
                "source_unit_id": line.source_unit_id,
                "source_unit_symbol": (
                    line.source_unit.symbol
                    if line.source_unit
                    else line.ingredient.unit.symbol
                ),
                "supplier_ingredient_id": line.supplier_ingredient_id,
                "source_quantity": (
                    line.source_quantity
                    if line.source_quantity is not None
                    else line.quantity
                ),
                "conversion_factor": line.conversion_factor,
                "package_inner_unit_id": line.package_inner_unit_id,
                "package_inner_unit_symbol": (
                    line.package_inner_unit.symbol
                    if line.package_inner_unit
                    else None
                ),
                "package_units_per_purchase": line.package_units_per_purchase,
                "package_base_quantity_per_inner": line.package_base_quantity_per_inner,
                "package_label": line.package_label,
                "unit_cost": line.unit_cost,
                "purchase_unit_cost": (
                    round(line.total_cost / line.source_quantity, 2)
                    if (line.source_quantity and line.source_quantity > 0)
                    else round(line.unit_cost * line.conversion_factor, 2)
                ),
                "total_cost": line.total_cost,
                "note": line.note,
            }
            for line in document.lines
        ],
    }


def stock_document_query() -> Select[tuple[models.StockDocument]]:
    return (
        select(models.StockDocument)
        .options(
            selectinload(models.StockDocument.warehouse),
            selectinload(models.StockDocument.lines)
            .selectinload(models.StockDocumentLine.ingredient)
            .selectinload(models.Ingredient.unit),
            selectinload(models.StockDocument.lines)
            .selectinload(models.StockDocumentLine.source_unit),
            selectinload(models.StockDocument.lines)
            .selectinload(models.StockDocumentLine.package_inner_unit),
        )
        .order_by(models.StockDocument.created_at.desc())
    )


def next_stock_document_no(db: Session, document_type: str) -> str:
    prefix = {
        "opening_balance": "OPN",
        "receipt": "GRN",
        "issue": "ISS",
        "adjustment": "ADJ",
        "waste": "WST",
        "purchase_return": "PRT",
        "transfer_in": "TRI",
        "transfer_out": "TRO",
        "kitchen_issue": "KIS",
        "kitchen_return": "KRT",
        "stocktake_gain": "STG",
        "stocktake_loss": "STL",
        "prep_consume": "PRC",
        "prep_produce": "PRP",
        "sale_consumption": "SAL",
    }.get(document_type, "INV")
    count = (
        db.scalar(
            select(func.count(models.StockDocument.id)).where(
                models.StockDocument.document_type == document_type
            )
        )
        or 0
    )
    return f"{prefix}-{count + 1:05d}"


def next_stock_transfer_no(db: Session) -> str:
    count = db.scalar(select(func.count(models.StockTransfer.id))) or 0
    return f"TRF-{count + 1:05d}"


def serialize_stock_transfer(transfer: models.StockTransfer) -> dict:
    status_labels = {
        "draft": "Nháp",
        "dispatched": "Đang vận chuyển",
        "received": "Đã nhận",
        "cancelled": "Đã hủy",
    }
    return {
        "id": transfer.id,
        "transfer_no": transfer.transfer_no,
        "status": transfer.status,
        "status_label": status_labels.get(transfer.status, transfer.status),
        "priority": transfer.priority,
        "priority_label": "Cấp bù khẩn" if transfer.priority == "urgent" else "Thường",
        "source_branch_id": transfer.source_branch_id,
        "source_branch_name": transfer.source_branch.name if transfer.source_branch else None,
        "destination_branch_id": transfer.destination_branch_id,
        "destination_branch_name": transfer.destination_branch.name if transfer.destination_branch else None,
        "source_warehouse_id": transfer.source_warehouse_id,
        "source_warehouse_name": transfer.source_warehouse.name if transfer.source_warehouse else None,
        "destination_warehouse_id": transfer.destination_warehouse_id,
        "destination_warehouse_name": transfer.destination_warehouse.name if transfer.destination_warehouse else None,
        "source_document_id": transfer.source_document_id,
        "destination_document_id": transfer.destination_document_id,
        "reason": transfer.reason,
        "note": transfer.note,
        "created_by": transfer.created_by,
        "dispatched_by": transfer.dispatched_by,
        "received_by": transfer.received_by,
        "created_at": transfer.created_at.isoformat(),
        "dispatched_at": transfer.dispatched_at.isoformat() if transfer.dispatched_at else None,
        "received_at": transfer.received_at.isoformat() if transfer.received_at else None,
        "line_count": len(transfer.lines),
        "total_quantity": sum(line.quantity for line in transfer.lines),
        "lines": [
            {
                "id": line.id,
                "ingredient_id": line.ingredient_id,
                "ingredient_name": line.ingredient.name,
                "unit_symbol": line.ingredient.unit.symbol,
                "quantity": line.quantity,
                "received_quantity": line.received_quantity,
                "unit_cost": line.unit_cost,
                "note": line.note,
            }
            for line in transfer.lines
        ],
    }


def next_purchase_order_no(db: Session) -> str:
    count = db.scalar(select(func.count(models.PurchaseOrder.id))) or 0
    return f"PO-{count + 1:05d}"


def purchase_order_status_label(status: str) -> str:
    return {
        "draft": "Nháp",
        "sent": "Đã gửi NCC",
        "viewed": "NCC đã xem",
        "confirmed": "NCC xác nhận",
        "partially_confirmed": "Xác nhận một phần",
        "rejected": "NCC từ chối",
        "received": "Đã nhập kho",
        "cancelled": "Đã hủy",
    }.get(status, status)


def serialize_purchase_order(order: models.PurchaseOrder) -> dict:
    total_ordered = sum(
        line.ordered_qty * line.proposed_unit_price for line in order.lines
    )
    total_confirmed = sum(
        (line.confirmed_qty if line.confirmed_qty is not None else line.ordered_qty)
        * (
            line.confirmed_unit_price
            if line.confirmed_unit_price is not None
            else line.proposed_unit_price
        )
        for line in order.lines
        if line.status != "out_of_stock"
    )
    supplier = order.supplier
    return {
        "id": order.id,
        "order_no": order.order_no,
        "status": order.status,
        "status_label": purchase_order_status_label(order.status),
        "source_channel": order.source_channel,
        "branch_id": order.branch_id,
        "warehouse_id": order.warehouse_id,
        "warehouse_name": order.warehouse.name if order.warehouse else None,
        "supplier_id": order.supplier_id,
        "supplier_name": order.supplier_name
        or (supplier.name if supplier else "Nguồn nhập chưa đặt tên"),
        "contact_name": order.contact_name
        or (supplier.contact_name if supplier else None),
        "contact_phone": order.contact_phone or (supplier.phone if supplier else None),
        "needed_at": order.needed_at.isoformat() if order.needed_at else None,
        "delivery_note": order.delivery_note,
        "note": order.note,
        "created_by": order.created_by,
        "sent_at": order.sent_at.isoformat() if order.sent_at else None,
        "supplier_viewed_at": order.supplier_viewed_at.isoformat()
        if order.supplier_viewed_at
        else None,
        "supplier_confirmed_at": order.supplier_confirmed_at.isoformat()
        if order.supplier_confirmed_at
        else None,
        "received_at": order.received_at.isoformat() if order.received_at else None,
        "received_document_id": order.received_document_id,
        "public_token": order.public_token,
        "invoice_no": order.invoice_no,
        "created_at": order.created_at.isoformat(),
        "updated_at": order.updated_at.isoformat(),
        "line_count": len(order.lines),
        "total_ordered": total_ordered,
        "total_confirmed": total_confirmed,
        "lines": [
            {
                "id": line.id,
                "ingredient_id": line.ingredient_id,
                "ingredient_name": line.ingredient_name
                or (line.ingredient.name if line.ingredient else "Dòng hàng thủ công"),
                "category_name": line.category_name
                or (line.ingredient.category if line.ingredient else "Khác"),
                "unit_id": line.unit_id,
                "unit_symbol": line.unit_name or (line.unit.symbol if line.unit else ""),
                "ordered_qty": line.ordered_qty,
                "confirmed_qty": line.confirmed_qty,
                "received_qty": line.received_qty,
                "proposed_unit_price": line.proposed_unit_price,
                "confirmed_unit_price": line.confirmed_unit_price,
                "status": line.status,
                "note": line.note,
                "supplier_note": line.supplier_note,
            }
            for line in order.lines
        ],
    }


def next_stock_count_session_no(db: Session) -> str:
    count = db.scalar(select(func.count(models.StockCountSession.id))) or 0
    return f"SC-{count + 1:05d}"


def stock_count_line_status(line: models.StockCountLine) -> str:
    if line.counted_qty is None:
        return "pending"
    if abs(line.counted_qty - line.expected_qty) > 0.001:
        return "variance"
    return "done"


def stock_count_status_label(status: str) -> str:
    return {
        "draft": "Đang kiểm",
        "posted": "Hoàn tất",
        "cancelled": "Đã hủy",
    }.get(status, status)


def serialize_stock_count_session(session: models.StockCountSession) -> dict:
    lines = list(session.lines)
    counted_lines = [line for line in lines if line.counted_qty is not None]
    variance_value = sum(
        ((line.counted_qty or 0) - line.expected_qty) * line.unit_cost
        for line in counted_lines
    )
    return {
        "id": session.id,
        "session_no": session.session_no,
        "status": session.status,
        "status_label": stock_count_status_label(session.status),
        "warehouse_id": session.warehouse_id,
        "warehouse_name": session.warehouse.name if session.warehouse else None,
        "area": session.area,
        "method": session.method,
        "assignee": session.assignee,
        "note": session.note,
        "created_by": session.created_by,
        "posted_by": session.posted_by,
        "created_at": session.created_at.isoformat(),
        "posted_at": session.posted_at.isoformat() if session.posted_at else None,
        "adjustment_document_id": session.adjustment_document_id,
        "total_items": len(lines),
        "counted_items": len(counted_lines),
        "variance_value": variance_value,
        "lines": [
            {
                "id": line.id,
                "ingredient_id": line.ingredient_id,
                "ingredient_name": line.ingredient.name,
                "sku": line.ingredient.sku,
                "category": line.ingredient.category,
                "unit_symbol": line.ingredient.unit.symbol,
                "location_id": line.location_id,
                "location_name": line.location.name if line.location else None,
                "expected_qty": line.expected_qty,
                "counted_qty": line.counted_qty,
                "variance_qty": None
                if line.counted_qty is None
                else line.counted_qty - line.expected_qty,
                "unit_cost": line.unit_cost,
                "variance_value": 0
                if line.counted_qty is None
                else (line.counted_qty - line.expected_qty) * line.unit_cost,
                "note": line.note,
                "status": stock_count_line_status(line),
            }
            for line in lines
        ],
    }


def create_stock_document(
    db: Session,
    *,
    payload,
) -> models.StockDocument:
    branch = db.get(models.Branch, payload.branch_id) if payload.branch_id else None
    branch = branch or get_default_branch(db)
    warehouse = (
        db.get(models.Warehouse, payload.warehouse_id)
        if payload.warehouse_id
        else get_default_warehouse(db, branch)
    )
    if warehouse is None:
        raise ValueError("Warehouse not found")
    if warehouse.branch_id != branch.id:
        raise ValueError("Warehouse does not belong to the active branch")
    if not payload.lines:
        raise ValueError("Stock document must have at least one line")
    if payload.idempotency_key:
        existing = db.scalar(
            select(models.StockDocument).where(
                models.StockDocument.idempotency_key == payload.idempotency_key,
                models.StockDocument.branch_id == branch.id,
            )
        )
        if existing is not None:
            return existing

    supplier = db.get(models.Supplier, payload.supplier_id) if payload.supplier_id else None
    if supplier is None and payload.document_type == "receipt" and (payload.partner_name or "").strip():
        supplier = db.scalar(
            select(models.Supplier).where(
                func.lower(models.Supplier.name) == payload.partner_name.strip().lower()
            )
        )
        if supplier is None:
            supplier = models.Supplier(name=payload.partner_name.strip(), status="active")
            db.add(supplier)
            db.flush()

    document = models.StockDocument(
        branch_id=branch.id,
        warehouse_id=warehouse.id,
        document_no=next_stock_document_no(db, payload.document_type),
        document_type=payload.document_type,
        status="draft",
        occurred_at=payload.occurred_at or datetime.utcnow(),
        reference_type=payload.reference_type,
        reference_id=payload.reference_id,
        reason_code=payload.reason_code,
        issue_scope=payload.issue_scope,
        partner_name=payload.partner_name,
        supplier_id=supplier.id if supplier else None,
        recipient_name=payload.recipient_name,
        recipient_phone=payload.recipient_phone,
        destination_address=payload.destination_address,
        delivery_at=payload.delivery_at,
        reason=payload.reason,
        note=payload.note,
        created_by=payload.created_by,
        reversal_of_id=payload.reversal_of_id,
        idempotency_key=payload.idempotency_key,
    )
    db.add(document)
    db.flush()

    resolved_ingredient_ids: set[str] = set()
    for line_payload in payload.lines:
        ingredient = (
            db.get(models.Ingredient, line_payload.ingredient_id)
            if line_payload.ingredient_id
            else None
        )
        if (
            ingredient is not None
            and ingredient.branch_id != branch.id
            and payload.document_type not in {"transfer_in", "transfer_out"}
        ):
            raise ValueError("Ingredient not found")
        if ingredient is None and line_payload.ingredient_id:
            raise ValueError("Ingredient not found")
        if ingredient is None:
            if payload.document_type != "receipt":
                raise ValueError(
                    "Only receipt documents can create a new ingredient"
                )
            ingredient_name = " ".join((line_payload.ingredient_name or "").split())
            if not ingredient_name:
                raise ValueError("Ingredient name is required")
            normalized_name = ingredient_name.casefold()
            ingredient = next(
                (
                    item
                    for item in db.scalars(
                        select(models.Ingredient).where(
                            models.Ingredient.branch_id == branch.id
                        )
                    ).all()
                    if " ".join(item.name.split()).casefold() == normalized_name
                ),
                None,
            )
            if ingredient is None:
                base_unit_id = line_payload.base_unit_id or line_payload.source_unit_id
                source_unit = (
                    db.get(models.Unit, base_unit_id)
                    if base_unit_id
                    else None
                )
                if source_unit and source_unit.dimension == "pack":
                    fallback_unit = None
                    if line_payload.package_inner_unit_id:
                        inner = db.get(models.Unit, line_payload.package_inner_unit_id)
                        if inner and inner.dimension != "pack":
                            fallback_unit = inner
                    if not fallback_unit:
                        label = (line_payload.package_label or "").lower()
                        fallback_symbol = "ml" if any(s in label for s in ("ml", "l", "chai", "lon")) else "g"
                        fallback_unit = db.scalar(
                            select(models.Unit).where(models.Unit.symbol == fallback_symbol)
                        )
                    if fallback_unit:
                        source_unit = fallback_unit
                if source_unit is None:
                    raise ValueError(
                        f"Unit is required for new ingredient: {ingredient_name}"
                    )
                category_name = " ".join(
                    (line_payload.category_name or "").split()
                )
                category_label = "Chưa phân loại"
                if category_name:
                    category = db.scalar(
                        select(models.IngredientCategory).where(
                            models.IngredientCategory.branch_id == branch.id,
                            func.lower(models.IngredientCategory.name)
                            == category_name.lower(),
                            models.IngredientCategory.active.is_(True),
                        )
                    )
                    if category is None:
                        raise ValueError(
                            f"Ingredient category is not available: {category_name}"
                        )
                    category_label = category.name
                for _ in range(20):
                    sku = f"#{secrets.randbelow(1_000_000):06d}"
                    if db.scalar(
                        select(models.Ingredient.id).where(
                            models.Ingredient.sku == sku
                        )
                    ) is None:
                        break
                else:
                    raise ValueError("Could not generate a unique ingredient code")
                ingredient = models.Ingredient(
                    branch_id=branch.id,
                    unit_id=source_unit.id,
                    recipe_unit_id=source_unit.id,
                    sku=sku,
                    name=ingredient_name,
                    category=category_label,
                    current_stock=0,
                    minimum_stock=0,
                    latest_unit_cost=0,
                    active=True,
                )
                db.add(ingredient)
                db.flush()
        if not ingredient.active:
            raise ValueError(f"Ingredient is inactive: {ingredient.name}")
        if ingredient.id in resolved_ingredient_ids:
            raise ValueError(
                f"Ingredient appears more than once: {ingredient.name}"
            )
        resolved_ingredient_ids.add(ingredient.id)
        if line_payload.quantity == 0:
            raise ValueError("Stock document line quantity must not be zero")

        source_unit_id = (
            line_payload.source_unit_id
            or line_payload.base_unit_id
            or ingredient.unit_id
        )
        supplier_product = (
            db.get(models.SupplierIngredient, line_payload.supplier_ingredient_id)
            if line_payload.supplier_ingredient_id else None
        )
        if supplier_product is not None:
            if supplier_product.ingredient_id != ingredient.id:
                raise ValueError("Supplier package does not match ingredient")
            if supplier and supplier_product.supplier_id != supplier.id:
                raise ValueError("Supplier package does not match receipt source")
            if supplier_product.purchase_unit_id != source_unit_id:
                raise ValueError("Supplier package does not match purchase unit")

        package_fields_present = any(
            value is not None
            for value in (
                line_payload.package_inner_unit_id,
                line_payload.package_units_per_purchase,
                line_payload.package_base_quantity_per_inner,
                line_payload.package_label,
            )
        )
        declared_package_factor: float | None = None
        declared_inner_unit: models.Unit | None = None
        if package_fields_present:
            if payload.document_type != "receipt":
                raise ValueError("Package declaration is only valid for receipt documents")
            if supplier is None:
                raise ValueError("Supplier/source is required for a package declaration")
            if (
                line_payload.package_inner_unit_id is None
                or line_payload.package_units_per_purchase is None
                or line_payload.package_base_quantity_per_inner is None
            ):
                raise ValueError(
                    f"Complete package declaration is required for {ingredient.name}"
                )
            purchase_unit = db.get(models.Unit, source_unit_id)
            inner_unit = db.get(
                models.Unit, line_payload.package_inner_unit_id
            )
            base_unit = db.get(models.Unit, ingredient.unit_id)

            # Auto-normalize ingredient base unit if base_unit_id is provided
            # or if current unit is packaging (e.g. thùng, can, bao)
            if line_payload.base_unit_id:
                target_base = db.get(models.Unit, line_payload.base_unit_id)
                if target_base is not None and target_base.dimension != "pack":
                    if ingredient.unit_id != target_base.id:
                        ingredient.unit_id = target_base.id
                        db.flush()
                    base_unit = target_base
            elif base_unit is not None and base_unit.dimension == "pack":
                if inner_unit is not None and inner_unit.dimension != "pack":
                    ingredient.unit_id = inner_unit.id
                    db.flush()
                    base_unit = inner_unit

            if purchase_unit is None or purchase_unit.dimension != "pack":
                raise ValueError(
                    f"Purchase unit must be packaging for {ingredient.name}"
                )
            if inner_unit is None or base_unit is None:
                raise ValueError(f"Package units are invalid for {ingredient.name}")
            if (
                inner_unit.dimension != "pack"
                and inner_unit.dimension != base_unit.dimension
            ):
                raise ValueError(
                    f"Inner unit does not match ingredient base dimension: {ingredient.name}"
                )
            declared_package_factor = (
                line_payload.package_units_per_purchase
                * line_payload.package_base_quantity_per_inner
            )
            if inner_unit.dimension != "pack":
                if base_unit.ratio_to_dimension_base <= 0:
                    raise ValueError(f"Ingredient base unit is invalid: {ingredient.name}")
                declared_package_factor *= (
                    inner_unit.ratio_to_dimension_base
                    / base_unit.ratio_to_dimension_base
                )
            declared_inner_unit = inner_unit
            if supplier_product is None:
                supplier_product = db.scalar(
                    select(models.SupplierIngredient).where(
                        models.SupplierIngredient.supplier_id == supplier.id,
                        models.SupplierIngredient.ingredient_id == ingredient.id,
                        models.SupplierIngredient.purchase_unit_id == purchase_unit.id,
                    )
                )
        elif supplier_product is None and supplier is not None and payload.document_type == "receipt":
            supplier_product = db.scalar(
                select(models.SupplierIngredient).where(
                    models.SupplierIngredient.supplier_id == supplier.id,
                    models.SupplierIngredient.ingredient_id == ingredient.id,
                    models.SupplierIngredient.purchase_unit_id == source_unit_id,
                )
            )
            if supplier_product is not None:
                line_payload_source_unit = supplier_product.purchase_unit_id
                source_unit_id = line_payload_source_unit or source_unit_id

        quantity = line_payload.quantity
        conversion_factor = 1.0
        source_quantity = line_payload.source_quantity
        source_unit = db.get(models.Unit, source_unit_id)
        if source_unit is None:
            raise ValueError(f"Purchase unit is invalid for {ingredient.name}")
        if declared_package_factor is not None:
            conversion_factor = declared_package_factor
            if source_quantity is None or source_quantity <= 0:
                raise ValueError(f"Source quantity is required for {ingredient.name}")
            quantity = source_quantity * conversion_factor
        elif supplier_product is not None:
            source_unit_id = supplier_product.purchase_unit_id or ingredient.unit_id
            conversion_factor = supplier_product.pack_to_base_factor
            if source_quantity is None or source_quantity <= 0:
                raise ValueError(f"Source quantity is required for {ingredient.name}")
            quantity = source_quantity * conversion_factor
        elif source_unit_id == ingredient.unit_id:
            conversion_factor = 1.0
            if source_quantity is not None:
                quantity = source_quantity if line_payload.quantity > 0 else -source_quantity
        else:
            conversion = db.scalar(
                select(models.IngredientUnitConversion).where(
                    models.IngredientUnitConversion.ingredient_id == ingredient.id,
                    models.IngredientUnitConversion.from_unit_id == source_unit_id,
                    models.IngredientUnitConversion.to_unit_id == ingredient.unit_id,
                    models.IngredientUnitConversion.effective_to.is_(None),
                )
            )
            if conversion is not None:
                conversion_factor = conversion.factor
            else:
                base_unit = db.get(models.Unit, ingredient.unit_id)
                if (
                    source_unit is not None
                    and base_unit is not None
                    and source_unit.dimension == base_unit.dimension
                    and base_unit.ratio_to_dimension_base > 0
                ):
                    conversion_factor = (
                        source_unit.ratio_to_dimension_base
                        / base_unit.ratio_to_dimension_base
                    )
                elif payload.document_type == "receipt" and source_unit.dimension == "pack":
                    raise ValueError(
                        f"Package declaration is required for {ingredient.name}"
                    )
                else:
                    raise ValueError(
                        f"Missing unit conversion for {ingredient.name}"
                    )
            if source_quantity is None or source_quantity <= 0:
                raise ValueError(
                    f"Source quantity is required for {ingredient.name}"
                )
            quantity = source_quantity * conversion_factor

        raw_unit_cost = (
            line_payload.unit_cost
            if line_payload.unit_cost is not None
            else ingredient.latest_unit_cost
        )
        if raw_unit_cost < 0:
            raise ValueError("Unit cost must be non-negative")
        unit_cost = raw_unit_cost
        if payload.document_type == "receipt" and conversion_factor > 0:
            unit_cost = raw_unit_cost / conversion_factor
        document.lines.append(
            models.StockDocumentLine(
                ingredient=ingredient,
                ingredient_id=ingredient.id,
                quantity=quantity,
                source_unit_id=source_unit_id,
                supplier_ingredient_id=supplier_product.id if supplier_product else None,
                source_quantity=source_quantity if source_quantity is not None else quantity,
                conversion_factor=conversion_factor,
                package_inner_unit_id=(
                    declared_inner_unit.id if declared_inner_unit else None
                ),
                package_units_per_purchase=(
                    line_payload.package_units_per_purchase
                    if package_fields_present else None
                ),
                package_base_quantity_per_inner=(
                    line_payload.package_base_quantity_per_inner
                    if package_fields_present else None
                ),
                package_label=(
                    line_payload.package_label if package_fields_present else None
                ),
                unit_cost=unit_cost,
                total_cost=abs(quantity) * unit_cost,
                note=line_payload.note,
            )
        )

    db.add(
        models.AuditLog(
            branch_id=branch.id,
            actor=payload.created_by,
            action="created",
            entity_type="stock_document",
            entity_id=document.id,
            before=None,
            after={"document_no": document.document_no, "status": document.status},
        )
    )
    db.flush()

    if payload.post_now:
        post_stock_document(
            db,
            document,
            posted_by=payload.posted_by or payload.created_by,
        )

    return document


def post_stock_document(
    db: Session,
    document: models.StockDocument,
    *,
    posted_by: str | None = None,
) -> models.StockDocument:
    if document.status == "posted":
        return document
    if document.status != "draft":
        raise ValueError("Only draft stock documents can be posted")

    increase_types = {
        "opening_balance",
        "receipt",
        "transfer_in",
        "kitchen_return",
        "stocktake_gain",
        "prep_produce",
    }
    decrease_types = {
        "issue",
        "waste",
        "purchase_return",
        "transfer_out",
        "kitchen_issue",
        "stocktake_loss",
        "prep_consume",
        "sale_consumption",
    }

    for line in document.lines:
        ingredient = line.ingredient
        if document.document_type == "receipt":
            supplier_product = (
                db.get(models.SupplierIngredient, line.supplier_ingredient_id)
                if line.supplier_ingredient_id
                else None
            )
            has_package_declaration = all(
                value is not None
                for value in (
                    line.package_inner_unit_id,
                    line.package_units_per_purchase,
                    line.package_base_quantity_per_inner,
                )
            )
            if has_package_declaration:
                if document.supplier_id is None or line.source_unit_id is None:
                    raise ValueError(
                        f"Supplier and purchase unit are required for {ingredient.name}"
                    )
                if supplier_product is None:
                    supplier_product = db.scalar(
                        select(models.SupplierIngredient).where(
                            models.SupplierIngredient.supplier_id
                            == document.supplier_id,
                            models.SupplierIngredient.ingredient_id
                            == ingredient.id,
                            models.SupplierIngredient.purchase_unit_id
                            == line.source_unit_id,
                        )
                    )
                if supplier_product is None:
                    supplier_product = models.SupplierIngredient(
                        supplier_id=document.supplier_id,
                        ingredient_id=ingredient.id,
                        purchase_unit_id=line.source_unit_id,
                    )
                supplier_product.inner_unit_id = line.package_inner_unit_id
                supplier_product.units_per_purchase = (
                    line.package_units_per_purchase
                )
                supplier_product.base_quantity_per_inner = (
                    line.package_base_quantity_per_inner
                )
                supplier_product.pack_to_base_factor = line.conversion_factor
                supplier_product.package_label = line.package_label
                db.add(supplier_product)
                db.flush()
                line.supplier_ingredient_id = supplier_product.id
            elif supplier_product is None and document.supplier_id and line.source_unit_id:
                supplier_product = db.scalar(
                    select(models.SupplierIngredient).where(
                        models.SupplierIngredient.supplier_id == document.supplier_id,
                        models.SupplierIngredient.ingredient_id == ingredient.id,
                        models.SupplierIngredient.purchase_unit_id == line.source_unit_id,
                    )
                )
                if supplier_product is None:
                    supplier_product = models.SupplierIngredient(
                        supplier_id=document.supplier_id,
                        ingredient_id=ingredient.id,
                        purchase_unit_id=line.source_unit_id,
                        inner_unit_id=line.source_unit_id,
                        units_per_purchase=1,
                        base_quantity_per_inner=line.conversion_factor,
                        pack_to_base_factor=line.conversion_factor,
                        package_label=(
                            f"1 {line.source_unit.symbol} = "
                            f"{line.conversion_factor:g} {ingredient.unit.symbol}"
                        ),
                    )
                    db.add(supplier_product)
                    db.flush()
                line.supplier_ingredient_id = supplier_product.id

        balance = get_or_create_stock_balance(
            db,
            branch_id=document.branch_id,
            warehouse_id=document.warehouse_id,
            ingredient=ingredient,
        )
        previous_quantity = balance.quantity
        previous_cost = balance.average_unit_cost
        unit_cost = line.unit_cost or ingredient.latest_unit_cost
        quantity = abs(line.quantity)
        is_stock_count_adjustment = (
            document.document_type == "adjustment"
            and document.reason_code == "stock_count"
        )
        effective_document_type = document.document_type
        if is_stock_count_adjustment:
            effective_document_type = (
                "stocktake_gain" if line.quantity > 0 else "stocktake_loss"
            )

        if effective_document_type in increase_types:
            new_quantity = previous_quantity + quantity
            if new_quantity > 0:
                balance.average_unit_cost = (
                    previous_quantity * previous_cost + quantity * unit_cost
                ) / new_quantity
            balance.quantity = new_quantity
            ingredient.latest_unit_cost = unit_cost
            movement_type = effective_document_type
            movement_quantity = quantity
        elif effective_document_type in decrease_types:
            if quantity > previous_quantity:
                raise ValueError(
                    f"Insufficient stock for {ingredient.name}: "
                    f"{previous_quantity} available"
                )
            balance.quantity = previous_quantity - quantity
            movement_type = effective_document_type
            movement_quantity = quantity
            unit_cost = previous_cost or unit_cost
        else:
            balance.quantity = previous_quantity + line.quantity
            if line.quantity > 0:
                balance.average_unit_cost = unit_cost
            movement_type = "adjustment"
            movement_quantity = line.quantity

        line.unit_cost = unit_cost
        line.total_cost = abs(movement_quantity) * unit_cost
        ingredient.current_stock = balance.quantity
        setting = get_or_create_warehouse_setting(
            db,
            branch_id=document.branch_id,
            warehouse_id=document.warehouse_id,
            ingredient=ingredient,
        )
        if setting.min_qty is not None:
            ingredient.minimum_stock = setting.min_qty
        db.add_all([balance, ingredient, line])

        if (
            document.document_type == "receipt"
            and line.supplier_ingredient_id
            and line.conversion_factor > 0
        ):
            supplier_product = db.get(
                models.SupplierIngredient, line.supplier_ingredient_id
            )
            if supplier_product is not None:
                purchase_price = unit_cost * line.conversion_factor
                previous_purchase_price = supplier_product.last_purchase_price
                if (
                    previous_purchase_price is None
                    or abs(previous_purchase_price - purchase_price) > 0.000001
                ):
                    effective_at = document.occurred_at or datetime.utcnow()
                    current_price = db.scalar(
                        select(models.SupplierPriceHistory).where(
                            models.SupplierPriceHistory.supplier_ingredient_id
                            == supplier_product.id,
                            models.SupplierPriceHistory.effective_to.is_(None),
                        )
                    )
                    if current_price is not None:
                        current_price.effective_to = effective_at
                        db.add(current_price)
                    db.add(
                        models.SupplierPriceHistory(
                            supplier_ingredient_id=supplier_product.id,
                            price=purchase_price,
                            effective_from=effective_at,
                        )
                    )
                supplier_product.last_purchase_price = purchase_price
                db.add(supplier_product)
        db.add(
            models.InventoryMovement(
                branch_id=document.branch_id,
                warehouse_id=document.warehouse_id,
                document_id=document.id,
                ingredient_id=ingredient.id,
                movement_type=movement_type,
                quantity=movement_quantity,
                quantity_base=movement_quantity,
                source_unit_id=line.source_unit_id,
                source_quantity=line.source_quantity,
                conversion_factor=line.conversion_factor,
                unit_cost=unit_cost,
                total_cost=line.total_cost,
                reason=document.reason,
                reference_code=document.document_no,
                note=line.note or document.note,
            )
        )

    document.status = "posted"
    document.posted_by = posted_by
    document.posted_at = datetime.utcnow()
    db.add(document)
    db.add(
        models.AuditLog(
            branch_id=document.branch_id,
            actor=posted_by,
            action="posted",
            entity_type="stock_document",
            entity_id=document.id,
            before={"status": "draft"},
            after={"status": "posted", "document_no": document.document_no},
        )
    )
    db.flush()
    return document


def apply_inventory_movement(
    db: Session,
    ingredient: models.Ingredient,
    movement_type: str,
    quantity: float,
    unit_cost: float | None,
) -> tuple[float, float]:
    effective_unit_cost = unit_cost if unit_cost is not None else ingredient.latest_unit_cost
    total_cost = quantity * effective_unit_cost

    if movement_type == "purchase":
        ingredient.current_stock += quantity
        ingredient.latest_unit_cost = effective_unit_cost
    elif movement_type in {"usage", "waste"}:
        ingredient.current_stock -= quantity
    elif movement_type == "adjustment":
        ingredient.current_stock += quantity

    db.add(ingredient)
    return effective_unit_cost, total_cost


def recipe_batch_cost(recipe: models.Recipe) -> float:
    return sum(
        recipe_line_stock_quantity(line) * line.ingredient.latest_unit_cost
        for line in recipe.ingredients
    )


def recipe_line_stock_quantity(line: models.RecipeIngredient) -> float:
    """Return the inventory quantity required to yield the recipe amount."""
    waste_percent = min(max(line.waste_percent or 0, 0), 99.99)
    return line.quantity / (1 - waste_percent / 100)


def recipe_cost(recipe: models.Recipe) -> float:
    """Return the cost of one sellable portion, never the full prep batch."""
    return recipe_batch_cost(recipe) / max(recipe.yield_quantity, 0.000001)


def serialize_recipe(recipe: models.Recipe) -> dict:
    cost = recipe_cost(recipe)
    batch_cost = recipe_batch_cost(recipe)
    selling_price = recipe.menu_item.selling_price
    food_cost_percent = (cost / selling_price * 100) if selling_price else 0
    gross_margin = selling_price - cost
    return {
        "id": recipe.id,
        "menu_item_id": recipe.menu_item_id,
        "dish": recipe.menu_item.name,
        "category": recipe.menu_item.category,
        "selling_price": selling_price,
        "recipe_cost": cost,
        "food_cost_percent": food_cost_percent,
        "target_food_cost_percent": recipe.target_food_cost_percent,
        "recipe_status": recipe.status,
        "version": recipe.version,
        "yield_quantity": recipe.yield_quantity,
        "yield_unit": recipe.yield_unit,
        "effective_from": recipe.effective_from.isoformat() if recipe.effective_from else None,
        "approved_at": recipe.approved_at.isoformat() if recipe.approved_at else None,
        "approved_by": recipe.approved_by,
        "supersedes_recipe_id": recipe.supersedes_recipe_id,
        "batch_cost": batch_cost,
        "gross_margin": gross_margin,
        "status": "over_target"
        if food_cost_percent > recipe.target_food_cost_percent
        else "healthy",
        "ingredients": [
            {
                "ingredient_id": line.ingredient_id,
                "ingredient_name": line.ingredient.name,
                "quantity": line.quantity,
                "recipe_quantity": line.recipe_quantity or line.quantity,
                "recipe_unit_id": line.recipe_unit_id or line.ingredient.recipe_unit_id or line.ingredient.unit_id,
                "recipe_unit_symbol": (
                    line.recipe_unit.symbol
                    if line.recipe_unit
                    else (line.ingredient.recipe_unit or line.ingredient.unit).symbol
                ),
                "waste_percent": line.waste_percent,
                "net_quantity": line.quantity,
                "stock_quantity": recipe_line_stock_quantity(line),
                "unit_symbol": line.ingredient.unit.symbol,
                "unit_cost": line.ingredient.latest_unit_cost,
                "batch_line_cost": recipe_line_stock_quantity(line)
                * line.ingredient.latest_unit_cost,
                "line_cost": (recipe_line_stock_quantity(line) * line.ingredient.latest_unit_cost)
                / max(recipe.yield_quantity, 0.000001),
            }
            for line in recipe.ingredients
        ],
    }


def recipes_query(
    branch_id: str | None = None, *, current_only: bool = False
) -> Select[tuple[models.Recipe]]:
    query = select(models.Recipe).where(models.Recipe.active.is_(True))
    if current_only:
        query = query.where(models.Recipe.status == "active")
    if branch_id:
        query = query.where(models.Recipe.branch_id == branch_id)
    return (
        query
        .options(
            selectinload(models.Recipe.menu_item),
            selectinload(models.Recipe.ingredients)
            .selectinload(models.RecipeIngredient.ingredient)
            .selectinload(models.Ingredient.unit),
            selectinload(models.Recipe.ingredients)
            .selectinload(models.RecipeIngredient.ingredient)
            .selectinload(models.Ingredient.recipe_unit),
            selectinload(models.Recipe.ingredients).selectinload(
                models.RecipeIngredient.recipe_unit
            ),
        )
        .order_by(models.Recipe.id)
    )


def record_pos_sale_consumption(
    db: Session,
    *,
    order: models.PosOrder,
    branch_id: str,
    actor: str | None,
) -> dict:
    """Post immutable theoretical usage for a completed POS order.

    Quantities are expanded from the active recipe version at payment time and
    persisted in the stock ledger.  The document's reference and idempotency
    key make a retry safe; a later recipe edit cannot change past consumption.
    """
    existing = db.scalar(
        select(models.StockDocument).where(
            models.StockDocument.branch_id == branch_id,
            models.StockDocument.document_type == "sale_consumption",
            models.StockDocument.reference_id == order.id,
        )
    )
    if existing is not None:
        return {"document_id": existing.id, "missing_menu_item_ids": []}

    recipes = db.scalars(recipes_query(branch_id, current_only=True)).all()
    recipes_by_menu_item = {recipe.menu_item_id: recipe for recipe in recipes}
    quantities: dict[str, float] = defaultdict(float)
    missing_menu_item_ids: list[str] = []
    missing_menu_item_names: list[str] = []
    notes: dict[str, list[str]] = defaultdict(list)

    for item in order.items:
        if not item.menu_item_id or item.menu_item_id not in recipes_by_menu_item:
            missing_menu_item_ids.append(item.menu_item_id or item.item_name)
            if item.item_name and item.item_name not in missing_menu_item_names:
                missing_menu_item_names.append(item.item_name)
            continue
        recipe = recipes_by_menu_item[item.menu_item_id]
        for line in recipe.ingredients:
            quantity = line.quantity * item.quantity / max(recipe.yield_quantity, 0.000001)
            quantities[line.ingredient_id] += quantity
            notes[line.ingredient_id].append(
                f"{item.item_name} x{item.quantity} (CT v{recipe.version})"
            )

    if missing_menu_item_ids:
        item_preview = ", ".join(missing_menu_item_names[:3])
        if len(missing_menu_item_names) > 3:
            item_preview = f"{item_preview} (+{len(missing_menu_item_names) - 3} món)"
        db.add(
            models.FoodCostAlert(
                branch_id=branch_id,
                severity="warning",
                title=f"Đơn {order.order_code} có món chưa gắn công thức",
                description=(
                    f"Chưa ghi tiêu hao lý thuyết cho: {item_preview}. "
                    "Hãy tạo công thức để tính Food Cost."
                    if item_preview
                    else "Có món trong đơn chưa có công thức định lượng."
                ),
                cost_impact=0,
                action="Tạo công thức",
                status="open",
            )
        )

    if quantities:
        document = create_stock_document(
            db,
            payload=schemas.StockDocumentCreate(
                document_type="sale_consumption",
                branch_id=branch_id,
                reference_type="pos_order",
                reference_id=order.id,
                reason="Tiêu hao lý thuyết từ đơn POS",
                note=f"Đơn {order.order_code}; công thức được chốt tại thời điểm thanh toán.",
                created_by=actor,
                posted_by=actor,
                idempotency_key=f"pos-sale:{order.id}",
                post_now=True,
                lines=[
                    schemas.StockDocumentLineCreate(
                        ingredient_id=ingredient_id,
                        quantity=quantity,
                        note="; ".join(notes[ingredient_id]),
                    )
                    for ingredient_id, quantity in quantities.items()
                ],
            ),
        )
        return {
            "document_id": document.id,
            "missing_menu_item_ids": missing_menu_item_ids,
        }
    return {"document_id": None, "missing_menu_item_ids": missing_menu_item_ids}


def category_food_cost(db: Session, branch_id: str | None = None) -> list[dict]:
    buckets: dict[str, list[float]] = defaultdict(list)
    for recipe in db.scalars(recipes_query(branch_id, current_only=True)).all():
        item = serialize_recipe(recipe)
        buckets[item["category"]].append(item["food_cost_percent"])

    return [
        {
            "category": category,
            "food_cost_percent": round(sum(values) / len(values), 1),
        }
        for category, values in buckets.items()
    ]


def _parse_local_date_bounds(
    date_from: str | None = None,
    date_to: str | None = None,
) -> tuple[datetime, datetime | None]:
    tz = ZoneInfo("Asia/Ho_Chi_Minh")
    period_start = datetime.utcnow() - timedelta(days=30)
    period_end: datetime | None = None

    if date_from:
        try:
            parsed_from = date.fromisoformat(date_from)
            period_start = (
                datetime.combine(parsed_from, time.min, tzinfo=tz)
                .astimezone(timezone.utc)
                .replace(tzinfo=None)
            )
        except ValueError:
            pass

    if date_to:
        try:
            parsed_to = date.fromisoformat(date_to)
            period_end = (
                datetime.combine(parsed_to, time.max, tzinfo=tz)
                .astimezone(timezone.utc)
                .replace(tzinfo=None)
            )
        except ValueError:
            pass

    return period_start, period_end


def actual_vs_theoretical(
    db: Session,
    branch_id: str | None = None,
    date_from: str | None = None,
    date_to: str | None = None,
) -> list[dict]:
    period_start, period_end = _parse_local_date_bounds(date_from, date_to)
    conditions = [
        models.Ingredient.active.is_(True),
        models.InventoryMovement.created_at >= period_start,
        models.InventoryMovement.movement_type.in_(
            ("sale_consumption", "waste", "stocktake_loss")
        ),
    ]
    if period_end is not None:
        conditions.append(models.InventoryMovement.created_at <= period_end)

    query = (
        select(
            models.Ingredient,
            func.sum(
                case(
                    (models.InventoryMovement.movement_type == "sale_consumption", models.InventoryMovement.quantity),
                    else_=0,
                )
            ).label("theoretical_usage"),
            func.sum(
                case(
                    (
                        models.InventoryMovement.movement_type.in_(("waste", "stocktake_loss")),
                        models.InventoryMovement.quantity,
                    ),
                    else_=0,
                )
            ).label("variance_usage"),
            func.max(models.InventoryMovement.created_at).label("last_recorded_at"),
        )
        .join(
            models.InventoryMovement,
            models.InventoryMovement.ingredient_id == models.Ingredient.id,
        )
        .where(*conditions)
        .options(selectinload(models.Ingredient.unit))
        .group_by(models.Ingredient.id)
        .order_by(models.Ingredient.name)
    )
    if branch_id:
        query = query.where(models.InventoryMovement.branch_id == branch_id)

    rows = []
    for ingredient, theoretical_value, variance_value, last_recorded_at in db.execute(query).all():
        theoretical = round(float(theoretical_value or 0), 4)
        variance_qty = round(float(variance_value or 0), 4)
        actual = round(theoretical + variance_qty, 4)
        variance_percent = (
            round((variance_qty / theoretical) * 100, 1)
            if theoretical > 0
            else 0
        )
        rows.append(
            {
                "ingredient": ingredient.name,
                "theoretical_usage": theoretical,
                "actual_usage": actual,
                "unit_symbol": ingredient.unit.symbol,
                "variance_qty": variance_qty,
                "variance_percent": variance_percent,
                "variance_cost": round(variance_qty * ingredient.latest_unit_cost),
                "theoretical_cost": round(theoretical * ingredient.latest_unit_cost),
                "last_recorded_at": (
                    last_recorded_at.replace(tzinfo=timezone.utc).isoformat()
                    if last_recorded_at is not None
                    else None
                ),
                "status": (
                    "critical"
                    if variance_percent >= 10
                    else "warning"
                    if variance_percent > 0
                    else "healthy"
                ),
            }
        )
    return rows


def food_cost_kpis(db: Session, branch_id: str | None = None) -> list[dict]:
    recipes = [
        serialize_recipe(recipe)
        for recipe in db.scalars(recipes_query(branch_id, current_only=True)).all()
    ]
    avg_food_cost = (
        sum(recipe["food_cost_percent"] for recipe in recipes) / len(recipes)
        if recipes
        else 0
    )
    stock_query = select(
        func.sum(models.Ingredient.current_stock * models.Ingredient.latest_unit_cost)
    ).where(models.Ingredient.active.is_(True))
    period_start = datetime.utcnow() - timedelta(days=7)
    waste_query = select(func.sum(models.WasteRecord.total_cost)).where(
        models.WasteRecord.created_at >= period_start
    )
    stocktake_loss_query = (
        select(func.sum(models.InventoryMovement.total_cost))
        .outerjoin(
            models.StockDocument,
            models.StockDocument.id == models.InventoryMovement.document_id,
        )
        .where(
            models.InventoryMovement.created_at >= period_start,
            or_(
                models.InventoryMovement.movement_type == "stocktake_loss",
                and_(
                    models.InventoryMovement.movement_type == "adjustment",
                    models.InventoryMovement.quantity < 0,
                    models.StockDocument.reference_type == "stock_count",
                ),
            ),
        )
    )
    low_stock_query = select(func.count(models.Ingredient.id)).where(
            models.Ingredient.active.is_(True),
            models.Ingredient.current_stock <= models.Ingredient.minimum_stock,
        )
    critical_query = select(func.count(models.Ingredient.id)).where(
            models.Ingredient.active.is_(True),
            models.Ingredient.current_stock <= models.Ingredient.minimum_stock * 0.5,
        )
    if branch_id:
        stock_query = stock_query.where(models.Ingredient.branch_id == branch_id)
        waste_query = waste_query.where(models.WasteRecord.branch_id == branch_id)
        stocktake_loss_query = stocktake_loss_query.where(
            models.InventoryMovement.branch_id == branch_id
        )
        low_stock_query = low_stock_query.where(models.Ingredient.branch_id == branch_id)
        critical_query = critical_query.where(models.Ingredient.branch_id == branch_id)
    stock_value = db.scalar(stock_query) or 0
    direct_waste_cost = db.scalar(waste_query) or 0
    stocktake_loss_cost = db.scalar(stocktake_loss_query) or 0
    waste_cost = direct_waste_cost + stocktake_loss_cost
    low_stock_count = db.scalar(low_stock_query) or 0
    critical_count = db.scalar(critical_query) or 0
    branch = db.get(models.Branch, branch_id) if branch_id else get_default_branch(db)
    branch_target = branch.target_food_cost_percent if branch else 30.0

    return [
        {
            "label": "Food cost hiện tại",
            "value": f"{avg_food_cost:.1f}%",
            "helper": f"Mục tiêu {branch_target:g}%",
            "tone": "warning" if avg_food_cost > branch_target else "good",
        },
        {
            "label": "Giá trị tồn kho",
            "value": f"{stock_value / 1_000_000:.1f}M",
            "helper": "Theo tồn hiện tại",
            "tone": "good",
        },
        {
            "label": "Hao hụt tuần",
            "value": f"{waste_cost / 1_000_000:.2f}M",
            "helper": "Từ hao hụt trực tiếp + kiểm kê",
            "tone": "good" if waste_cost < 2_000_000 else "warning",
        },
        {
            "label": "Nguyên liệu sắp hết",
            "value": str(low_stock_count),
            "helper": f"{critical_count} mục nghiêm trọng",
            "tone": "danger" if critical_count else "warning",
        },
    ]


def generated_recommendations(
    db: Session, branch_id: str | None = None
) -> list[dict]:
    rows = actual_vs_theoretical(db, branch_id)
    recommendations = []
    for row in rows[:3]:
        if row["variance_percent"] >= 5:
            recommendations.append(
                {
                    "id": row["ingredient"],
                    "title": f"Kiểm tra định lượng {row['ingredient']}",
                    "body": (
                        f"Actual usage cao hơn lý thuyết {row['variance_percent']}%. "
                        "Cần kiểm tra portioning, sơ chế và thao tác tại trạm bếp."
                    ),
                    "saving": row["variance_cost"],
                }
            )
    return recommendations


def update_branch_target_food_cost(
    db: Session,
    branch: models.Branch,
    new_target: float,
) -> float:
    """Update branch default Food Cost target and cascade to recipes using the previous default."""
    normalized_target = round(float(new_target), 1)
    previous_target = round(float(branch.target_food_cost_percent or 30.0), 1)
    branch.target_food_cost_percent = normalized_target
    db.add(branch)
    if normalized_target != previous_target:
        recipes = db.scalars(
            select(models.Recipe).where(models.Recipe.branch_id == branch.id)
        ).all()
        for recipe in recipes:
            if round(float(recipe.target_food_cost_percent or 30.0), 1) == previous_target:
                recipe.target_food_cost_percent = normalized_target
                db.add(recipe)
    return normalized_target
