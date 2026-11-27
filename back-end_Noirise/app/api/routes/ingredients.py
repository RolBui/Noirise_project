import re
from datetime import datetime
from secrets import randbelow

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from app import models, schemas
from app.core.auth import AuthenticatedUser, require_permission
from app.db.session import get_db
from app.services import (
    create_stock_document,
    get_default_branch,
    get_default_location,
    get_default_warehouse,
    get_or_create_stock_balance,
    get_or_create_warehouse_setting,
    get_ingredient_purchase_cost_trends,
    serialize_ingredient,
)

router = APIRouter()


def require_stock_base_unit(db: Session, unit_id: str) -> models.Unit:
    """Return a valid inventory base unit, never supplier packaging."""
    unit = db.get(models.Unit, unit_id)
    if unit is None:
        raise HTTPException(status_code=404, detail="Đơn vị quản lý kho không tồn tại")
    if unit.dimension == "pack":
        raise HTTPException(
            status_code=422,
            detail=(
                f"{unit.name} ({unit.symbol}) là đơn vị bao bì. "
                "Hãy chọn đơn vị tồn gốc như g, kg, ml, l hoặc cái; "
                "đơn vị bao bì được chọn tại phiếu nhập kho."
            ),
        )
    return unit


def generate_ingredient_sku(db: Session) -> str:
    for _ in range(20):
        sku = f"#{randbelow(1_000_000):06d}"
        if db.scalar(select(models.Ingredient.id).where(models.Ingredient.sku == sku)) is None:
            return sku
    raise HTTPException(status_code=503, detail="Không thể tạo mã nguyên liệu")


def ingredient_query():
    return (
        select(models.Ingredient)
        .where(models.Ingredient.active.is_(True))
        .options(
            selectinload(models.Ingredient.unit),
            selectinload(models.Ingredient.recipe_unit),
            selectinload(models.Ingredient.supplier),
            selectinload(models.Ingredient.warehouse_settings).selectinload(
                models.IngredientWarehouseSetting.default_location
            ),
            selectinload(models.Ingredient.warehouse_settings).selectinload(
                models.IngredientWarehouseSetting.preferred_supplier
            ),
            selectinload(models.Ingredient.stock_balances),
            selectinload(models.Ingredient.supplier_links).selectinload(
                models.SupplierIngredient.supplier
            ),
            selectinload(models.Ingredient.supplier_links).selectinload(
                models.SupplierIngredient.purchase_unit
            ),
            selectinload(models.Ingredient.supplier_links).selectinload(
                models.SupplierIngredient.inner_unit
            ),
            selectinload(models.Ingredient.unit_conversions).selectinload(
                models.IngredientUnitConversion.from_unit
            ),
        )
        .order_by(models.Ingredient.name)
    )


@router.get("")
def list_ingredients(
    warehouse_id: str | None = None,
    stock_status: str | None = None,
    context: AuthenticatedUser = Depends(require_permission("inventory.view")),
    db: Session = Depends(get_db),
) -> list[dict]:
    warehouse = (
        db.get(models.Warehouse, warehouse_id)
        if warehouse_id
        else None
    )
    if warehouse_id and warehouse is None:
        raise HTTPException(status_code=404, detail="Warehouse not found")
    branch = (
        db.get(models.Branch, warehouse.branch_id)
        if warehouse
        else (db.get(models.Branch, context.branch_id) if context.branch_id else get_default_branch(db))
    )
    warehouse = warehouse or get_default_warehouse(db, branch)
    ingredient_list_query = ingredient_query()
    if warehouse_id is None:
        ingredient_list_query = ingredient_list_query.where(
            models.Ingredient.branch_id == branch.id
        )
    else:
        ingredient_list_query = ingredient_list_query.where(
            or_(
                models.Ingredient.stock_balances.any(
                    models.StockBalance.warehouse_id == warehouse.id
                ),
                models.Ingredient.warehouse_settings.any(
                    models.IngredientWarehouseSetting.warehouse_id == warehouse.id
                ),
            )
        )
    ingredients = db.scalars(ingredient_list_query).all()
    purchase_cost_trends = get_ingredient_purchase_cost_trends(
        db,
        branch_id=None if warehouse_id else branch.id,
        ingredient_ids=[ingredient.id for ingredient in ingredients],
    )
    rows = [
        serialize_ingredient(
            ingredient,
            warehouse_id=warehouse.id if warehouse else None,
            purchase_cost_trend=purchase_cost_trends.get(ingredient.id),
        )
        for ingredient in ingredients
    ]
    if stock_status:
        rows = [row for row in rows if row["status"] == stock_status]
    return rows


