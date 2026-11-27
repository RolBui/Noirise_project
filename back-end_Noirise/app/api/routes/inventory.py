from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy import delete, func, or_, select
from sqlalchemy.orm import Session, selectinload

from app import models, schemas
from app.core.auth import (
    AuthenticatedUser,
    effective_permissions,
    require_any_permission,
    require_internal_user,
    require_permission,
)
from app.db.session import get_db
from app.services import (
    create_stock_document,
    get_default_branch,
    get_default_warehouse,
    get_ingredient_purchase_cost_trends,
    next_stock_count_session_no,
    next_stock_transfer_no,
    post_stock_document,
    serialize_ingredient,
    serialize_stock_count_session,
    serialize_stock_document,
    serialize_stock_transfer,
    stock_document_query,
)

router = APIRouter()


def active_branch(context: AuthenticatedUser, db: Session) -> models.Branch:
    branch = db.get(models.Branch, context.branch_id) if context.branch_id else None
    return branch or get_default_branch(db)


def active_warehouse(
    context: AuthenticatedUser,
    db: Session,
    warehouse_id: str | None = None,
) -> models.Warehouse:
    branch = active_branch(context, db)
    warehouse = (
        db.get(models.Warehouse, warehouse_id)
        if warehouse_id
        else get_default_warehouse(db, branch)
    )
    if warehouse is None:
        raise HTTPException(status_code=404, detail="Warehouse not found")
    if warehouse.branch_id != branch.id:
        raise HTTPException(status_code=404, detail="Warehouse not found")
    if not warehouse.active:
        raise HTTPException(status_code=409, detail="Warehouse is archived")
    return warehouse


def require_document_permission(
    context: AuthenticatedUser,
    db: Session,
    document_type: str,
) -> None:
    required_permission = {
        "receipt": "inventory.receipt",
        "issue": "inventory.issue",
        "waste": "inventory.waste",
        "transfer_in": "inventory.transfer",
        "transfer_out": "inventory.transfer",
        "opening_balance": "inventory.manage",
        "purchase_return": "inventory.issue",
        "kitchen_issue": "inventory.issue",
        "kitchen_return": "inventory.receipt",
        "prep_consume": "inventory.issue",
        "prep_produce": "inventory.receipt",
    }.get(document_type, "inventory.manage")
    membership = context.restaurant_membership
    permissions = set(effective_permissions(db, membership)) if membership else set()
    if required_permission not in permissions:
        raise HTTPException(
            status_code=403,
            detail=f"Missing permission: {required_permission}",
        )


def stock_count_query(branch_id: str | None = None):
    query = select(models.StockCountSession)
    if branch_id:
        query = query.where(models.StockCountSession.branch_id == branch_id)
    return (
        query
        .options(
            selectinload(models.StockCountSession.warehouse),
            selectinload(models.StockCountSession.lines)
            .selectinload(models.StockCountLine.ingredient)
            .selectinload(models.Ingredient.unit),
            selectinload(models.StockCountSession.lines).selectinload(
                models.StockCountLine.location
            ),
        )
        .order_by(models.StockCountSession.created_at.desc())
    )


def reverse_document_type(document_type: str) -> str:
    return {
        "opening_balance": "issue",
        "receipt": "issue",
        "issue": "receipt",
        "waste": "receipt",
        "purchase_return": "receipt",
        "transfer_in": "transfer_out",
        "transfer_out": "transfer_in",
        "kitchen_issue": "kitchen_return",
        "kitchen_return": "kitchen_issue",
        "stocktake_gain": "stocktake_loss",
        "stocktake_loss": "stocktake_gain",
        "prep_consume": "prep_produce",
        "prep_produce": "prep_consume",
        "sale_consumption": "receipt",
        "adjustment": "adjustment",
    }.get(document_type, "adjustment")


def serialize_movement(movement: models.InventoryMovement) -> dict:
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
    movement_type = movement.movement_type
    raw_quantity = movement.quantity
    # Older stock-count documents were posted as generic adjustments. Keep
    # those rows readable as stocktake loss/gain so reports can aggregate old
    # data and new data consistently.
    if (
        movement_type == "adjustment"
        and movement.document is not None
        and movement.document.reference_type == "stock_count"
    ):
        movement_type = "stocktake_loss" if raw_quantity < 0 else "stocktake_gain"
    direction = "out" if movement_type in decrease_types else "in"
    quantity = abs(raw_quantity)
    return {
        "id": movement.id,
        "ingredient_id": movement.ingredient_id,
        "ingredient_name": movement.ingredient.name,
        "unit_symbol": movement.ingredient.unit.symbol,
        "movement_type": movement_type,
        "direction": direction,
        "quantity": quantity,
        "signed_quantity": (
            -quantity if direction == "out" else quantity
        ),
        "warehouse_id": movement.warehouse_id,
        "warehouse_name": movement.warehouse.name if movement.warehouse else None,
        "unit_cost": movement.unit_cost,
        "total_cost": movement.total_cost,
        "reason": movement.reason,
        "reference_code": movement.reference_code,
        "reference_type": movement.document.reference_type
        if movement.document
        else None,
        "reference_id": movement.document.reference_id if movement.document else None,
        "is_reversal": bool(
            movement.document and movement.document.reversal_of_id
        ),
        "reversal_of_id": movement.document.reversal_of_id
        if movement.document
        else None,
        "document_id": movement.document_id,
        "document_no": movement.document.document_no if movement.document else None,
        "created_by": movement.document.created_by if movement.document else None,
        "note": movement.note,
        "created_at": movement.created_at.isoformat(),
    }


