from __future__ import annotations

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from fastapi.concurrency import run_in_threadpool
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app import models, schemas
from app.core.auth import (
    AuthenticatedUser,
    canonical_role,
    expand_permissions,
    require_any_permission,
    role_permissions,
)
from app.db.session import get_db
from app.media_service import (
    MediaStorageUnavailable,
    create_menu_image_upload_signature,
    upload_menu_image,
)
from app.services import get_default_branch
from app.table_service import default_table_dimensions, next_auto_table_position


router = APIRouter()
MENU_IMAGE_TYPES = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
}
MAX_MENU_IMAGE_BYTES = 5 * 1024 * 1024


def context_role(context: AuthenticatedUser) -> str:
    membership = context.restaurant_membership
    return canonical_role(membership.role if membership else context.user.account_type)


def require_manager(context: AuthenticatedUser) -> None:
    role = context_role(context)
    if role not in {"admin", "branch_manager"}:
        raise HTTPException(status_code=403, detail="Manager access is required.")


def require_menu_manager(context: AuthenticatedUser) -> None:
    membership = context.restaurant_membership
    role = context_role(context)
    permissions = set(role_permissions(role))
    if membership:
        permissions.update(permission.permission_code for permission in membership.permissions)
    if "menu.manage" not in expand_permissions(permissions):
        raise HTTPException(status_code=403, detail="Menu management access is required.")


def context_branch_id(context: AuthenticatedUser, db: Session) -> str:
    return context.branch_id or get_default_branch(db).id


def normalize_code(value: str) -> str:
    return "-".join(value.strip().lower().split())


def normalize_image_url(value: str | None) -> str | None:
    if value is None:
        return None
    normalized = value.strip()
    if not normalized:
        return None
    if normalized.startswith("/media/") or normalized.startswith(("http://", "https://")):
        return normalized
    raise HTTPException(status_code=422, detail="Image URL must use http(s) or /media/.")


def serialize_area(area: models.DiningArea) -> dict:
    return {
        "id": area.id,
        "name": area.name,
        "code": area.code,
        "display_order": area.display_order,
        "active": area.active,
    }


def serialize_table(table: models.DiningTable) -> dict:
    return {
        "id": table.id,
        "area_id": table.area_id,
        "area_name": table.area.name,
        "code": table.code,
        "name": table.name,
        "capacity": table.capacity,
        "shape": table.shape or "rectangle",
        "position_x": float(table.position_x),
        "position_y": float(table.position_y),
        "width": float(table.width),
        "height": float(table.height),
        "rotation": float(table.rotation),
        "cleaning_required": bool(table.cleaning_required),
        "status": table.status,
        "display_order": table.display_order,
        "active": table.active,
        "updated_at": table.updated_at.isoformat(),
    }


def menu_query(branch_id: str):
    return (
        select(models.MenuItem)
        .where(models.MenuItem.branch_id == branch_id)
        .options(selectinload(models.MenuItem.menu_category))
        .order_by(models.MenuItem.category, models.MenuItem.name)
    )


def serialize_menu_item(
    item: models.MenuItem,
    route: models.KitchenMenuRoute | None,
) -> dict:
    return {
        "id": item.id,
        "name": item.name,
        "category_id": item.category_id,
        "category": item.category,
        "selling_price": item.selling_price,
        "image_url": item.image_url,
        "active": item.active,
        "station_id": route.station_id if route and route.active else None,
        "station_name": route.station.name if route and route.active else None,
        "prep_time_minutes": route.prep_time_minutes if route and route.active else 15,
    }


def category_query(branch_id: str):
    return (
        select(models.MenuCategory)
        .where(models.MenuCategory.branch_id == branch_id)
        .order_by(models.MenuCategory.display_order, models.MenuCategory.name)
    )


def get_menu_category(
    db: Session,
    category_id: str,
    branch_id: str,
) -> models.MenuCategory:
    category = db.scalar(category_query(branch_id).where(models.MenuCategory.id == category_id))
    if category is None:
        raise HTTPException(status_code=404, detail="Menu category not found.")
    return category