@router.post("", status_code=201)
def create_ingredient(
    payload: schemas.IngredientCreate,
    context: AuthenticatedUser = Depends(require_permission("inventory.manage")),
    db: Session = Depends(get_db),
) -> dict:
    branch = (
        db.get(models.Branch, context.branch_id)
        if context.branch_id
        else get_default_branch(db)
    )
    warehouse = (
        db.get(models.Warehouse, payload.warehouse_id)
        if payload.warehouse_id
        else get_default_warehouse(db, branch)
    )
    if warehouse is None or warehouse.branch_id != branch.id:
        raise HTTPException(status_code=404, detail="Warehouse not found")
    stock_unit = require_stock_base_unit(db, payload.unit_id)

    category_name = payload.category.strip()
    category = db.scalar(
        select(models.IngredientCategory).where(
            models.IngredientCategory.branch_id == branch.id,
            func.lower(models.IngredientCategory.name) == category_name.lower(),
            models.IngredientCategory.active.is_(True),
        )
    )
    if category is None:
        raise HTTPException(status_code=400, detail="Nhóm nguyên liệu không khả dụng")

    sku = payload.sku.strip().upper() if payload.sku and payload.sku.strip() else generate_ingredient_sku(db)
    if not re.fullmatch(r"#\d{6}", sku):
        raise HTTPException(
            status_code=400,
            detail="Mã nguyên liệu phải gồm dấu # và 6 chữ số",
        )
    if db.scalar(select(models.Ingredient.id).where(models.Ingredient.sku == sku)):
        raise HTTPException(status_code=409, detail="Mã nguyên liệu đã tồn tại")

    default_location = (
        db.get(models.StorageLocation, payload.default_location_id)
        if payload.default_location_id
        else get_default_location(db, warehouse)
    )
    if default_location is None:
        raise HTTPException(status_code=404, detail="Storage location not found")

    min_qty = payload.min_qty if payload.min_qty is not None else payload.minimum_stock
    target_qty = (
        payload.target_qty
        if payload.target_qty is not None
        else max(min_qty * 2, payload.current_stock)
    )
    max_qty = payload.max_qty
    if min_qty < 0 or (target_qty is not None and target_qty < 0):
        raise HTTPException(status_code=400, detail="Stock thresholds must be non-negative")
    if target_qty is not None and target_qty < min_qty:
        raise HTTPException(status_code=400, detail="Target stock must be >= minimum stock")
    if max_qty is not None and target_qty is not None and max_qty < target_qty:
        raise HTTPException(status_code=400, detail="Maximum stock must be >= target stock")
    if payload.pack_to_base_factor is not None and payload.pack_to_base_factor <= 0:
        raise HTTPException(status_code=400, detail="Pack conversion factor must be > 0")

    ingredient = models.Ingredient(
        branch_id=branch.id,
        unit_id=payload.unit_id,
        recipe_unit_id=payload.recipe_unit_id or stock_unit.id,
        supplier_id=payload.supplier_id,
        sku=sku,
        name=payload.name,
        category=category.name,
        allow_fraction=payload.allow_fraction,
        quantity_precision=payload.quantity_precision,
        track_lot=payload.track_lot,
        track_expiry=payload.track_expiry,
        shelf_life_days_default=payload.shelf_life_days_default,
        expiry_alert_days=payload.expiry_alert_days,
        storage_instruction=payload.storage_instruction,
        current_stock=0,
        minimum_stock=min_qty,
        latest_unit_cost=payload.opening_unit_cost
        if payload.opening_unit_cost is not None
        else payload.latest_unit_cost,
    )
    db.add(ingredient)
    db.flush()

    purchase_unit_id = payload.purchase_unit_id or payload.unit_id
    if purchase_unit_id != payload.unit_id:
        purchase_unit = db.get(models.Unit, purchase_unit_id)
        if purchase_unit is None:
            raise HTTPException(status_code=404, detail="Purchase unit not found")
        conversion_factor = payload.pack_to_base_factor
        if conversion_factor is None or conversion_factor <= 0:
            raise HTTPException(
                status_code=400,
                detail="A positive purchase-to-base conversion is required",
            )
        db.add(
            models.IngredientUnitConversion(
                ingredient_id=ingredient.id,
                from_unit_id=purchase_unit_id,
                to_unit_id=payload.unit_id,
                factor=conversion_factor,
            )
        )

    setting = models.IngredientWarehouseSetting(
        branch_id=branch.id,
        ingredient_id=ingredient.id,
        warehouse_id=warehouse.id,
        default_location_id=default_location.id,
        min_qty=min_qty,
        target_qty=target_qty,
        max_qty=max_qty,
        reorder_point=payload.reorder_point if payload.reorder_point is not None else min_qty,
        preferred_supplier_id=payload.supplier_id,
    )
    db.add(setting)

    if payload.supplier_id:
        supplier_link = models.SupplierIngredient(
            supplier_id=payload.supplier_id,
            ingredient_id=ingredient.id,
            supplier_sku=payload.supplier_sku,
            purchase_unit_id=payload.purchase_unit_id or payload.unit_id,
            pack_to_base_factor=payload.pack_to_base_factor or 1,
            lead_time_days=payload.lead_time_days,
            last_purchase_price=payload.last_purchase_price
            if payload.last_purchase_price is not None
            else payload.latest_unit_cost,
            is_preferred=True,
        )
        db.add(supplier_link)
        if supplier_link.last_purchase_price is not None:
            db.flush()
            db.add(
                models.SupplierPriceHistory(
                    supplier_ingredient_id=supplier_link.id,
                    price=supplier_link.last_purchase_price,
                )
            )

    opening_qty = (
        payload.opening_qty
        if payload.opening_qty is not None
        else payload.current_stock
    )
    opening_unit_cost = (
        payload.opening_unit_cost
        if payload.opening_unit_cost is not None
        else payload.latest_unit_cost
    )
    if opening_qty < 0:
        raise HTTPException(status_code=400, detail="Opening quantity must be >= 0")
    if opening_unit_cost < 0:
        raise HTTPException(status_code=400, detail="Opening unit cost must be >= 0")
    if opening_qty > 0:
        try:
            create_stock_document(
                db,
                payload=schemas.StockDocumentCreate(
                    document_type="opening_balance",
                    warehouse_id=warehouse.id,
                    reason="Tồn đầu nguyên liệu",
                    note=payload.opening_note,
                    branch_id=branch.id,
                    post_now=True,
                    lines=[
                        schemas.StockDocumentLineCreate(
                            ingredient_id=ingredient.id,
                            quantity=opening_qty,
                            source_unit_id=payload.unit_id,
                            source_quantity=opening_qty,
                            conversion_factor=1,
                            unit_cost=opening_unit_cost,
                            note=payload.opening_note,
                        )
                    ],
                ),
            )
        except ValueError as exc:
            db.rollback()
            raise HTTPException(status_code=400, detail=str(exc)) from exc
    else:
        balance = get_or_create_stock_balance(
            db,
            branch_id=branch.id,
            warehouse_id=warehouse.id,
            ingredient=ingredient,
        )
        balance.location_id = default_location.id
        balance.quantity = 0
        balance.average_unit_cost = opening_unit_cost
        db.add(balance)

    db.commit()
    db.refresh(ingredient)
    ingredient = db.scalar(ingredient_query().where(models.Ingredient.id == ingredient.id))
    return serialize_ingredient(ingredient, warehouse_id=warehouse.id)