def document_filters(
    query,
    status: str | None,
    document_type: str | None,
    branch_id: str | None = None,
):
    if branch_id:
        query = query.where(models.StockDocument.branch_id == branch_id)
    if status:
        query = query.where(models.StockDocument.status == status)
    if document_type:
        query = query.where(models.StockDocument.document_type == document_type)
    return query


@router.get("/stock")
def get_stock(
    warehouse_id: str | None = None,
    context: AuthenticatedUser = Depends(require_permission("inventory.view")),
    db: Session = Depends(get_db),
) -> list[dict]:
    warehouse = active_warehouse(context, db, warehouse_id)
    branch = db.get(models.Branch, warehouse.branch_id) or get_default_branch(db)
    ingredient_query = select(models.Ingredient).where(models.Ingredient.active.is_(True))
    if warehouse_id is None:
        ingredient_query = ingredient_query.where(models.Ingredient.branch_id == branch.id)
    else:
        ingredient_query = ingredient_query.where(
            or_(
                models.Ingredient.stock_balances.any(
                    models.StockBalance.warehouse_id == warehouse.id
                ),
                models.Ingredient.warehouse_settings.any(
                    models.IngredientWarehouseSetting.warehouse_id == warehouse.id
                ),
            )
        )
    ingredients = db.scalars(
        ingredient_query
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
                models.SupplierIngredient.purchase_unit
            ),
        )
        .order_by(models.Ingredient.name)
    ).all()
    purchase_cost_trends = get_ingredient_purchase_cost_trends(
        db,
        branch_id=None if warehouse_id else branch.id,
        ingredient_ids=[ingredient.id for ingredient in ingredients],
    )
    return [
        serialize_ingredient(
            ingredient,
            warehouse_id=warehouse.id,
            purchase_cost_trend=purchase_cost_trends.get(ingredient.id),
        )
        for ingredient in ingredients
    ]


@router.get("/balances")
def list_balances(
    warehouse_id: str | None = None,
    context: AuthenticatedUser = Depends(require_permission("inventory.view")),
    db: Session = Depends(get_db),
) -> list[dict]:
    warehouse = active_warehouse(context, db, warehouse_id)
    balances = db.scalars(
        select(models.StockBalance)
        .where(models.StockBalance.warehouse_id == warehouse.id)
        .options(
            selectinload(models.StockBalance.ingredient).selectinload(
                models.Ingredient.unit
            ),
            selectinload(models.StockBalance.warehouse),
            selectinload(models.StockBalance.location),
            selectinload(models.StockBalance.lot),
        )
        .order_by(models.StockBalance.updated_at.desc())
    ).all()
    return [
        {
            "id": balance.id,
            "branch_id": balance.branch_id,
            "warehouse_id": balance.warehouse_id,
            "warehouse_name": balance.warehouse.name if balance.warehouse else None,
            "location_id": balance.location_id,
            "location_name": balance.location.name if balance.location else None,
            "ingredient_id": balance.ingredient_id,
            "ingredient_name": balance.ingredient.name,
            "unit_symbol": balance.ingredient.unit.symbol,
            "lot_id": balance.lot_id,
            "lot_no": balance.lot.lot_no if balance.lot else None,
            "on_hand_qty": balance.quantity,
            "reserved_qty": balance.reserved_quantity,
            "available_qty": balance.quantity - balance.reserved_quantity,
            "average_unit_cost": balance.average_unit_cost,
            "stock_value": balance.quantity * balance.average_unit_cost,
        }
        for balance in balances
    ]


@router.get("/warehouses")
def list_warehouses(
    context: AuthenticatedUser = Depends(require_permission("inventory.warehouses.view")),
    db: Session = Depends(get_db),
) -> list[dict]:
    branch = active_branch(context, db)
    get_default_warehouse(db, branch)
    db.commit()
    warehouses = db.scalars(
        select(models.Warehouse)
        .where(
            models.Warehouse.branch_id == branch.id,
            models.Warehouse.active.is_(True),
        )
        .options(selectinload(models.Warehouse.branch))
        .order_by(models.Warehouse.branch_id, models.Warehouse.name)
    ).all()
    return [
        {
            "id": warehouse.id,
            "branch_id": warehouse.branch_id,
            "branch_name": warehouse.branch.name if warehouse.branch else None,
            "name": warehouse.name,
            "code": warehouse.code,
            "kind": warehouse.kind,
            "active": warehouse.active,
        }
        for warehouse in warehouses
    ]


@router.post("/warehouses", status_code=201)
def create_warehouse(
    payload: schemas.WarehouseCreate,
    context: AuthenticatedUser = Depends(require_permission("inventory.warehouses.manage")),
    db: Session = Depends(get_db),
) -> dict:
    active_branch_id = active_branch(context, db).id
    branch_id = payload.branch_id or active_branch_id
    if branch_id != active_branch_id:
        raise HTTPException(status_code=403, detail="Warehouse must belong to the active branch")
    branch = db.get(models.Branch, branch_id)
    if branch is None:
        raise HTTPException(status_code=404, detail="Branch not found")
    normalized_code = (payload.code or " ".join(payload.name.lower().split())).replace(" ", "-")
    code = normalized_code or f"warehouse-{len(db.scalars(select(models.Warehouse)).all()) + 1}"
    if db.scalar(select(models.Warehouse).where(models.Warehouse.code == code)) is not None:
        raise HTTPException(status_code=409, detail="Warehouse code already exists")
    warehouse = models.Warehouse(
        branch_id=branch.id,
        name=payload.name.strip(),
        code=code[:40],
        kind=payload.kind.strip() or "store",
    )
    db.add(warehouse)
    db.flush()
    db.add(models.StorageLocation(warehouse_id=warehouse.id, name="Mặc định", code="DEFAULT"))
    db.commit()
    db.refresh(warehouse)
    return {
        "id": warehouse.id,
        "branch_id": warehouse.branch_id,
        "branch_name": branch.name,
        "name": warehouse.name,
        "code": warehouse.code,
        "kind": warehouse.kind,
        "active": warehouse.active,
    }