def serialize_menu_category(
    category: models.MenuCategory,
    item_count: int = 0,
) -> dict:
    return {
        "id": category.id,
        "name": category.name,
        "code": category.code,
        "display_order": category.display_order,
        "active": category.active,
        "item_count": item_count,
    }


def ensure_legacy_menu_group(
    db: Session,
    branch_id: str,
    group_name: str,
) -> models.MenuCategory:
    normalized_name = group_name.strip()
    group = db.scalar(
        select(models.MenuCategory).where(
            models.MenuCategory.branch_id == branch_id,
            models.MenuCategory.name == normalized_name,
        )
    )
    if group is None:
        code_base = normalize_code(normalized_name)
        code = code_base
        suffix = 2
        while db.scalar(
            select(models.MenuCategory.id).where(
                models.MenuCategory.branch_id == branch_id,
                models.MenuCategory.code == code,
            )
        ):
            code = f"{code_base}-{suffix}"
            suffix += 1
        group = models.MenuCategory(
            branch_id=branch_id,
            name=normalized_name,
            code=code,
        )
        db.add(group)
        db.flush()
    return group


def get_area(db: Session, area_id: str, branch_id: str) -> models.DiningArea:
    area = db.scalar(
        select(models.DiningArea).where(
            models.DiningArea.id == area_id,
            models.DiningArea.branch_id == branch_id,
        )
    )
    if area is None:
        raise HTTPException(status_code=404, detail="Dining area not found.")
    return area


def get_station(
    db: Session,
    station_id: str,
    branch_id: str,
) -> models.KitchenStation:
    station = db.scalar(
        select(models.KitchenStation).where(
            models.KitchenStation.id == station_id,
            models.KitchenStation.branch_id == branch_id,
            models.KitchenStation.active.is_(True),
        )
    )
    if station is None:
        raise HTTPException(status_code=404, detail="Kitchen station not found.")
    return station


@router.get("/areas")
def list_areas(
    include_inactive: bool = Query(default=False),
    context: AuthenticatedUser = Depends(
        require_any_permission("pos.view", "kitchen.use", "kitchen.manage", "branch.view")
    ),
    db: Session = Depends(get_db),
) -> list[dict]:
    branch_id = context_branch_id(context, db)
    query = select(models.DiningArea).where(models.DiningArea.branch_id == branch_id)
    if not include_inactive:
        query = query.where(models.DiningArea.active.is_(True))
    query = query.order_by(models.DiningArea.display_order, models.DiningArea.name)
    return [serialize_area(area) for area in db.scalars(query).all()]


@router.post("/areas", status_code=201)
def create_area(
    payload: schemas.DiningAreaCreate,
    context: AuthenticatedUser = Depends(
        require_any_permission("pos.view", "kitchen.use", "kitchen.manage", "branch.view")
    ),
    db: Session = Depends(get_db),
) -> dict:
    require_manager(context)
    branch_id = context_branch_id(context, db)
    code = normalize_code(payload.code)
    existing = db.scalar(
        select(models.DiningArea).where(
            models.DiningArea.branch_id == branch_id,
            models.DiningArea.code == code,
        )
    )
    if existing:
        raise HTTPException(status_code=409, detail="Dining area code already exists.")
    area = models.DiningArea(
        branch_id=branch_id,
        name=payload.name.strip(),
        code=code,
        display_order=payload.display_order,
    )
    db.add(area)
    db.commit()
    db.refresh(area)
    return serialize_area(area)


@router.patch("/areas/{area_id}")
def update_area(
    area_id: str,
    payload: schemas.DiningAreaUpdate,
    context: AuthenticatedUser = Depends(
        require_any_permission("pos.view", "kitchen.use", "kitchen.manage", "branch.view")
    ),
    db: Session = Depends(get_db),
) -> dict:
    require_manager(context)
    branch_id = context_branch_id(context, db)
    area = get_area(db, area_id, branch_id)
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(area, field, value.strip() if field == "name" and value else value)
    db.add(area)
    db.commit()
    db.refresh(area)
    return serialize_area(area)