@router.post("/sku-preview")
def preview_ingredient_sku(
    payload: schemas.IngredientSkuPreviewRequest,
    context: AuthenticatedUser = Depends(require_permission("inventory.manage")),
    db: Session = Depends(get_db),
) -> dict:
    branch_id = context.branch_id or get_default_branch(db).id
    category_name = payload.category.strip()
    category = db.scalar(
        select(models.IngredientCategory).where(
            models.IngredientCategory.branch_id == branch_id,
            func.lower(models.IngredientCategory.name) == category_name.lower(),
            models.IngredientCategory.active.is_(True),
        )
    )
    if category is None:
        raise HTTPException(status_code=400, detail="Nhóm nguyên liệu không khả dụng")
    return {"sku": generate_ingredient_sku(db)}


@router.get("/{ingredient_id}")
def get_ingredient(
    ingredient_id: str,
    context: AuthenticatedUser = Depends(require_permission("inventory.view")),
    db: Session = Depends(get_db),
) -> dict:
    branch = (
        db.get(models.Branch, context.branch_id)
        if context.branch_id
        else get_default_branch(db)
    )
    warehouse = get_default_warehouse(db, branch)
    ingredient = db.scalar(
        ingredient_query().where(
            models.Ingredient.id == ingredient_id,
            models.Ingredient.branch_id == branch.id,
        )
    )
    if ingredient is None:
        raise HTTPException(status_code=404, detail="Ingredient not found")
    return serialize_ingredient(ingredient, warehouse_id=warehouse.id)