@router.patch("/warehouses/{warehouse_id}")
def update_warehouse(
    warehouse_id: str,
    payload: schemas.WarehouseUpdate,
    context: AuthenticatedUser = Depends(require_permission("inventory.warehouses.manage")),
    db: Session = Depends(get_db),
) -> dict:
    branch = active_branch(context, db)
    warehouse = db.get(models.Warehouse, warehouse_id)
    if warehouse is None or warehouse.branch_id != branch.id:
        raise HTTPException(status_code=404, detail="Warehouse not found")
    if not warehouse.active:
        raise HTTPException(status_code=409, detail="Archived warehouse cannot be edited")

    warehouse.name = payload.name.strip()
    warehouse.kind = payload.kind.strip() or "store"
    db.add(warehouse)
    db.commit()
    db.refresh(warehouse)
    return {
        "id": warehouse.id,
        "branch_id": warehouse.branch_id,
        "branch_name": branch.name,
        "name": warehouse.name,
        "code": warehouse.code,
        "kind": warehouse.kind,
        "active": warehouse.active,
    }


@router.delete("/warehouses/{warehouse_id}")
def archive_warehouse(
    warehouse_id: str,
    context: AuthenticatedUser = Depends(require_permission("inventory.warehouses.manage")),
    db: Session = Depends(get_db),
) -> dict:
    branch = active_branch(context, db)
    warehouse = db.get(models.Warehouse, warehouse_id)
    if warehouse is None or warehouse.branch_id != branch.id:
        raise HTTPException(status_code=404, detail="Warehouse not found")
    if not warehouse.active:
        raise HTTPException(status_code=409, detail="Warehouse is already archived")

    active_count = db.scalar(
        select(func.count(models.Warehouse.id)).where(
            models.Warehouse.branch_id == branch.id,
            models.Warehouse.active.is_(True),
        )
    ) or 0
    if active_count <= 1:
        raise HTTPException(status_code=409, detail="The branch must keep at least one active warehouse")

    # Keep stock history, documents, and audit references intact. Deleting a
    # warehouse is therefore an archive operation rather than a hard delete.
    warehouse.active = False
    db.add(warehouse)
    db.commit()
    return {"id": warehouse.id, "archived": True}


@router.get("/movements")
def list_movements(
    warehouse_id: str | None = None,
    context: AuthenticatedUser = Depends(require_permission("inventory.view")),
    db: Session = Depends(get_db),
) -> list[dict]:
    selected_warehouse = active_warehouse(context, db, warehouse_id)
    movements = db.scalars(
        select(models.InventoryMovement)
        .where(models.InventoryMovement.warehouse_id == selected_warehouse.id)
        .options(
            selectinload(models.InventoryMovement.ingredient).selectinload(
                models.Ingredient.unit
            ),
            selectinload(models.InventoryMovement.warehouse),
            selectinload(models.InventoryMovement.document),
        )
        .order_by(models.InventoryMovement.created_at.desc())
    ).all()
    return [serialize_movement(movement) for movement in movements]


@router.get("/documents")
def list_stock_documents(
    status: str | None = None,
    document_type: str | None = None,
    warehouse_id: str | None = None,
    limit: int = 20,
    offset: int = 0,
    context: AuthenticatedUser = Depends(require_permission("inventory.view")),
    db: Session = Depends(get_db),
) -> dict:
    selected_warehouse = active_warehouse(context, db, warehouse_id)
    limit = max(1, min(limit, 100))
    offset = max(0, offset)
    base_query = document_filters(
        select(models.StockDocument.id), status, document_type, selected_warehouse.branch_id
    )
    base_query = base_query.where(models.StockDocument.warehouse_id == selected_warehouse.id)
    total = db.scalar(select(func.count()).select_from(base_query.subquery())) or 0
    documents = db.scalars(
        document_filters(stock_document_query(), status, document_type, selected_warehouse.branch_id)
        .where(models.StockDocument.warehouse_id == selected_warehouse.id)
        .limit(limit)
        .offset(offset)
    ).all()
    return {
        "items": [serialize_stock_document(document) for document in documents],
        "limit": limit,
        "offset": offset,
        "total": total,
    }


@router.post("/documents", status_code=201)
def create_document(
    payload: schemas.StockDocumentCreate,
    context: AuthenticatedUser = Depends(require_internal_user),
    db: Session = Depends(get_db),
) -> dict:
    if payload.document_type in {"transfer_in", "transfer_out"}:
        raise HTTPException(
            status_code=400,
            detail="Use the stock transfer workflow for warehouse-to-warehouse movements.",
        )
    require_document_permission(context, db, payload.document_type)
    if payload.issue_scope == "external" and payload.document_type in {
        "issue",
        "purchase_return",
    }:
        missing = []
        if not payload.partner_name:
            missing.append("partner_name")
        if not payload.recipient_name:
            missing.append("recipient_name")
        if not payload.recipient_phone:
            missing.append("recipient_phone")
        if not payload.destination_address:
            missing.append("destination_address")
        if payload.delivery_at is None:
            missing.append("delivery_at")
        if missing:
            raise HTTPException(
                status_code=422,
                detail=f"External stock issue requires: {', '.join(missing)}",
            )
    warehouse = active_warehouse(context, db, payload.warehouse_id)
    branch = db.get(models.Branch, warehouse.branch_id) or active_branch(context, db)
    payload = payload.model_copy(
        update={
            "branch_id": branch.id,
            "warehouse_id": warehouse.id,
            "created_by": context.user.full_name,
            "posted_by": context.user.full_name,
        }
    )
    try:
        document = create_stock_document(db, payload=payload)
        db.commit()
    except ValueError as exc:
        db.rollback()
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    document = db.scalar(
        stock_document_query().where(models.StockDocument.id == document.id)
    )
    return serialize_stock_document(document)