@router.get("/tables")
def list_tables(
    include_inactive: bool = Query(default=False),
    context: AuthenticatedUser = Depends(
        require_any_permission("pos.view", "kitchen.use", "kitchen.manage", "branch.view")
    ),
    db: Session = Depends(get_db),
) -> list[dict]:
    branch_id = context_branch_id(context, db)
    query = (
        select(models.DiningTable)
        .where(models.DiningTable.branch_id == branch_id)
        .options(selectinload(models.DiningTable.area))
    )
    if not include_inactive:
        query = query.where(models.DiningTable.active.is_(True))
    query = query.order_by(
        models.DiningTable.area_id,
        models.DiningTable.display_order,
        models.DiningTable.name,
    )
    return [serialize_table(table) for table in db.scalars(query).all()]


@router.post("/tables", status_code=201)
def create_table(
    payload: schemas.DiningTableCreate,
    context: AuthenticatedUser = Depends(
        require_any_permission("pos.view", "kitchen.use", "kitchen.manage", "branch.view")
    ),
    db: Session = Depends(get_db),
) -> dict:
    require_manager(context)
    branch_id = context_branch_id(context, db)
    area = get_area(db, payload.area_id, branch_id)
    if not area.active:
        raise HTTPException(status_code=409, detail="Dining area is inactive.")
    code = normalize_code(payload.code)
    existing = db.scalar(
        select(models.DiningTable).where(
            models.DiningTable.branch_id == branch_id,
            models.DiningTable.code == code,
        )
    )
    if existing:
        raise HTTPException(status_code=409, detail="Dining table code already exists.")
    default_w, default_h = default_table_dimensions(payload.capacity, payload.shape)
    width = payload.width or default_w
    height = payload.height or default_h
    if payload.position_x is not None and payload.position_y is not None:
        pos_x, pos_y = payload.position_x, payload.position_y
    else:
        pos_x, pos_y = next_auto_table_position(
            db,
            branch_id=branch_id,
            area_id=area.id,
            width=width,
            height=height,
        )
    table = models.DiningTable(
        branch_id=branch_id,
        area_id=area.id,
        code=code,
        name=payload.name.strip(),
        capacity=payload.capacity,
        shape=payload.shape,
        position_x=pos_x,
        position_y=pos_y,
        width=width,
        height=height,
        rotation=payload.rotation,
        status=payload.status,
        display_order=payload.display_order,
    )
    db.add(table)
    db.commit()
    table = db.scalar(
        select(models.DiningTable)
        .where(models.DiningTable.id == table.id)
        .options(selectinload(models.DiningTable.area))
    )
    return serialize_table(table)


@router.patch("/tables/{table_id}")
def update_table(
    table_id: str,
    payload: schemas.DiningTableUpdate,
    context: AuthenticatedUser = Depends(
        require_any_permission("pos.view", "kitchen.use", "kitchen.manage", "branch.view")
    ),
    db: Session = Depends(get_db),
) -> dict:
    require_manager(context)
    branch_id = context_branch_id(context, db)
    table = db.scalar(
        select(models.DiningTable).where(
            models.DiningTable.id == table_id,
            models.DiningTable.branch_id == branch_id,
        )
    )
    if table is None:
        raise HTTPException(status_code=404, detail="Dining table not found.")
    updates = payload.model_dump(exclude_unset=True)
    if updates.get("area_id"):
        get_area(db, updates["area_id"], branch_id)
    for field, value in updates.items():
        setattr(table, field, value.strip() if field == "name" and value else value)
    db.add(table)
    db.commit()
    table = db.scalar(
        select(models.DiningTable)
        .where(models.DiningTable.id == table.id)
        .options(selectinload(models.DiningTable.area))
    )
    return serialize_table(table)