@router.get("/{ingredient_id}/lots")
def list_ingredient_lots(
    ingredient_id: str,
    context: AuthenticatedUser = Depends(require_permission("inventory.view")),
    db: Session = Depends(get_db),
) -> list[dict]:
    branch = (
        db.get(models.Branch, context.branch_id)
        if context.branch_id
        else get_default_branch(db)
    )
    ingredient = db.scalar(
        select(models.Ingredient).where(
            models.Ingredient.id == ingredient_id,
            models.Ingredient.branch_id == branch.id,
        )
    )
    if ingredient is None:
        raise HTTPException(status_code=404, detail="Ingredient not found")

    lines = db.scalars(
        select(models.StockDocumentLine)
        .join(
            models.StockDocument,
            models.StockDocument.id == models.StockDocumentLine.document_id,
        )
        .where(
            models.StockDocument.branch_id == branch.id,
            models.StockDocument.document_type == "receipt",
            models.StockDocument.status == "posted",
            models.StockDocumentLine.ingredient_id == ingredient_id,
        )
        .options(
            selectinload(models.StockDocumentLine.document).selectinload(
                models.StockDocument.supplier
            ),
            selectinload(models.StockDocumentLine.source_unit),
            selectinload(models.StockDocumentLine.supplier_ingredient),
        )
        .order_by(models.StockDocument.occurred_at.desc())
    ).all()

    return [
        {
            "id": line.id,
            "document_id": line.document_id,
            "document_number": line.document.document_no if line.document else "",
            "supplier_id": line.document.supplier_id if line.document else None,
            "supplier_name": (
                line.document.supplier.name
                if line.document and line.document.supplier
                else (line.document.partner_name if line.document and line.document.partner_name else "Nhập trực tiếp")
            ),
            "package_label": (
                line.package_label
                if line.package_label
                else (
                    line.supplier_ingredient.package_label
                    if line.supplier_ingredient and line.supplier_ingredient.package_label
                    else (line.source_unit.symbol if line.source_unit else "")
                )
            ),
            "quantity": (
                line.source_quantity
                if (line.source_quantity is not None and line.source_quantity > 0)
                else (
                    round(line.quantity / line.conversion_factor, 4)
                    if (line.conversion_factor and line.conversion_factor > 1)
                    else line.quantity
                )
            ),
            "unit_symbol": (
                line.source_unit.symbol
                if line.source_unit
                else (ingredient.unit.symbol if ingredient.unit else "")
            ),
            "base_quantity": line.quantity,
            "unit_cost": (
                round(line.total_cost / line.source_quantity, 2)
                if (line.source_quantity and line.source_quantity > 0)
                else (
                    round(line.unit_cost * line.conversion_factor, 2)
                    if (line.conversion_factor and line.conversion_factor > 0)
                    else round(line.unit_cost, 2)
                )
            ),
            "base_unit_cost": line.unit_cost,
            "received_at": (
                line.document.occurred_at.isoformat()
                if line.document and line.document.occurred_at
                else None
            ),
        }
        for line in lines
    ]


