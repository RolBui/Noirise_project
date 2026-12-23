from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app import models
from app.core.auth import AuthenticatedUser, require_permission
from app.db.session import get_db
from app.services import get_default_branch, update_branch_target_food_cost


router = APIRouter()


class BranchUpdate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    currency: str = Field(min_length=3, max_length=12)
    timezone: str = Field(min_length=1, max_length=80)
    target_food_cost_percent: float = Field(default=30.0, ge=1, le=100)


def serialize_branch(branch: models.Branch) -> dict:
    return {
        "id": branch.id,
        "name": branch.name,
        "code": branch.code,
        "currency": branch.currency,
        "timezone": branch.timezone,
        "target_food_cost_percent": branch.target_food_cost_percent,
    }


def context_branch(context: AuthenticatedUser, db: Session) -> models.Branch:
    branch = (
        db.get(models.Branch, context.branch_id)
        if context.branch_id
        else get_default_branch(db)
    )
    if branch is None:
        raise HTTPException(status_code=404, detail="Branch not found")
    return branch


@router.get("/branch")
def get_branch_settings(
    context: AuthenticatedUser = Depends(require_permission("branch.view")),
    db: Session = Depends(get_db),
) -> dict:
    return serialize_branch(context_branch(context, db))


@router.patch("/branch")
def update_branch_settings(
    payload: BranchUpdate,
    context: AuthenticatedUser = Depends(require_permission("branch.manage")),
    db: Session = Depends(get_db),
) -> dict:
    branch = context_branch(context, db)
    branch.name = payload.name.strip()
    branch.currency = payload.currency.strip().upper()
    branch.timezone = payload.timezone.strip()
    update_branch_target_food_cost(db, branch, payload.target_food_cost_percent)
    db.commit()
    db.refresh(branch)
    return serialize_branch(branch)