@router.get("/menu-categories")
def list_menu_categories(
    include_inactive: bool = Query(default=False),
    context: AuthenticatedUser = Depends(
        require_any_permission("menu.view", "menu.manage")
    ),
    db: Session = Depends(get_db),
) -> list[dict]:
    branch_id = context_branch_id(context, db)
    query = category_query(branch_id)
    if not include_inactive:
        query = query.where(models.MenuCategory.active.is_(True))
    categories = db.scalars(query).all()
    counts = dict(
        db.execute(
            select(models.MenuItem.category_id, func.count(models.MenuItem.id))
            .where(models.MenuItem.branch_id == branch_id)
            .group_by(models.MenuItem.category_id)
        ).all()
    )
    return [serialize_menu_category(category, counts.get(category.id, 0)) for category in categories]


@router.post("/menu-categories", status_code=201)
def create_menu_category(
    payload: schemas.MenuCategoryCreate,
    context: AuthenticatedUser = Depends(
        require_any_permission("menu.manage")
    ),
    db: Session = Depends(get_db),
) -> dict:
    require_menu_manager(context)
    branch_id = context_branch_id(context, db)
    code = normalize_code(payload.code or payload.name)
    duplicate = db.scalar(
        select(models.MenuCategory.id).where(
            models.MenuCategory.branch_id == branch_id,
            models.MenuCategory.code == code,
        )
    )
    if duplicate:
        raise HTTPException(status_code=409, detail="Menu category code already exists.")
    category = models.MenuCategory(
        branch_id=branch_id,
        name=payload.name.strip(),
        code=code,
        display_order=payload.display_order,
        active=payload.active,
    )
    db.add(category)
    db.commit()
    category = db.scalar(category_query(branch_id).where(models.MenuCategory.id == category.id))
    return serialize_menu_category(category)


@router.patch("/menu-categories/{category_id}")
def update_menu_category(
    category_id: str,
    payload: schemas.MenuCategoryUpdate,
    context: AuthenticatedUser = Depends(
        require_any_permission("menu.manage")
    ),
    db: Session = Depends(get_db),
) -> dict:
    require_menu_manager(context)
    branch_id = context_branch_id(context, db)
    category = get_menu_category(db, category_id, branch_id)
    updates = payload.model_dump(exclude_unset=True)
    if "code" in updates and updates["code"]:
        code = normalize_code(updates["code"])
        duplicate = db.scalar(
            select(models.MenuCategory.id).where(
                models.MenuCategory.branch_id == branch_id,
                models.MenuCategory.code == code,
                models.MenuCategory.id != category.id,
            )
        )
        if duplicate:
            raise HTTPException(status_code=409, detail="Menu category code already exists.")
        updates["code"] = code
    renamed_group = updates.get("name")
    for field, value in updates.items():
        if field == "name" and value:
            value = value.strip()
        setattr(category, field, value)
    if renamed_group:
        for item in db.scalars(
            select(models.MenuItem).where(models.MenuItem.category_id == category.id)
        ).all():
            item.category = renamed_group.strip()
            db.add(item)
    db.add(category)
    db.commit()
    category = db.scalar(category_query(branch_id).where(models.MenuCategory.id == category.id))
    item_count = db.scalar(
        select(func.count(models.MenuItem.id)).where(models.MenuItem.category_id == category.id)
    ) or 0
    return serialize_menu_category(category, item_count)


@router.delete("/menu-categories/{category_id}")
def delete_menu_category(
    category_id: str,
    context: AuthenticatedUser = Depends(
        require_any_permission("menu.manage")
    ),
    db: Session = Depends(get_db),
) -> dict:
    require_menu_manager(context)
    branch_id = context_branch_id(context, db)
    category = get_menu_category(db, category_id, branch_id)
    item_count = db.scalar(
        select(func.count(models.MenuItem.id)).where(models.MenuItem.category_id == category.id)
    ) or 0
    if item_count:
        category.active = False
        db.add(category)
        db.commit()
        return {"id": category.id, "mode": "archived"}
    db.delete(category)
    db.commit()
    return {"id": category.id, "mode": "deleted"}