@router.get("/documents/{document_id}")
def get_stock_document(
    document_id: str,
    context: AuthenticatedUser = Depends(require_permission("inventory.view")),
    db: Session = Depends(get_db),
) -> dict:
    document = db.scalar(
        stock_document_query().where(models.StockDocument.id == document_id)
    )
    if document is None:
        raise HTTPException(status_code=404, detail="Stock document not found")
    return serialize_stock_document(document)


@router.post("/documents/{document_id}/post")
def post_document(
    document_id: str,
    payload: schemas.StockDocumentPost,
    context: AuthenticatedUser = Depends(require_internal_user),
    db: Session = Depends(get_db),
) -> dict:
    document = db.scalar(
        stock_document_query().where(models.StockDocument.id == document_id)
    )
    if document is None:
        raise HTTPException(status_code=404, detail="Stock document not found")
    if document.document_type in {"transfer_in", "transfer_out"}:
        raise HTTPException(
            status_code=400,
            detail="Use the stock transfer workflow to dispatch or receive transfers.",
        )
    require_document_permission(context, db, document.document_type)
    try:
        post_stock_document(
            db, document, posted_by=context.user.full_name
        )
        db.commit()
    except ValueError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail=str(exc)) from exc

    document = db.scalar(
        stock_document_query().where(models.StockDocument.id == document_id)
    )
    return serialize_stock_document(document)


@router.patch("/documents/{document_id}/draft")
def update_draft_document(
    document_id: str,
    payload: schemas.StockDocumentDraftUpdate,
    context: AuthenticatedUser = Depends(require_internal_user),
    db: Session = Depends(get_db),
) -> dict:
    document = db.scalar(
        stock_document_query().where(models.StockDocument.id == document_id)
    )
    if document is None:
        raise HTTPException(status_code=404, detail="Stock document not found")
    if document.status != "draft":
        raise HTTPException(status_code=409, detail="Only draft documents can be edited")
    require_document_permission(context, db, document.document_type)

    existing_lines = {line.ingredient_id: line for line in document.lines}
    incoming_ids = [line.ingredient_id for line in payload.lines]
    if len(set(incoming_ids)) != len(incoming_ids):
        raise HTTPException(status_code=422, detail="An ingredient may only appear once")

    before = {
        "partner_name": document.partner_name,
        "reason": document.reason,
        "lines": [
            {"ingredient_id": line.ingredient_id, "quantity": line.quantity, "unit_cost": line.unit_cost}
            for line in document.lines
        ],
    }
    document.partner_name = payload.partner_name
    document.reason = payload.reason or document.reason
    document.note = payload.note

    # Xóa những dòng không còn trong payload
    for ing_id, old_line in list(existing_lines.items()):
        if ing_id not in incoming_ids:
            document.lines.remove(old_line)

    for line_payload in payload.lines:
        line = existing_lines.get(line_payload.ingredient_id)
        if line is not None:
            factor = line.conversion_factor or 1.0
            line.source_quantity = line_payload.quantity
            line.quantity = line_payload.quantity * factor
            line.unit_cost = (line_payload.unit_cost / factor) if factor > 0 else line_payload.unit_cost
            line.total_cost = line_payload.quantity * line_payload.unit_cost
            line.note = line_payload.note
        else:
            ingredient = db.get(models.Ingredient, line_payload.ingredient_id)
            if ingredient:
                new_line = models.StockDocumentLine(
                    document_id=document.id,
                    ingredient_id=ingredient.id,
                    quantity=line_payload.quantity,
                    source_quantity=line_payload.quantity,
                    conversion_factor=1.0,
                    unit_cost=line_payload.unit_cost,
                    total_cost=line_payload.quantity * line_payload.unit_cost,
                    note=line_payload.note,
                )
                db.add(new_line)

    db.add(
        models.AuditLog(
            branch_id=document.branch_id,
            actor=context.user.full_name,
            action="updated_draft",
            entity_type="stock_document",
            entity_id=document.id,
            before=before,
            after={"partner_name": document.partner_name, "reason": document.reason},
        )
    )
    db.commit()
    document = db.scalar(
        stock_document_query().where(models.StockDocument.id == document_id)
    )
    return serialize_stock_document(document)


@router.delete("/documents/{document_id}", status_code=204)
def delete_draft_document(
    document_id: str,
    context: AuthenticatedUser = Depends(require_internal_user),
    db: Session = Depends(get_db),
) -> Response:
    document = db.scalar(
        stock_document_query().where(models.StockDocument.id == document_id)
    )
    if document is None:
        raise HTTPException(status_code=404, detail="Stock document not found")
    if document.status != "draft":
        raise HTTPException(status_code=409, detail="Only draft documents can be deleted")
    require_document_permission(context, db, document.document_type)
    db.delete(document)
    db.commit()
    return Response(status_code=204)


def stock_transfer_query():
    return (
        select(models.StockTransfer)
        .options(
            selectinload(models.StockTransfer.source_branch),
            selectinload(models.StockTransfer.destination_branch),
            selectinload(models.StockTransfer.source_warehouse),
            selectinload(models.StockTransfer.destination_warehouse),
            selectinload(models.StockTransfer.lines)
            .selectinload(models.StockTransferLine.ingredient)
            .selectinload(models.Ingredient.unit),
        )
        .order_by(models.StockTransfer.created_at.desc())
    )


