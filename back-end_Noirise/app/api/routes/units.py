from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import models, schemas
from app.core.auth import AuthenticatedUser, require_permission
from app.db.session import get_db

router = APIRouter()


@router.get("")
def list_units(
    context: AuthenticatedUser = Depends(require_permission("inventory.view")),
    db: Session = Depends(get_db),
) -> list[dict]:
    units = db.scalars(select(models.Unit)).all()
    dimension_order = {"mass": 0, "volume": 1, "count": 2, "pack": 3}
    units.sort(
        key=lambda unit: (
            dimension_order.get(unit.dimension, 99),
            unit.ratio_to_dimension_base,
            unit.symbol,
        )
    )
    return [
        {
            "id": unit.id,
            "name": unit.name,
            "symbol": unit.symbol,
            "dimension": unit.dimension,
            "ratio_to_dimension_base": unit.ratio_to_dimension_base,
        }
        for unit in units
    ]


@router.post("", status_code=201)
def create_unit(
    payload: schemas.UnitCreate,
    context: AuthenticatedUser = Depends(require_permission("inventory.manage")),
    db: Session = Depends(get_db),
) -> dict:
    unit = models.Unit(**payload.model_dump())
    db.add(unit)
    db.commit()
    db.refresh(unit)
    return {
        "id": unit.id,
        "name": unit.name,
        "symbol": unit.symbol,
        "dimension": unit.dimension,
        "ratio_to_dimension_base": unit.ratio_to_dimension_base,
    }