@router.get("/menu-items")
def list_menu_items(
    include_inactive: bool = Query(default=False),
    context: AuthenticatedUser = Depends(
        require_any_permission("menu.view", "menu.manage")
    ),
    db: Session = Depends(get_db),
) -> list[dict]:
    branch_id = context_branch_id(context, db)
    query = menu_query(branch_id)
    if not include_inactive:
        query = query.where(models.MenuItem.active.is_(True))
    items = db.scalars(query).all()
    routes = {
        route.menu_item_id: route
        for route in db.scalars(
            select(models.KitchenMenuRoute)
            .where(models.KitchenMenuRoute.branch_id == branch_id)
            .options(selectinload(models.KitchenMenuRoute.station))
        ).all()
    }
    return [serialize_menu_item(item, routes.get(item.id)) for item in items]


@router.post("/menu-items/images/sign")
def sign_menu_item_image_upload(
    context: AuthenticatedUser = Depends(
        require_any_permission("menu.manage")
    ),
) -> dict:
    try:
        return create_menu_image_upload_signature()
    except MediaStorageUnavailable as exc:
        raise HTTPException(
            status_code=503,
            detail="Image storage is unavailable. Configure Cloudinary on the API server.",
        ) from exc


@router.post("/menu-items/images", status_code=201)
async def upload_menu_item_image(
    image: UploadFile = File(...),
    context: AuthenticatedUser = Depends(
        require_any_permission("menu.manage")
    ),
) -> dict:
    if image.content_type not in MENU_IMAGE_TYPES:
        raise HTTPException(
            status_code=415,
            detail="Only JPEG, PNG, and WebP menu images are supported.",
        )
    contents = await image.read(MAX_MENU_IMAGE_BYTES + 1)
    if len(contents) > MAX_MENU_IMAGE_BYTES:
        raise HTTPException(status_code=413, detail="Menu image must be 5 MB or smaller.")
    if not contents:
        raise HTTPException(status_code=422, detail="Menu image is empty.")

    try:
        image_url = await run_in_threadpool(upload_menu_image, contents)
        return {"image_url": image_url}
    except MediaStorageUnavailable as exc:
        raise HTTPException(
            status_code=503,
            detail="Image storage is unavailable. Configure Cloudinary on the API server.",
        ) from exc


@router.post("/menu-items", status_code=201)
def create_menu_item(
    payload: schemas.MenuItemCreate,
    context: AuthenticatedUser = Depends(
        require_any_permission("menu.manage")
    ),
    db: Session = Depends(get_db),
) -> dict:
    require_menu_manager(context)
    branch_id = context_branch_id(context, db)
    station = get_station(db, payload.station_id, branch_id) if payload.station_id else None
    if payload.category_id:
        category = get_menu_category(db, payload.category_id, branch_id)
        if not category.active:
            raise HTTPException(status_code=409, detail="Menu category is inactive.")
    elif payload.category:
        category = ensure_legacy_menu_group(db, branch_id, payload.category)
    else:
        raise HTTPException(status_code=422, detail="Menu category is required.")
    item = models.MenuItem(
        branch_id=branch_id,
        name=payload.name.strip(),
        category_id=category.id,
        category=category.name,
        selling_price=payload.selling_price,
        image_url=normalize_image_url(payload.image_url),
        active=payload.active,
    )
    db.add(item)
    db.flush()
    route = None
    if station:
        route = models.KitchenMenuRoute(
            branch_id=branch_id,
            menu_item_id=item.id,
            station_id=station.id,
            prep_time_minutes=payload.prep_time_minutes,
        )
        db.add(route)
    db.commit()
    if route:
        route.station = station
    item.menu_category = category
    return serialize_menu_item(item, route)