def dispatch_stock_transfer(
    db: Session,
    transfer: models.StockTransfer,
    *,
    actor: str,
) -> models.StockTransfer:
    if transfer.status != "draft":
        raise ValueError("Only draft transfers can be dispatched")
    if transfer.source_warehouse_id == transfer.destination_warehouse_id:
        raise ValueError("Source and destination warehouses must be different")

    source_document = create_stock_document(
        db,
        payload=schemas.StockDocumentCreate(
            document_type="transfer_out",
            warehouse_id=transfer.source_warehouse_id,
            branch_id=transfer.source_branch_id,
            partner_name=transfer.destination_warehouse.name,
            reference_type="stock_transfer",
            reference_id=transfer.id,
            reason_code="internal_transfer",
            reason=transfer.reason,
            note=transfer.note,
            created_by=actor,
            posted_by=actor,
            post_now=True,
            lines=[
                schemas.StockDocumentLineCreate(
                    ingredient_id=line.ingredient_id,
                    quantity=line.quantity,
                    unit_cost=line.unit_cost,
                    note=line.note,
                )
                for line in transfer.lines
            ],
        ),
    )
    destination_document = create_stock_document(
        db,
        payload=schemas.StockDocumentCreate(
            document_type="transfer_in",
            warehouse_id=transfer.destination_warehouse_id,
            branch_id=transfer.destination_branch_id,
            partner_name=transfer.source_warehouse.name,
            reference_type="stock_transfer",
            reference_id=transfer.id,
            reason_code="internal_transfer",
            reason=transfer.reason,
            note=transfer.note,
            created_by=actor,
            posted_by=actor,
            post_now=False,
            lines=[
                schemas.StockDocumentLineCreate(
                    ingredient_id=line.ingredient_id,
                    quantity=line.quantity,
                    unit_cost=line.unit_cost,
                    note=line.note,
                )
                for line in transfer.lines
            ],
        ),
    )
    transfer.source_document_id = source_document.id
    transfer.destination_document_id = destination_document.id
    transfer.status = "dispatched"
    transfer.dispatched_by = actor
    transfer.dispatched_at = datetime.utcnow()
    db.add(transfer)
    db.flush()
    return transfer


@router.get("/transfers")
def list_stock_transfers(
    warehouse_id: str | None = None,
    context: AuthenticatedUser = Depends(
        require_any_permission("inventory.view", "inventory.transfer")
    ),
    db: Session = Depends(get_db),
) -> list[dict]:
    branch_id = active_branch(context, db).id
    query = stock_transfer_query().where(
        or_(
            models.StockTransfer.source_branch_id == branch_id,
            models.StockTransfer.destination_branch_id == branch_id,
        )
    )
    if warehouse_id:
        active_warehouse(context, db, warehouse_id)
        query = query.where(
            (models.StockTransfer.source_warehouse_id == warehouse_id)
            | (models.StockTransfer.destination_warehouse_id == warehouse_id)
        )
    transfers = db.scalars(query).all()
    return [serialize_stock_transfer(transfer) for transfer in transfers]


@router.post("/transfers", status_code=201)
def create_stock_transfer(
    payload: schemas.StockTransferCreate,
    context: AuthenticatedUser = Depends(require_permission("inventory.transfer")),
    db: Session = Depends(get_db),
) -> dict:
    source = db.get(models.Warehouse, payload.source_warehouse_id)
    destination = db.get(models.Warehouse, payload.destination_warehouse_id)
    if source is None or destination is None:
        raise HTTPException(status_code=404, detail="Warehouse not found")
    if source.id == destination.id:
        raise HTTPException(status_code=400, detail="Source and destination must be different")
    if not payload.lines:
        raise HTTPException(status_code=400, detail="Transfer must have at least one line")

    transfer = models.StockTransfer(
        transfer_no=next_stock_transfer_no(db),
        source_branch_id=source.branch_id,
        destination_branch_id=destination.branch_id,
        source_warehouse_id=source.id,
        destination_warehouse_id=destination.id,
        status="draft",
        priority=payload.priority,
        reason=payload.reason.strip() or "Điều chuyển nội bộ",
        note=payload.note,
        created_by=payload.created_by or context.user.email,
    )
    db.add(transfer)
    db.flush()

    for line_payload in payload.lines:
        ingredient = db.get(models.Ingredient, line_payload.ingredient_id)
        if ingredient is None or not ingredient.active:
            raise HTTPException(status_code=404, detail="Ingredient not found")
        balance = db.scalar(
            select(models.StockBalance).where(
                models.StockBalance.warehouse_id == source.id,
                models.StockBalance.ingredient_id == ingredient.id,
            )
        )
        available = balance.quantity - balance.reserved_quantity if balance else 0
        if available < line_payload.quantity:
            raise HTTPException(
                status_code=409,
                detail=f"Insufficient stock for {ingredient.name}: {available:g} available",
            )
        transfer.lines.append(
            models.StockTransferLine(
                ingredient_id=ingredient.id,
                quantity=line_payload.quantity,
                unit_cost=(balance.average_unit_cost if balance else ingredient.latest_unit_cost),
                note=line_payload.note,
            )
        )
    db.flush()
    try:
        if payload.dispatch_now:
            dispatch_stock_transfer(db, transfer, actor=payload.created_by or context.user.email)
        db.commit()
    except ValueError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail=str(exc)) from exc

    transfer = db.scalar(stock_transfer_query().where(models.StockTransfer.id == transfer.id))
    return serialize_stock_transfer(transfer)