@router.patch("/{ingredient_id}")
def update_ingredient(
    ingredient_id: str,
    payload: schemas.IngredientUpdate,
    context: AuthenticatedUser = Depends(require_permission("inventory.manage")),
    db: Session = Depends(get_db),
) -> dict:
    branch = (
        db.get(models.Branch, context.branch_id)
        if context.branch_id
        else get_default_branch(db)
    )
    ingredient = db.get(models.Ingredient, ingredient_id)
    if ingredient is None or ingredient.branch_id != branch.id:
        raise HTTPException(status_code=404, detail="Ingredient not found")

    warehouse = (
        db.get(models.Warehouse, payload.warehouse_id)
        if payload.warehouse_id
        else get_default_warehouse(db, branch)
    )
    if warehouse is None or warehouse.branch_id != branch.id:
        raise HTTPException(status_code=404, detail="Warehouse not found")
    setting = get_or_create_warehouse_setting(
        db,
        branch_id=branch.id,
        warehouse_id=warehouse.id,
        ingredient=ingredient,
    )
    master_fields = {
        "name",
        "category",
        "unit_id",
        "recipe_unit_id",
        "supplier_id",
        "allow_fraction",
        "quantity_precision",
        "track_lot",
        "track_expiry",
        "shelf_life_days_default",
        "expiry_alert_days",
        "storage_instruction",
        "active",
    }
    setting_fields = {
        "default_location_id",
        "min_qty",
        "target_qty",
        "max_qty",
        "reorder_point",
    }
    legacy_aliases = {
        "minimum_stock": "min_qty",
    }
    update_data = payload.model_dump(exclude_unset=True)
    if "category" in update_data:
        category_name = str(update_data["category"]).strip()
        category = db.scalar(
            select(models.IngredientCategory).where(
                models.IngredientCategory.branch_id == branch.id,
                func.lower(models.IngredientCategory.name) == category_name.lower(),
                models.IngredientCategory.active.is_(True),
            )
        )
        if category is None:
            raise HTTPException(status_code=400, detail="Nhóm nguyên liệu không khả dụng")
        update_data["category"] = category.name
    for legacy_field, setting_field in legacy_aliases.items():
        if legacy_field in update_data and setting_field not in update_data:
            update_data[setting_field] = update_data[legacy_field]

    # Stock movements are recorded in the ingredient's base unit. Replacing
    # that unit while stock remains would only relabel the same numeric
    # balance (for example, 100 g would become 100 packages), corrupting
    # inventory and valuation. Once every warehouse balance is zero, the
    # existing movement records still preserve their original source units,
    # so the owner may correct the master unit before posting new documents.
    requested_unit_id = update_data.get("unit_id")
    if requested_unit_id is not None and requested_unit_id != ingredient.unit_id:
        balances = db.scalars(
            select(models.StockBalance.quantity).where(
                models.StockBalance.ingredient_id == ingredient.id
            )
        ).all()
        has_on_hand_stock = any(abs(quantity or 0) > 1e-9 for quantity in balances)
        if has_on_hand_stock:
            raise HTTPException(
                status_code=409,
                detail=(
                    "Không thể đổi đơn vị quản lý kho khi nguyên liệu vẫn còn tồn. "
                    "Hãy hoàn tác hoặc điều chỉnh hết tồn về 0, đổi đơn vị rồi nhập lại "
                    "đúng chứng từ để tồn kho và giá vốn luôn chính xác."
                ),
            )
        requested_unit = require_stock_base_unit(db, requested_unit_id)
        if ingredient.recipe_unit_id == ingredient.unit_id and "recipe_unit_id" not in update_data:
            update_data["recipe_unit_id"] = requested_unit_id

    for field, value in update_data.items():
        if field in {"current_stock", "latest_unit_cost", "minimum_stock", "warehouse_id"}:
            continue
        if field in master_fields:
            if field == "active":
                ingredient.active = bool(value)
                ingredient.status = "active" if value else "inactive"
            else:
                setattr(ingredient, field, value)
        elif field in setting_fields:
            setattr(setting, field, value)

    if setting.min_qty is not None:
        ingredient.minimum_stock = setting.min_qty
    if payload.supplier_id is not None:
        setting.preferred_supplier_id = payload.supplier_id
    db.add_all([ingredient, setting])
    db.commit()
    db.refresh(ingredient)
    ingredient = db.scalar(ingredient_query().where(models.Ingredient.id == ingredient.id))
    return serialize_ingredient(ingredient, warehouse_id=warehouse.id)


