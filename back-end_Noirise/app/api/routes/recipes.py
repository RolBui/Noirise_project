from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app import models, schemas
from app.core.auth import AuthenticatedUser, require_permission
from app.db.session import get_db
from app.services import get_default_branch, recipes_query, serialize_recipe

router = APIRouter()


def recipe_quantity_to_base(
    db: Session,
    ingredient: models.Ingredient,
    entered_quantity: float,
    recipe_unit_id: str | None,
) -> tuple[float, models.Unit]:
    """Convert a chef-facing recipe measure to the ingredient stock unit.

    Mass and volume units are safely convertible globally (g/kg, ml/l).
    Package/count measures need an explicit ingredient conversion, otherwise
    the user must choose the stock/recipe unit configured for that ingredient.
    """
    source_unit = db.get(
        models.Unit,
        recipe_unit_id or ingredient.recipe_unit_id or ingredient.unit_id,
    )
    base_unit = db.get(models.Unit, ingredient.unit_id)
    if source_unit is None or base_unit is None:
        raise HTTPException(status_code=422, detail="Đơn vị công thức không hợp lệ")
    if source_unit.dimension == "pack":
        raise HTTPException(
            status_code=422,
            detail=(
                "Công thức phải dùng đơn vị tiêu hao như g, kg, ml, l hoặc cái; "
                "đơn vị bao bì chỉ dùng khi nhập kho."
            ),
        )
    if source_unit.id == base_unit.id:
        return entered_quantity, source_unit

    conversion = db.scalar(
        select(models.IngredientUnitConversion).where(
            models.IngredientUnitConversion.ingredient_id == ingredient.id,
            models.IngredientUnitConversion.from_unit_id == source_unit.id,
            models.IngredientUnitConversion.to_unit_id == base_unit.id,
            models.IngredientUnitConversion.effective_to.is_(None),
        )
    )
    if conversion is not None:
        return entered_quantity * conversion.factor, source_unit

    if (
        source_unit.dimension == base_unit.dimension
        and source_unit.dimension in {"mass", "volume"}
        and base_unit.ratio_to_dimension_base > 0
    ):
        factor = source_unit.ratio_to_dimension_base / base_unit.ratio_to_dimension_base
        return entered_quantity * factor, source_unit

    if base_unit.dimension == "pack" and source_unit.dimension != "pack":
        ingredient.unit_id = source_unit.id
        ingredient.recipe_unit_id = source_unit.id
        supplier_prod = db.scalar(
            select(models.SupplierIngredient).where(
                models.SupplierIngredient.ingredient_id == ingredient.id,
                models.SupplierIngredient.pack_to_base_factor > 0,
            )
        )
        if supplier_prod and supplier_prod.pack_to_base_factor > 0 and ingredient.latest_unit_cost > 0:
            ingredient.latest_unit_cost = ingredient.latest_unit_cost / supplier_prod.pack_to_base_factor
        db.flush()
        return entered_quantity, source_unit

    raise HTTPException(
        status_code=422,
        detail=(
            f"Chưa có quy đổi từ {source_unit.symbol} sang {base_unit.symbol} "
            f"cho nguyên liệu {ingredient.name}"
        ),
    )


def create_recipe_version(
    *,
    db: Session,
    branch_id: str,
    payload: schemas.RecipeCreate,
    menu_item: models.MenuItem,
    version: int,
    supersedes_recipe_id: str | None = None,
) -> models.Recipe:
    if not payload.ingredients:
        raise HTTPException(status_code=422, detail="Recipe needs at least one ingredient")

    recipe = models.Recipe(
        branch_id=branch_id,
        menu_item_id=menu_item.id,
        version=version,
        status="draft",
        yield_quantity=payload.yield_quantity,
        yield_unit=payload.yield_unit.strip(),
        target_food_cost_percent=payload.target_food_cost_percent,
        notes=payload.notes,
        supersedes_recipe_id=supersedes_recipe_id,
    )
    db.add(recipe)
    db.flush()
    for line in payload.ingredients:
        ingredient = db.get(models.Ingredient, line.ingredient_id)
        if ingredient is None or ingredient.branch_id != branch_id:
            raise HTTPException(status_code=404, detail="Ingredient not found")
        base_quantity, recipe_unit = recipe_quantity_to_base(
            db, ingredient, line.quantity, line.recipe_unit_id
        )
        db.add(
            models.RecipeIngredient(
                recipe_id=recipe.id,
                ingredient_id=line.ingredient_id,
                recipe_unit_id=recipe_unit.id,
                recipe_quantity=line.quantity,
                quantity=base_quantity,
                waste_percent=line.waste_percent,
            )
        )
    return recipe