@router.post("/transfers/{transfer_id}/dispatch")
def dispatch_transfer(
    transfer_id: str,
    context: AuthenticatedUser = Depends(require_permission("inventory.transfer")),
    db: Session = Depends(get_db),
) -> dict:
    transfer = db.scalar(stock_transfer_query().where(models.StockTransfer.id == transfer_id))
    if transfer is None:
        raise HTTPException(status_code=404, detail="Transfer not found")
    try:
        dispatch_stock_transfer(db, transfer, actor=context.user.email)
        db.commit()
    except ValueError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    transfer = db.scalar(stock_transfer_query().where(models.StockTransfer.id == transfer_id))
    return serialize_stock_transfer(transfer)


@router.post("/transfers/{transfer_id}/receive")
def receive_transfer(
    transfer_id: str,
    payload: schemas.StockTransferReceive,
    context: AuthenticatedUser = Depends(require_permission("inventory.transfer")),
    db: Session = Depends(get_db),
) -> dict:
    transfer = db.scalar(stock_transfer_query().where(models.StockTransfer.id == transfer_id))
    if transfer is None:
        raise HTTPException(status_code=404, detail="Transfer not found")
    if transfer.status != "dispatched" or not transfer.destination_document:
        raise HTTPException(status_code=409, detail="Transfer is not waiting for receipt")

    received_by = payload.received_by or context.user.email
    quantities = {line.line_id: line.quantity for line in payload.lines}
    for transfer_line in transfer.lines:
        received_quantity = quantities.get(transfer_line.id, transfer_line.quantity)
        if received_quantity < 0 or received_quantity > transfer_line.quantity:
            raise HTTPException(status_code=400, detail="Invalid received quantity")
        transfer_line.received_quantity = received_quantity
        destination_line = next(
            (line for line in transfer.destination_document.lines if line.ingredient_id == transfer_line.ingredient_id),
            None,
        )
        if destination_line is not None:
            destination_line.quantity = received_quantity
            destination_line.source_quantity = received_quantity
            destination_line.total_cost = received_quantity * destination_line.unit_cost

    try:
        post_stock_document(db, transfer.destination_document, posted_by=received_by)
        transfer.status = "received"
        transfer.received_by = received_by
        transfer.received_at = datetime.utcnow()
        db.add(transfer)
        db.commit()
    except ValueError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail=str(exc)) from exc

    transfer = db.scalar(stock_transfer_query().where(models.StockTransfer.id == transfer_id))
    return serialize_stock_transfer(transfer)


@router.post("/documents/{document_id}/reverse", status_code=201)
def reverse_document(
    document_id: str,
    payload: schemas.StockDocumentReverse,
    context: AuthenticatedUser = Depends(require_permission("inventory.manage")),
    db: Session = Depends(get_db),
) -> dict:
    original = db.scalar(
        stock_document_query().where(models.StockDocument.id == document_id)
    )
    if original is None:
        raise HTTPException(status_code=404, detail="Stock document not found")
    if original.status != "posted":
        raise HTTPException(status_code=409, detail="Only posted documents can be reversed")
    existing_reversal = db.scalar(
        stock_document_query().where(models.StockDocument.reversal_of_id == original.id)
    )
    if existing_reversal is not None:
        return serialize_stock_document(existing_reversal)

    reversal_type = reverse_document_type(original.document_type)
    lines = []
    for line in original.lines:
        quantity = -line.quantity if reversal_type == "adjustment" else abs(line.quantity)
        lines.append(
            schemas.StockDocumentLineCreate(
                ingredient_id=line.ingredient_id,
                quantity=quantity,
                source_unit_id=line.source_unit_id,
                source_quantity=line.source_quantity,
                conversion_factor=line.conversion_factor,
                unit_cost=line.unit_cost,
                note=f"Đảo dòng từ {original.document_no}",
            )
        )

    try:
        reversal = create_stock_document(
            db,
            payload=schemas.StockDocumentCreate(
                document_type=reversal_type,
                warehouse_id=original.warehouse_id,
                partner_name=original.partner_name,
                occurred_at=datetime.utcnow(),
                reference_type="reversal",
                reference_id=original.document_no,
                reason_code="reversal",
                reason=payload.reason,
                note=f"Đảo phiếu {original.document_no}",
                created_by=payload.posted_by or context.user.email,
                posted_by=payload.posted_by or context.user.email,
                branch_id=original.branch_id,
                reversal_of_id=original.id,
                post_now=True,
                lines=lines,
            ),
        )
        db.commit()
    except ValueError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail=str(exc)) from exc

    reversal = db.scalar(
        stock_document_query().where(models.StockDocument.id == reversal.id)
    )
    return serialize_stock_document(reversal)


