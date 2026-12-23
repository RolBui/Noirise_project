from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app import models
from app.core.auth import (
    AuthenticatedUser,
    require_any_permission,
    require_permission,
)
from app.db.session import get_db
from app.services import (
    actual_vs_theoretical,
    category_food_cost,
    food_cost_kpis,
    generated_recommendations,
    get_default_branch,
    recipes_query,
    serialize_ingredient,
    serialize_recipe,
    update_branch_target_food_cost,
)

router = APIRouter()


def context_branch_id(context: AuthenticatedUser, db: Session) -> str:
    return context.branch_id or get_default_branch(db).id


class FoodCostTargetUpdate(BaseModel):
    target_food_cost_percent: float = Field(ge=1, le=100)


def serialize_alert(alert: models.FoodCostAlert) -> dict:
    return {
        "id": alert.id,
        "severity": alert.severity,
        "title": alert.title,
        "description": alert.description,
        "cost_impact": alert.cost_impact,
        "action": alert.action,
        "status": alert.status,
        "created_at": alert.created_at.isoformat(),
    }


@router.get("/overview")
def overview(
    context: AuthenticatedUser = Depends(require_permission("reports.view")),
    db: Session = Depends(get_db),
) -> dict:
    branch_id = context_branch_id(context, db)
    branch = db.get(models.Branch, branch_id)
    default_target = branch.target_food_cost_percent if branch else 30.0
    ingredients = db.scalars(
        select(models.Ingredient)
        .where(
            models.Ingredient.branch_id == branch_id,
            models.Ingredient.active.is_(True),
        )
        .options(
            selectinload(models.Ingredient.unit),
            selectinload(models.Ingredient.supplier),
        )
        .order_by(models.Ingredient.name)
    ).all()
    return {
        "kpis": food_cost_kpis(db, branch_id),
        "default_target_food_cost_percent": default_target,
        "ingredients": [serialize_ingredient(ingredient) for ingredient in ingredients],
        "category_food_cost": category_food_cost(db, branch_id),
        "variances": actual_vs_theoretical(db, branch_id),
        "recommendations": generated_recommendations(db, branch_id),
    }


@router.patch("/target")
def update_target_food_cost(
    payload: FoodCostTargetUpdate,
    context: AuthenticatedUser = Depends(
        require_any_permission("branch.manage", "recipe.manage", "menu.manage")
    ),
    db: Session = Depends(get_db),
) -> dict:
    branch_id = context_branch_id(context, db)
    branch = db.get(models.Branch, branch_id) or get_default_branch(db)
    target = update_branch_target_food_cost(
        db, branch, payload.target_food_cost_percent
    )
    db.commit()
    db.refresh(branch)
    return {
        "target_food_cost_percent": target,
    }


@router.get("/dish-costing")
def dish_costing(
    context: AuthenticatedUser = Depends(require_permission("reports.view")),
    db: Session = Depends(get_db),
) -> list[dict]:
    recipes = db.scalars(
        recipes_query(context_branch_id(context, db))
    ).all()
    return [serialize_recipe(recipe) for recipe in recipes]


@router.get("/actual-vs-theoretical")
def actual_vs_theoretical_endpoint(
    date_from: str | None = None,
    date_to: str | None = None,
    context: AuthenticatedUser = Depends(require_permission("reports.view")),
    db: Session = Depends(get_db),
) -> list[dict]:
    return actual_vs_theoretical(
        db,
        context_branch_id(context, db),
        date_from=date_from,
        date_to=date_to,
    )


@router.get("/variance")
def variance(
    date_from: str | None = None,
    date_to: str | None = None,
    context: AuthenticatedUser = Depends(require_permission("reports.view")),
    db: Session = Depends(get_db),
) -> list[dict]:
    return actual_vs_theoretical(
        db,
        context_branch_id(context, db),
        date_from=date_from,
        date_to=date_to,
    )


@router.get("/alerts")
def alerts(
    context: AuthenticatedUser = Depends(require_permission("reports.view")),
    db: Session = Depends(get_db),
) -> list[dict]:
    branch_id = context_branch_id(context, db)
    alerts_list = db.scalars(
        select(models.FoodCostAlert)
        .where(models.FoodCostAlert.branch_id == branch_id)
        .order_by(models.FoodCostAlert.created_at.desc())
    ).all()
    return [serialize_alert(alert) for alert in alerts_list]


@router.get("/recommendations")
def recommendations(
    context: AuthenticatedUser = Depends(require_permission("reports.view")),
    db: Session = Depends(get_db),
) -> list[dict]:
    return generated_recommendations(db, context_branch_id(context, db))