@router.get("")
def list_recipes(
    context: AuthenticatedUser = Depends(require_permission("recipe.manage")),
    db: Session = Depends(get_db),
) -> list[dict]:
    branch_id = context.branch_id or get_default_branch(db).id
    recipes = db.scalars(recipes_query(branch_id)).all()
    return [serialize_recipe(recipe) for recipe in recipes]


@router.post("", status_code=201)
def create_recipe(
    payload: schemas.RecipeCreate,
    context: AuthenticatedUser = Depends(require_permission("recipe.manage")),
    db: Session = Depends(get_db),
) -> dict:
    branch_id = context.branch_id or get_default_branch(db).id
    if payload.menu_item_id:
        menu_item = db.get(models.MenuItem, payload.menu_item_id)
        if menu_item is None or menu_item.branch_id != branch_id:
            raise HTTPException(status_code=404, detail="Menu item not found")
    else:
        if payload.menu_item_name is None or payload.selling_price is None:
            raise HTTPException(
                status_code=422,
                detail="menu_item_name and selling_price are required for a new dish",
            )
        category = None
        if payload.category_id:
            category = db.get(models.MenuCategory, payload.category_id)
            if category is None or category.branch_id != branch_id or not category.active:
                raise HTTPException(status_code=404, detail="Menu category not found")
        elif payload.category:
            category = db.scalar(
                select(models.MenuCategory).where(
                    models.MenuCategory.branch_id == branch_id,
                    models.MenuCategory.name == payload.category.strip(),
                    models.MenuCategory.active.is_(True),
                )
            )
        if category is None:
            raise HTTPException(status_code=422, detail="An active menu category is required")
        menu_item = models.MenuItem(
            branch_id=branch_id,
            name=payload.menu_item_name.strip(),
            category_id=category.id,
            category=category.name,
            selling_price=payload.selling_price,
        )
        db.add(menu_item)
        db.flush()

    latest_version = db.scalar(
        select(func.max(models.Recipe.version)).where(
            models.Recipe.branch_id == branch_id,
            models.Recipe.menu_item_id == menu_item.id,
        )
    ) or 0
    recipe = create_recipe_version(
        db=db,
        branch_id=branch_id,
        payload=payload,
        menu_item=menu_item,
        version=latest_version + 1,
    )

    db.commit()
    recipe = db.scalar(recipes_query(branch_id).where(models.Recipe.id == recipe.id))
    return serialize_recipe(recipe)


@router.post("/{recipe_id}/revisions", status_code=201)
def create_recipe_revision(
    recipe_id: str,
    payload: schemas.RecipeCreate,
    context: AuthenticatedUser = Depends(require_permission("recipe.manage")),
    db: Session = Depends(get_db),
) -> dict:
    branch_id = context.branch_id or get_default_branch(db).id
    source = db.scalar(recipes_query(branch_id).where(models.Recipe.id == recipe_id))
    if source is None:
        raise HTTPException(status_code=404, detail="Recipe not found")
    latest_version = db.scalar(
        select(func.max(models.Recipe.version)).where(
            models.Recipe.branch_id == branch_id,
            models.Recipe.menu_item_id == source.menu_item_id,
        )
    ) or source.version
    recipe = create_recipe_version(
        db=db,
        branch_id=branch_id,
        payload=payload,
        menu_item=source.menu_item,
        version=latest_version + 1,
        supersedes_recipe_id=source.id,
    )
    db.commit()
    recipe = db.scalar(recipes_query(branch_id).where(models.Recipe.id == recipe.id))
    return serialize_recipe(recipe)