@router.post("/documents/{document_id}/reopen-draft", status_code=200)
def reopen_draft_document(
    document_id: str,
    context: AuthenticatedUser = Depends(require_permission("inventory.manage")),
    db: Session = Depends(get_db),
) -> dict:
    document = db.scalar(
        stock_document_query().where(models.StockDocument.id == document_id)
    )
    if document is None:
        raise HTTPException(status_code=404, detail="Stock document not found")
    if document.status != "posted":
        raise HTTPException(
            status_code=409,
            detail="Chỉ phiếu đã hoàn tất (ghi sổ) mới có thể thu hồi về nháp",
        )
    if document.document_type != "receipt":
        raise HTTPException(
            status_code=400,
            detail="Chỉ hỗ trợ thu hồi phiếu nhập kho về nháp",
        )

    # 1. Kiểm tra tồn kho từng nguyên liệu trong kho nhận
    for line in document.lines:
        ingredient = line.ingredient
        balance = db.scalar(
            select(models.StockBalance).where(
                models.StockBalance.branch_id == document.branch_id,
                models.StockBalance.warehouse_id == document.warehouse_id,
                models.StockBalance.ingredient_id == line.ingredient_id,
            )
        )
        avail = balance.quantity if balance else 0
        if balance is None or avail < line.quantity:
            unit_sym = ingredient.unit.symbol if ingredient and ingredient.unit else ""
            name = ingredient.name if ingredient else line.ingredient_id
            raise HTTPException(
                status_code=409,
                detail=f"Không thể thu hồi: Tồn kho '{name}' hiện chỉ còn {avail:g} {unit_sym}, không đủ để trừ lại {line.quantity:g} {unit_sym} đã nhập.",
            )

    # 2. Thu hồi số lượng nguyên liệu trong kho
    for line in document.lines:
        ingredient = line.ingredient
        balance = db.scalar(
            select(models.StockBalance).where(
                models.StockBalance.branch_id == document.branch_id,
                models.StockBalance.warehouse_id == document.warehouse_id,
                models.StockBalance.ingredient_id == line.ingredient_id,
            )
        )
        if balance:
            balance.quantity = max(0.0, balance.quantity - line.quantity)
            if ingredient:
                ingredient.current_stock = balance.quantity
            db.add(balance)
            if ingredient:
                db.add(ingredient)

    # 3. Xóa các biến động kho (InventoryMovement) sinh ra từ phiếu này
    db.execute(
        delete(models.InventoryMovement).where(
            models.InventoryMovement.document_id == document.id
        )
    )

    # 4. Nếu có chứng từ đảo (reversal) nào đã từng tạo cho phiếu này, xóa luôn
    existing_reversals = db.scalars(
        select(models.StockDocument).where(
            models.StockDocument.reversal_of_id == document.id
        )
    ).all()
    for rev in existing_reversals:
        db.execute(
            delete(models.InventoryMovement).where(
                models.InventoryMovement.document_id == rev.id
            )
        )
        db.delete(rev)

    # 5. Chuyển trạng thái phiếu về nháp
    before_status = document.status
    document.status = "draft"
    document.posted_by = None
    document.posted_at = None
    document.reversal_of_id = None
    db.add(document)

    # 6. Ghi audit log
    db.add(
        models.AuditLog(
            branch_id=document.branch_id,
            actor=context.user.full_name or context.user.email,
            action="reopened_to_draft",
            entity_type="stock_document",
            entity_id=document.id,
            before={"status": before_status},
            after={"status": "draft", "document_no": document.document_no},
        )
    )

    db.commit()
    document = db.scalar(
        stock_document_query().where(models.StockDocument.id == document_id)
    )
    return serialize_stock_document(document)


@router.get("/stock-counts")
def list_stock_counts(
    warehouse_id: str | None = None,
    context: AuthenticatedUser = Depends(
        require_any_permission("inventory.view", "inventory.stocktake")
    ),
    db: Session = Depends(get_db),
) -> list[dict]:
    selected_warehouse = active_warehouse(context, db, warehouse_id)
    sessions = db.scalars(
        stock_count_query(selected_warehouse.branch_id).where(
            models.StockCountSession.warehouse_id == selected_warehouse.id
        )
    ).all()
    return [serialize_stock_count_session(session) for session in sessions]


@router.post("/stock-counts", status_code=201)
def create_stock_count(
    payload: schemas.StockCountSessionCreate,
    context: AuthenticatedUser = Depends(require_permission("inventory.stocktake")),
    db: Session = Depends(get_db),
) -> dict:
    warehouse = active_warehouse(context, db, payload.warehouse_id)
    branch = db.get(models.Branch, warehouse.branch_id) or active_branch(context, db)

    balances = db.scalars(
        select(models.StockBalance)
        .where(models.StockBalance.warehouse_id == warehouse.id)
        .options(
            selectinload(models.StockBalance.ingredient).selectinload(
                models.Ingredient.unit
            ),
            selectinload(models.StockBalance.location),
        )
        .order_by(models.StockBalance.updated_at.desc())
    ).all()
    active_balances = [balance for balance in balances if balance.ingredient.active]
    if not active_balances:
        raise HTTPException(
            status_code=400,
            detail="No active stock balances available for stock count",
        )

    session = models.StockCountSession(
        branch_id=branch.id,
        warehouse_id=warehouse.id,
        session_no=next_stock_count_session_no(db),
        status="draft",
        area=payload.area,
        method=payload.method,
        assignee=payload.assignee,
        note=payload.note,
        created_by=payload.created_by or context.user.email,
    )
    db.add(session)
    db.flush()

    for balance in active_balances:
        session.lines.append(
            models.StockCountLine(
                ingredient_id=balance.ingredient_id,
                location_id=balance.location_id,
                expected_qty=balance.quantity,
                counted_qty=None,
                unit_cost=balance.average_unit_cost
                or balance.ingredient.latest_unit_cost,
            )
        )

    db.add(
        models.AuditLog(
            branch_id=branch.id,
            actor=payload.created_by,
            action="created",
            entity_type="stock_count_session",
            entity_id=session.id,
            before=None,
            after={"session_no": session.session_no, "status": session.status},
        )
    )
    db.commit()
    session = db.scalar(
        stock_count_query(branch.id).where(models.StockCountSession.id == session.id)
    )
    return serialize_stock_count_session(session)


@router.patch("/stock-counts/{session_id}/lines/{line_id}")
def update_stock_count_line(
    session_id: str,
    line_id: str,
    payload: schemas.StockCountLineUpdate,
    context: AuthenticatedUser = Depends(require_permission("inventory.stocktake")),
    db: Session = Depends(get_db),
) -> dict:
    if payload.counted_qty is not None and payload.counted_qty < 0:
        raise HTTPException(status_code=400, detail="Counted quantity must be >= 0")
    branch_id = active_branch(context, db).id
    session = db.scalar(
        stock_count_query(branch_id).where(models.StockCountSession.id == session_id)
    )
    if session is None:
        raise HTTPException(status_code=404, detail="Stock count session not found")
    if session.status != "draft":
        raise HTTPException(status_code=409, detail="Only draft sessions can be edited")
    line = next((item for item in session.lines if item.id == line_id), None)
    if line is None:
        raise HTTPException(status_code=404, detail="Stock count line not found")

    line.counted_qty = payload.counted_qty
    line.note = payload.note
    line.counted_at = datetime.utcnow()
    db.add(line)
    db.commit()
    session = db.scalar(
        stock_count_query(branch_id).where(models.StockCountSession.id == session_id)
    )
    return serialize_stock_count_session(session)


