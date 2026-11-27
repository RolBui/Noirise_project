from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import or_, select
from sqlalchemy.orm import Session, selectinload

from app import models, schemas
from app.core.auth import AuthenticatedUser, require_permission
from app.db.session import get_db
from app.services import create_stock_document, get_default_branch, get_default_warehouse

router = APIRouter()


def serialize_waste(record: models.WasteRecord) -> dict:
    return {
        "id": record.id,
        "warehouse_id": record.warehouse_id,
        "warehouse_name": record.warehouse.name if record.warehouse else None,
        "ingredient_id": record.ingredient_id,
        "ingredient_name": record.ingredient.name,
        "unit_symbol": record.ingredient.unit.symbol,
        "quantity": record.quantity,
        "unit_cost": record.unit_cost,
        "total_cost": record.total_cost,
        "reason": record.reason,
        "station": record.station,
        "note": record.note,
        "created_at": record.created_at.isoformat(),
    }


@router.get("")
def list_waste_records(
    warehouse_id: str | None = None,
    context: AuthenticatedUser = Depends(require_permission("inventory.waste")),
    db: Session = Depends(get_db),
) -> list[dict]:
    branch_id = context.branch_id or get_default_branch(db).id
    warehouse = None
    if warehouse_id:
        warehouse = db.get(models.Warehouse, warehouse_id)
        if warehouse is None or warehouse.branch_id != branch_id or not warehouse.active:
            raise HTTPException(status_code=404, detail="Warehouse not found")

    query = (
        select(models.WasteRecord)
        .where(models.WasteRecord.branch_id == branch_id)
        .options(
            selectinload(models.WasteRecord.ingredient).selectinload(models.Ingredient.unit),
            selectinload(models.WasteRecord.warehouse),
        )
        .order_by(models.WasteRecord.created_at.desc())
    )
    if warehouse:
        default_warehouse = get_default_warehouse(db, db.get(models.Branch, branch_id))
        warehouse_conditions = [models.WasteRecord.warehouse_id == warehouse.id]
        if default_warehouse and warehouse.id == default_warehouse.id:
            warehouse_conditions.append(models.WasteRecord.warehouse_id.is_(None))
        query = query.where(or_(*warehouse_conditions))
    records = db.scalars(query).all()
    return [serialize_waste(record) for record in records]


@router.post("", status_code=201)
def create_waste_record(
    payload: schemas.WasteRecordCreate,
    context: AuthenticatedUser = Depends(require_permission("inventory.waste")),
    db: Session = Depends(get_db),
) -> dict:
    branch_id = context.branch_id or get_default_branch(db).id
    ingredient = db.get(models.Ingredient, payload.ingredient_id)
    if ingredient is None or ingredient.branch_id != branch_id:
        raise HTTPException(status_code=404, detail="Ingredient not found")
    if payload.quantity <= 0:
        raise HTTPException(status_code=400, detail="Waste quantity must be greater than zero")

    branch = db.get(models.Branch, branch_id)
    warehouse = (
        db.get(models.Warehouse, payload.warehouse_id)
        if payload.warehouse_id
        else get_default_warehouse(db, branch)
    )
    if warehouse is None or warehouse.branch_id != branch_id:
        raise HTTPException(status_code=404, detail="Warehouse not found")
    if not warehouse.active:
        raise HTTPException(status_code=409, detail="Warehouse is archived")
    balance = db.scalar(
        select(models.StockBalance).where(
            models.StockBalance.branch_id == branch_id,
            models.StockBalance.warehouse_id == warehouse.id,
            models.StockBalance.ingredient_id == ingredient.id,
        )
    )
    unit_cost = balance.average_unit_cost if balance else 0
    total_cost = payload.quantity * unit_cost
    record = models.WasteRecord(
        branch_id=branch_id,
        warehouse_id=warehouse.id,
        ingredient_id=ingredient.id,
        quantity=payload.quantity,
        unit_cost=unit_cost,
        total_cost=total_cost,
        reason=payload.reason,
        station=payload.station,
        note=payload.note,
    )
    db.add(record)
    try:
        db.flush()
        create_stock_document(
            db,
            payload=schemas.StockDocumentCreate(
                document_type="waste",
                warehouse_id=warehouse.id,
                reference_type="waste_record",
                reference_id=record.id,
                reason_code="waste",
                reason=payload.reason,
                note=payload.note,
                branch_id=branch_id,
                created_by=context.user.email,
                posted_by=context.user.email,
                post_now=True,
                lines=[
                    schemas.StockDocumentLineCreate(
                        ingredient_id=ingredient.id,
                        quantity=payload.quantity,
                        unit_cost=unit_cost,
                        note=payload.note,
                    )
                ],
            ),
        )
    except ValueError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    db.commit()
    record = db.scalar(
        select(models.WasteRecord)
        .where(models.WasteRecord.id == record.id)
        .options(
            selectinload(models.WasteRecord.ingredient).selectinload(models.Ingredient.unit)
        )
    )
    return serialize_waste(record)