@router.patch("/{ingredient_id}/purchase-conversions")
def upsert_purchase_conversion(
    ingredient_id: str,
    payload: schemas.IngredientPackageConversionUpsert,
    context: AuthenticatedUser = Depends(require_permission("inventory.manage")),
    db: Session = Depends(get_db),
) -> dict:
    """Register an operator-declared purchase pack; never infer it from a name."""
    branch_id = context.branch_id or get_default_branch(db).id
    ingredient = db.get(models.Ingredient, ingredient_id)
    if ingredient is None or ingredient.branch_id != branch_id:
        raise HTTPException(status_code=404, detail="Ingredient not found")
    source_unit = db.get(models.Unit, payload.source_unit_id)
    if source_unit is None:
        raise HTTPException(status_code=404, detail="Purchase unit not found")
    if source_unit.dimension != "pack":
        raise HTTPException(
            status_code=422,
            detail="Quy cách mua phải dùng đơn vị bao bì như thùng, gói, chai hoặc khay.",
        )

    # Do not rewrite a factor used by posted documents. Close it and create a
    # new version so every historical receipt preserves its own conversion.
    current = db.scalar(
        select(models.IngredientUnitConversion).where(
            models.IngredientUnitConversion.ingredient_id == ingredient.id,
            models.IngredientUnitConversion.from_unit_id == source_unit.id,
            models.IngredientUnitConversion.to_unit_id == ingredient.unit_id,
            models.IngredientUnitConversion.effective_to.is_(None),
        )
    )
    if current is not None:
        current.effective_to = datetime.utcnow()
        db.add(current)
    db.add(
        models.IngredientUnitConversion(
            ingredient_id=ingredient.id,
            from_unit_id=source_unit.id,
            to_unit_id=ingredient.unit_id,
            factor=payload.factor,
            label=payload.label.strip(),
        )
    )
    db.commit()
    warehouse = get_default_warehouse(db, db.get(models.Branch, branch_id))
    refreshed = db.scalar(ingredient_query().where(models.Ingredient.id == ingredient.id))
    return serialize_ingredient(refreshed, warehouse_id=warehouse.id if warehouse else None)


