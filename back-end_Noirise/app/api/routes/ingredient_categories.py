from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app import models, schemas
from app.core.auth import AuthenticatedUser, require_permission
from app.db.session import get_db
from app.services import get_default_branch


router = APIRouter()


def branch_id_for(context: AuthenticatedUser, db: Session) -> str:
    return context.branch_id or get_default_branch(db).id


def serialize_category(category: models.IngredientCategory, item_count: int = 0) -> dict:
    return {
        "id": category.id,
        "name": category.name,
        "active": category.active,
        "item_count": item_count,
    }


def category_or_404(
    db: Session, category_id: str, branch_id: str
) -> models.IngredientCategory:
    category = db.scalar(
        select(models.IngredientCategory).where(
            models.IngredientCategory.id == category_id,
            models.IngredientCategory.branch_id == branch_id,
        )
    )
    if category is None:
        raise HTTPException(status_code=404, detail="Ingredient category not found")
    return category


@router.get("")
def list_categories(
    include_inactive: bool = Query(default=False),
    context: AuthenticatedUser = Depends(require_permission("inventory.view")),
    db: Session = Depends(get_db),
) -> list[dict]:
    branch_id = branch_id_for(context, db)
    query = select(models.IngredientCategory).where(
        models.IngredientCategory.branch_id == branch_id
    )
    if not include_inactive:
        query = query.where(models.IngredientCategory.active.is_(True))
    categories = db.scalars(query.order_by(models.IngredientCategory.name)).all()
    counts = dict(
        db.execute(
            select(models.Ingredient.category, func.count(models.Ingredient.id))
            .where(
                models.Ingredient.branch_id == branch_id,
                models.Ingredient.active.is_(True),
            )
            .group_by(models.Ingredient.category)
        ).all()
    )
    return [serialize_category(category, counts.get(category.name, 0)) for category in categories]


@router.post("", status_code=201)
def create_category(
    payload: schemas.IngredientCategoryCreate,
    context: AuthenticatedUser = Depends(require_permission("inventory.manage")),
    db: Session = Depends(get_db),
) -> dict:
    branch_id = branch_id_for(context, db)
    name = payload.name.strip()
    existing = db.scalar(
        select(models.IngredientCategory).where(
            models.IngredientCategory.branch_id == branch_id,
            func.lower(models.IngredientCategory.name) == name.lower(),
        )
    )
    if existing:
        if existing.active:
            raise HTTPException(status_code=409, detail="Nhóm nguyên liệu đã tồn tại")
        existing.active = True
        db.add(existing)
        db.commit()
        db.refresh(existing)
        return serialize_category(existing)
    category = models.IngredientCategory(branch_id=branch_id, name=name)
    db.add(category)
    db.commit()
    db.refresh(category)
    return serialize_category(category)


@router.patch("/{category_id}")
def update_category(
    category_id: str,
    payload: schemas.IngredientCategoryUpdate,
    context: AuthenticatedUser = Depends(require_permission("inventory.manage")),
    db: Session = Depends(get_db),
) -> dict:
    branch_id = branch_id_for(context, db)
    category = category_or_404(db, category_id, branch_id)
    updates = payload.model_dump(exclude_unset=True)
    if "name" in updates:
        new_name = updates["name"].strip()
        duplicate = db.scalar(
            select(models.IngredientCategory).where(
                models.IngredientCategory.branch_id == branch_id,
                models.IngredientCategory.id != category.id,
                func.lower(models.IngredientCategory.name) == new_name.lower(),
            )
        )
        if duplicate:
            raise HTTPException(status_code=409, detail="Nhóm nguyên liệu đã tồn tại")
        old_name = category.name
        for ingredient in db.scalars(
            select(models.Ingredient).where(
                models.Ingredient.branch_id == branch_id,
                models.Ingredient.category == old_name,
            )
        ):
            ingredient.category = new_name
            db.add(ingredient)
        category.name = new_name
    if "active" in updates:
        category.active = bool(updates["active"])
    db.add(category)
    db.commit()
    db.refresh(category)
    item_count = db.scalar(
        select(func.count(models.Ingredient.id)).where(
            models.Ingredient.branch_id == branch_id,
            models.Ingredient.category == category.name,
            models.Ingredient.active.is_(True),
        )
    ) or 0
    return serialize_category(category, item_count)


@router.delete("/{category_id}")
def delete_category(
    category_id: str,
    context: AuthenticatedUser = Depends(require_permission("inventory.manage")),
    db: Session = Depends(get_db),
) -> dict:
    branch_id = branch_id_for(context, db)
    category = category_or_404(db, category_id, branch_id)
    item_count = db.scalar(
        select(func.count(models.Ingredient.id)).where(
            models.Ingredient.branch_id == branch_id,
            models.Ingredient.category == category.name,
            models.Ingredient.active.is_(True),
        )
    ) or 0
    if item_count:
        category.active = False
        db.add(category)
        db.commit()
        return {"id": category.id, "mode": "archived"}
    db.delete(category)
    db.commit()
    return {"id": category.id, "mode": "deleted"}