@router.delete("/stock-counts/{session_id}", status_code=204)
def delete_stock_count(
    session_id: str,
    context: AuthenticatedUser = Depends(require_permission("inventory.stocktake")),
    db: Session = Depends(get_db),
) -> Response:
    branch_id = active_branch(context, db).id
    session = db.scalar(
        stock_count_query(branch_id).where(models.StockCountSession.id == session_id)
    )
    if session is None:
        raise HTTPException(status_code=404, detail="Stock count session not found")
    if session.status != "draft":
        raise HTTPException(
            status_code=409,
            detail="Only draft stock count sessions can be deleted",
        )

    db.delete(session)
    db.commit()
    return Response(status_code=204)


@router.post("/stock-counts/{session_id}/post")
def post_stock_count(
    session_id: str,
    payload: schemas.StockCountPost,
    context: AuthenticatedUser = Depends(require_permission("inventory.stocktake")),
    db: Session = Depends(get_db),
) -> dict:
    branch_id = active_branch(context, db).id
    session = db.scalar(
        stock_count_query(branch_id).where(models.StockCountSession.id == session_id)
    )
    if session is None:
        raise HTTPException(status_code=404, detail="Stock count session not found")
    if session.status == "posted":
        return serialize_stock_count_session(session)
    if session.status != "draft":
        raise HTTPException(status_code=409, detail="Only draft sessions can be posted")
    pending = [line for line in session.lines if line.counted_qty is None]
    if pending:
        raise HTTPException(status_code=409, detail="All stock count lines must be counted")

    adjustment_lines = []
    for line in session.lines:
        counted_qty = line.counted_qty or 0
        variance_qty = counted_qty - line.expected_qty
        if abs(variance_qty) <= 0.001:
            continue
        if counted_qty < 0:
            raise HTTPException(status_code=400, detail="Counted quantity must be >= 0")
        adjustment_lines.append(
            schemas.StockDocumentLineCreate(
                ingredient_id=line.ingredient_id,
                quantity=variance_qty,
                unit_cost=line.unit_cost,
                note=f"Kiểm kê {session.session_no}",
            )
        )

    try:
        if adjustment_lines:
            adjustment = create_stock_document(
                db,
                payload=schemas.StockDocumentCreate(
                    document_type="adjustment",
                    warehouse_id=session.warehouse_id,
                    partner_name=session.area,
                    reference_type="stock_count",
                    reference_id=session.session_no,
                    reason_code="stock_count",
                    reason=payload.reason,
                    note=session.note,
                    created_by=session.created_by,
                    posted_by=payload.posted_by or context.user.email,
                    branch_id=session.branch_id,
                    post_now=True,
                    lines=adjustment_lines,
                ),
            )
            session.adjustment_document_id = adjustment.id
        session.status = "posted"
        session.posted_by = payload.posted_by or context.user.email
        session.posted_at = datetime.utcnow()
        db.add(session)
        db.add(
            models.AuditLog(
                branch_id=session.branch_id,
                actor=payload.posted_by or context.user.email,
                action="posted",
                entity_type="stock_count_session",
                entity_id=session.id,
                before={"status": "draft"},
                after={
                    "status": "posted",
                    "session_no": session.session_no,
                    "adjustment_document_id": session.adjustment_document_id,
                },
            )
        )
        db.commit()
    except ValueError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail=str(exc)) from exc

    session = db.scalar(
        stock_count_query(branch_id).where(models.StockCountSession.id == session_id)
    )
    return serialize_stock_count_session(session)


@router.post("/movements", status_code=201)
def create_movement(
    payload: schemas.InventoryMovementCreate,
    context: AuthenticatedUser = Depends(require_permission("inventory.manage")),
    db: Session = Depends(get_db),
) -> dict:
    branch_id = active_branch(context, db).id
    ingredient = db.get(models.Ingredient, payload.ingredient_id)
    if ingredient is None or ingredient.branch_id != branch_id:
        raise HTTPException(status_code=404, detail="Ingredient not found")
    document_type = {
        "purchase": "receipt",
        "usage": "issue",
        "waste": "waste",
        "adjustment": "adjustment",
    }[payload.movement_type]
    try:
        document = create_stock_document(
            db,
            payload=schemas.StockDocumentCreate(
                document_type=document_type,
                reason=payload.reason,
                reference_type="legacy_movement",
                reference_id=payload.reference_code,
                note=payload.note,
                branch_id=branch_id,
                created_by=context.user.email,
                posted_by=context.user.email,
                post_now=True,
                lines=[
                    schemas.StockDocumentLineCreate(
                        ingredient_id=ingredient.id,
                        quantity=payload.quantity,
                        unit_cost=payload.unit_cost,
                        note=payload.note,
                    )
                ],
            ),
        )
        db.commit()
    except ValueError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail=str(exc)) from exc

    movement = db.scalar(
        select(models.InventoryMovement)
        .where(models.InventoryMovement.document_id == document.id)
        .options(
            selectinload(models.InventoryMovement.ingredient).selectinload(
                models.Ingredient.unit
            )
        )
    )
    return serialize_movement(movement)