@router.put("/{ingredient_id}/supplier-packages")
def upsert_supplier_package(
    ingredient_id: str,
    payload: schemas.SupplierIngredientPackUpsert,
    context: AuthenticatedUser = Depends(require_permission("inventory.manage")),
    db: Session = Depends(get_db),
) -> dict:
    """Save a supplier-specific pack declared by the operator.

    This deliberately does not infer a carton conversion from a product name.
    A package is owned by its supplier, so the same ingredient can have a
    different pack size and purchase price from another supplier.
    """
    branch_id = context.branch_id or get_default_branch(db).id
    ingredient = db.get(models.Ingredient, ingredient_id)
    if ingredient is None or ingredient.branch_id != branch_id:
        raise HTTPException(status_code=404, detail="Ingredient not found")
    purchase_unit = db.get(models.Unit, payload.purchase_unit_id)
    inner_unit = db.get(models.Unit, payload.inner_unit_id)
    if purchase_unit is None or purchase_unit.dimension != "pack":
        raise HTTPException(status_code=422, detail="Purchase unit must be packaging")
    if inner_unit is None:
        raise HTTPException(status_code=422, detail="Inner unit is required")
    base_unit = db.get(models.Unit, ingredient.unit_id)
    if base_unit is None or base_unit.dimension == "pack":
        raise HTTPException(status_code=422, detail="Ingredient base unit must be a base unit")
    # A package may contain packages (for example: 1 carton = 120 packs),
    # while the quantity inside the innermost package is expressed in the
    # ingredient's base unit (for example: 42 g per pack).  Never infer this
    # relation from the name: it is entirely declared by the operator.
    if inner_unit.dimension != "pack" and inner_unit.dimension != base_unit.dimension:
        raise HTTPException(status_code=422, detail="Inner unit does not match ingredient base dimension")

    supplier = db.get(models.Supplier, payload.supplier_id) if payload.supplier_id else None
    supplier_name = (payload.supplier_name or "").strip()
    if supplier is None and supplier_name:
        supplier = db.scalar(
            select(models.Supplier).where(func.lower(models.Supplier.name) == supplier_name.lower())
        )
    if supplier is None:
        if not supplier_name:
            raise HTTPException(status_code=422, detail="Supplier/source is required")
        supplier = models.Supplier(name=supplier_name, status="active")
        db.add(supplier)
        db.flush()

    factor = payload.units_per_purchase * payload.base_quantity_per_inner
    if inner_unit.dimension != "pack":
        factor *= inner_unit.ratio_to_dimension_base / base_unit.ratio_to_dimension_base
    link = db.scalar(
        select(models.SupplierIngredient).where(
            models.SupplierIngredient.supplier_id == supplier.id,
            models.SupplierIngredient.ingredient_id == ingredient.id,
            models.SupplierIngredient.purchase_unit_id == purchase_unit.id,
        )
    )
    if link is None:
        link = models.SupplierIngredient(
            supplier_id=supplier.id,
            ingredient_id=ingredient.id,
            purchase_unit_id=purchase_unit.id,
        )
    if payload.is_preferred:
        for current in ingredient.supplier_links:
            current.is_preferred = False
            db.add(current)
    link.inner_unit_id = inner_unit.id
    link.units_per_purchase = payload.units_per_purchase
    link.base_quantity_per_inner = payload.base_quantity_per_inner
    link.pack_to_base_factor = factor
    link.package_label = payload.package_label or (
        f"1 {purchase_unit.symbol} = {payload.units_per_purchase:g} {inner_unit.symbol} × "
        f"{payload.base_quantity_per_inner:g} {base_unit.symbol}"
    )
    link.supplier_sku = payload.supplier_sku
    link.last_purchase_price = payload.last_purchase_price
    link.is_preferred = payload.is_preferred
    db.add(link)
    db.commit()
    warehouse = get_default_warehouse(db, db.get(models.Branch, branch_id))
    refreshed = db.scalar(ingredient_query().where(models.Ingredient.id == ingredient.id))
    return serialize_ingredient(refreshed, warehouse_id=warehouse.id if warehouse else None)


@router.delete("/{ingredient_id}", status_code=204)
def delete_ingredient(
    ingredient_id: str,
    context: AuthenticatedUser = Depends(require_permission("inventory.manage")),
    db: Session = Depends(get_db),
) -> None:
    branch_id = context.branch_id or get_default_branch(db).id
    ingredient = db.get(models.Ingredient, ingredient_id)
    if ingredient is None or ingredient.branch_id != branch_id:
        raise HTTPException(status_code=404, detail="Ingredient not found")
    ingredient.active = False
    db.add(ingredient)
    db.commit()