@router.post("/{recipe_id}/activate")
def activate_recipe(
    recipe_id: str,
    context: AuthenticatedUser = Depends(require_permission("recipe.manage")),
    db: Session = Depends(get_db),
) -> dict:
    branch_id = context.branch_id or get_default_branch(db).id
    recipe = db.scalar(recipes_query(branch_id).where(models.Recipe.id == recipe_id))
    if recipe is None:
        raise HTTPException(status_code=404, detail="Recipe not found")
    if recipe.status == "retired":
        raise HTTPException(status_code=409, detail="A retired recipe cannot be reactivated")
    active_versions = db.scalars(
        recipes_query(branch_id).where(
            models.Recipe.menu_item_id == recipe.menu_item_id,
            models.Recipe.status == "active",
            models.Recipe.id != recipe.id,
        )
    ).all()
    for current in active_versions:
        current.status = "retired"
        db.add(current)
    recipe.status = "active"
    recipe.effective_from = datetime.utcnow()
    recipe.approved_at = recipe.effective_from
    recipe.approved_by = context.user.full_name or context.user.email
    db.add(recipe)
    db.commit()
    recipe = db.scalar(recipes_query(branch_id).where(models.Recipe.id == recipe.id))
    return serialize_recipe(recipe)


@router.get("/{recipe_id}")
def get_recipe(
    recipe_id: str,
    context: AuthenticatedUser = Depends(require_permission("recipe.manage")),
    db: Session = Depends(get_db),
) -> dict:
    branch_id = context.branch_id or get_default_branch(db).id
    recipe = db.scalar(
        recipes_query(branch_id).where(models.Recipe.id == recipe_id)
    )
    if recipe is None:
        raise HTTPException(status_code=404, detail="Recipe not found")
    return serialize_recipe(recipe)


@router.put("/{recipe_id}")
def update_recipe(
    recipe_id: str,
    payload: schemas.RecipeCreate,
    context: AuthenticatedUser = Depends(require_permission("recipe.manage")),
    db: Session = Depends(get_db),
) -> dict:
    branch_id = context.branch_id or get_default_branch(db).id
    recipe = db.scalar(recipes_query(branch_id).where(models.Recipe.id == recipe_id))
    if recipe is None:
        raise HTTPException(status_code=404, detail="Recipe not found")
    if not payload.ingredients:
        raise HTTPException(status_code=422, detail="Recipe needs at least one ingredient")

    recipe.yield_quantity = payload.yield_quantity
    recipe.yield_unit = payload.yield_unit.strip()
    recipe.target_food_cost_percent = payload.target_food_cost_percent
    recipe.notes = payload.notes
    if recipe.menu_item:
        if payload.selling_price is not None:
            recipe.menu_item.selling_price = payload.selling_price
        if payload.menu_item_name:
            recipe.menu_item.name = payload.menu_item_name.strip()
        if payload.category_id:
            recipe.menu_item.category_id = payload.category_id

    recipe.ingredients.clear()
    db.flush()
    for line in payload.ingredients:
        ingredient = db.get(models.Ingredient, line.ingredient_id)
        if ingredient is None or ingredient.branch_id != branch_id:
            raise HTTPException(status_code=404, detail="Ingredient not found")
        base_quantity, recipe_unit = recipe_quantity_to_base(
            db, ingredient, line.quantity, line.recipe_unit_id
        )
        db.add(
            models.RecipeIngredient(
                recipe_id=recipe.id,
                ingredient_id=line.ingredient_id,
                recipe_unit_id=recipe_unit.id,
                recipe_quantity=line.quantity,
                quantity=base_quantity,
                waste_percent=line.waste_percent,
            )
        )
    db.commit()
    recipe = db.scalar(recipes_query(branch_id).where(models.Recipe.id == recipe.id))
    return serialize_recipe(recipe)


@router.delete("/{recipe_id}", status_code=204)
def delete_recipe(
    recipe_id: str,
    context: AuthenticatedUser = Depends(require_permission("recipe.manage")),
    db: Session = Depends(get_db),
) -> None:
    branch_id = context.branch_id or get_default_branch(db).id
    recipe = db.scalar(recipes_query(branch_id).where(models.Recipe.id == recipe_id))
    if recipe is None:
        raise HTTPException(status_code=404, detail="Recipe not found")

    from sqlalchemy import update
    db.execute(
        update(models.Recipe)
        .where(models.Recipe.supersedes_recipe_id == recipe.id)
        .values(supersedes_recipe_id=None)
    )
    db.delete(recipe)
    db.commit()