@router.patch("/menu-items/{menu_item_id}")
def update_menu_item(
    menu_item_id: str,
    payload: schemas.MenuItemUpdate,
    context: AuthenticatedUser = Depends(
        require_any_permission("menu.manage")
    ),
    db: Session = Depends(get_db),
) -> dict:
    require_menu_manager(context)
    branch_id = context_branch_id(context, db)
    item = db.scalar(menu_query(branch_id).where(models.MenuItem.id == menu_item_id))
    if item is None:
        raise HTTPException(status_code=404, detail="Menu item not found.")
    updates = payload.model_dump(exclude_unset=True)
    resulting_active = updates.get("active", item.active)
    category = item.menu_category
    if "category_id" in updates and updates["category_id"]:
        category = get_menu_category(db, updates["category_id"], branch_id)
    elif "category" in updates and updates["category"]:
        category = ensure_legacy_menu_group(db, branch_id, updates["category"])

    if resulting_active and (
        category is None
        or not category.active
    ):
        raise HTTPException(
            status_code=409,
            detail="Select an active menu category before selling this item.",
        )

    for field in ("name", "selling_price", "active"):
        if field in updates:
            value = updates[field]
            setattr(item, field, value.strip() if field == "name" else value)
    if category and (
        ("category_id" in updates and updates["category_id"])
        or ("category" in updates and updates["category"])
    ):
        item.category_id = category.id
        item.category = category.name
        item.menu_category = category
    if "image_url" in updates:
        item.image_url = normalize_image_url(updates["image_url"])

    route = db.scalar(
        select(models.KitchenMenuRoute)
        .where(
            models.KitchenMenuRoute.branch_id == branch_id,
            models.KitchenMenuRoute.menu_item_id == item.id,
        )
        .options(selectinload(models.KitchenMenuRoute.station))
    )
    if "station_id" in updates:
        station_id = updates["station_id"]
        if station_id:
            station = get_station(db, station_id, branch_id)
            if route is None:
                route = models.KitchenMenuRoute(
                    branch_id=branch_id,
                    menu_item_id=item.id,
                    station_id=station.id,
                )
            route.station_id = station.id
            route.station = station
            route.active = True
            db.add(route)
        elif route:
            route.active = False
    if route and "prep_time_minutes" in updates:
        route.prep_time_minutes = updates["prep_time_minutes"]
        db.add(route)

    db.add(item)
    db.commit()
    return serialize_menu_item(item, route)


@router.delete("/menu-items/{menu_item_id}")
def delete_menu_item(
    menu_item_id: str,
    context: AuthenticatedUser = Depends(
        require_any_permission("menu.manage")
    ),
    db: Session = Depends(get_db),
) -> dict:
    require_menu_manager(context)
    branch_id = context_branch_id(context, db)
    item = db.scalar(menu_query(branch_id).where(models.MenuItem.id == menu_item_id))
    if item is None:
        raise HTTPException(status_code=404, detail="Menu item not found.")
    audit_before = {"name": item.name, "active": item.active}

    recipes = db.scalars(
        select(models.Recipe).where(
            models.Recipe.branch_id == branch_id,
            models.Recipe.menu_item_id == item.id,
        )
    ).all()
    ticket_items = db.scalars(
        select(models.KitchenTicketItem)
        .join(
            models.KitchenTicket,
            models.KitchenTicket.id == models.KitchenTicketItem.ticket_id,
        )
        .where(
            models.KitchenTicket.branch_id == branch_id,
            models.KitchenTicketItem.menu_item_id == item.id,
        )
    ).all()
    pos_order_items = db.scalars(
        select(models.PosOrderItem).where(
            models.PosOrderItem.menu_item_id == item.id,
        )
    ).all()
    routes = db.scalars(
        select(models.KitchenMenuRoute).where(
            models.KitchenMenuRoute.branch_id == branch_id,
            models.KitchenMenuRoute.menu_item_id == item.id,
        )
    ).all()

    # Order lines are immutable snapshots: their name, quantity, price and note
    # remain readable after the catalog item itself is removed.
    for ticket_item in ticket_items:
        ticket_item.menu_item_id = None
        db.add(ticket_item)
    for pos_order_item in pos_order_items:
        pos_order_item.menu_item_id = None
        db.add(pos_order_item)
    for route in routes:
        db.delete(route)
    for recipe in recipes:
        db.delete(recipe)
    db.flush()
    db.delete(item)

    db.add(
        models.AuditLog(
            branch_id=branch_id,
            actor=context.user.full_name,
            action="deleted",
            entity_type="menu_item",
            entity_id=menu_item_id,
            before=audit_before,
            after=None,
        )
    )
    db.commit()
    return {
        "id": menu_item_id,
        "mode": "deleted",
        "deleted_recipes": len(recipes),
        "detached_order_lines": len(ticket_items),
    }
