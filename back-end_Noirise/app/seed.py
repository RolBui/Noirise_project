import os
from datetime import datetime, timedelta

from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app import models
from app.core.auth import hash_password, normalize_email
from app.core.config import settings
from app.table_service import default_table_dimensions, ensure_floor_plan


ROOT_ADMIN_EMAIL = settings.root_admin_email


def _required_seed_password(name: str) -> str:
    password = os.getenv(name, "").strip()
    if len(password) < 8:
        raise RuntimeError(
            f"{name} must be set in the ignored backend .env file and contain at least 8 characters."
        )
    return password


STANDARD_UNITS = [
    {
        "key": "g",
        "name": "Gram",
        "symbol": "g",
        "dimension": "mass",
        "ratio_to_dimension_base": 1,
    },
    {
        "key": "kg",
        "name": "Kilogram",
        "symbol": "kg",
        "dimension": "mass",
        "ratio_to_dimension_base": 1000,
    },
    {
        "key": "ton",
        "name": "Tấn",
        "symbol": "tấn",
        "dimension": "mass",
        "ratio_to_dimension_base": 1_000_000,
    },
    {
        "key": "ml",
        "name": "Mililít",
        "symbol": "ml",
        "dimension": "volume",
        "ratio_to_dimension_base": 1,
    },
    {
        "key": "l",
        "name": "Lít",
        "symbol": "l",
        "dimension": "volume",
        "ratio_to_dimension_base": 1000,
    },
    {
        "key": "pcs",
        "name": "Cái",
        "symbol": "cái",
        "dimension": "count",
        "ratio_to_dimension_base": 1,
    },
    {
        "key": "box",
        "name": "Hộp",
        "symbol": "hộp",
        "dimension": "pack",
        "ratio_to_dimension_base": 1,
    },
    {
        "key": "carton",
        "name": "Thùng",
        "symbol": "thùng",
        "dimension": "pack",
        "ratio_to_dimension_base": 1,
    },
    {
        "key": "bottle",
        "name": "Chai",
        "symbol": "chai",
        "dimension": "pack",
        "ratio_to_dimension_base": 1,
    },
    {
        "key": "can",
        "name": "Can",
        "symbol": "can",
        "dimension": "pack",
        "ratio_to_dimension_base": 1,
    },
    {
        "key": "bag",
        "name": "Bao",
        "symbol": "bao",
        "dimension": "pack",
        "ratio_to_dimension_base": 1,
    },
    {
        "key": "packet",
        "name": "Gói",
        "symbol": "gói",
        "dimension": "pack",
        "ratio_to_dimension_base": 1,
    },
    {
        "key": "tray",
        "name": "Khay",
        "symbol": "khay",
        "dimension": "pack",
        "ratio_to_dimension_base": 1,
    },
]


def ensure_reference_units(db: Session) -> dict[str, models.Unit]:
    existing_units = {
        unit.symbol: unit for unit in db.scalars(select(models.Unit)).all()
    }
    units_by_key: dict[str, models.Unit] = {}

    for spec in STANDARD_UNITS:
        unit = existing_units.get(spec["symbol"])
        if unit is None:
            unit = models.Unit(
                name=spec["name"],
                symbol=spec["symbol"],
                dimension=spec["dimension"],
                ratio_to_dimension_base=spec["ratio_to_dimension_base"],
            )
            db.add(unit)
            db.flush()
        else:
            unit.name = spec["name"]
            unit.dimension = spec["dimension"]
            unit.ratio_to_dimension_base = spec["ratio_to_dimension_base"]
            db.add(unit)
        units_by_key[spec["key"]] = unit

    db.flush()
    return units_by_key


def ensure_user(
    db: Session,
    *,
    email: str,
    full_name: str,
    account_type: str,
    password: str,
) -> models.User:
    normalized_email = normalize_email(email)
    user = db.scalar(select(models.User).where(models.User.email == normalized_email))
    if user is None:
        user = models.User(
            email=normalized_email,
            full_name=full_name,
            account_type=account_type,
            password_hash=hash_password(password),
            status="active",
        )
        db.add(user)
        db.flush()
    else:
        user.full_name = full_name
        user.account_type = account_type
        user.status = "active"
        if not user.password_hash.startswith("pbkdf2_sha256$"):
            user.password_hash = hash_password(password)
        db.add(user)
    return user


def ensure_restaurant_membership(
    db: Session,
    *,
    user: models.User,
    branch: models.Branch,
    role: str,
) -> None:
    membership = db.scalar(
        select(models.RestaurantMembership).where(
            models.RestaurantMembership.user_id == user.id,
            models.RestaurantMembership.branch_id == branch.id,
        )
    )
    if membership is None:
        membership = models.RestaurantMembership(
            user_id=user.id,
            branch_id=branch.id,
            role=role,
            status="active",
        )
    else:
        membership.role = role
        membership.status = "active"
    db.add(membership)


def ensure_demo_auth(
    db: Session,
    *,
    branch: models.Branch | None = None,
) -> None:
    branch = branch or db.scalar(select(models.Branch).order_by(models.Branch.name))
    if branch is None:
        return

    demo_password = _required_seed_password("SEED_DEMO_PASSWORD")
    root_admin_password = _required_seed_password("SEED_ROOT_ADMIN_PASSWORD")

    internal_users = [
        ("manager@noirise.local", "Minh Tran", "branch_manager"),
        ("warehouse@noirise.local", "Nguyen A", "warehouse_manager"),
        ("purchasing@noirise.local", "Le Thu Mua", "warehouse_manager"),
        ("chef@noirise.local", "Bếp trưởng Long", "head_chef"),
        ("cook@noirise.local", "Bếp nóng An", "kitchen_staff"),
        ("expo@noirise.local", "Expo Hoa", "kitchen_staff"),
        ("cashier@noirise.local", "Thu ngân Mai", "cashier"),
    ]
    for email, full_name, role in internal_users:
        user = ensure_user(
            db,
            email=email,
            full_name=full_name,
            account_type="internal",
            password=demo_password,
        )
        ensure_restaurant_membership(db, user=user, branch=branch, role=role)

    root_admin = ensure_user(
        db,
        email=ROOT_ADMIN_EMAIL,
        full_name="Chu nha hang",
        account_type="internal",
        password=root_admin_password,
    )
    root_admin.password_hash = hash_password(root_admin_password)
    ensure_restaurant_membership(db, user=root_admin, branch=branch, role="admin")

def ensure_kitchen_stations(
    db: Session, branch: models.Branch
) -> dict[str, models.KitchenStation]:
    specs = [
        ("grill", "Trạm nướng", "production", 10),
        ("hot-kitchen", "Bếp nóng", "production", 20),
        ("cold-kitchen", "Bếp lạnh", "production", 30),
        ("bar", "Quầy bar", "beverage", 40),
        ("expo", "Expo", "expo", 50),
    ]
    existing = {
        station.code: station
        for station in db.scalars(
            select(models.KitchenStation).where(
                models.KitchenStation.branch_id == branch.id
            )
        ).all()
    }
    stations: dict[str, models.KitchenStation] = {}
    for code, name, station_type, display_order in specs:
        station = existing.get(code)
        if station is None:
            station = models.KitchenStation(
                branch_id=branch.id,
                code=code,
                name=name,
                station_type=station_type,
                display_order=display_order,
            )
            db.add(station)
            db.flush()
        stations[code] = station
    return stations


def ensure_demo_menu_categories(
    db: Session,
    branch: models.Branch,
) -> dict[str, models.MenuCategory]:
    existing = {
        category.code: category
        for category in db.scalars(
            select(models.MenuCategory).where(models.MenuCategory.branch_id == branch.id)
        ).all()
    }
    categories: dict[str, models.MenuCategory] = {}
    category_specs = [
        ("starter", "Khai vị", "starter", 10),
        ("main", "Món chính", "main", 20),
        ("grilled", "Món nướng", "grilled", 30),
        ("dessert", "Tráng miệng", "dessert", 40),
        ("soft-drink", "Nước ngọt", "soft-drink", 50),
        ("coffee-tea", "Cà phê & trà", "coffee-tea", 60),
        ("beer-wine", "Bia & rượu", "beer-wine", 70),
        ("cocktail", "Cocktail", "cocktail", 80),
    ]
    for key, name, code, order in category_specs:
        category = existing.get(code)
        if category is None:
            category = models.MenuCategory(
                branch_id=branch.id,
                name=name,
                code=code,
                display_order=order,
            )
            db.add(category)
            db.flush()
        categories[key] = category
    return categories


def ensure_demo_pos_menu(
    db: Session,
    branch: models.Branch,
    stations: dict[str, models.KitchenStation],
) -> None:
    categories = ensure_demo_menu_categories(db, branch)
    existing_count = db.scalar(
        select(func.count(models.MenuItem.id)).where(
            models.MenuItem.branch_id == branch.id
        )
    ) or 0
    if existing_count:
        return

    specs = [
        ("Bò ribeye áp chảo", "main", 390000, "grill", 15),
        ("Cá hồi sốt chanh dây", "main", 285000, "hot-kitchen", 14),
        ("Salad Caesar gà", "starter", 155000, "cold-kitchen", 8),
        ("Mì Ý hải sản", "main", 245000, "hot-kitchen", 13),
        ("Súp bí đỏ", "starter", 95000, "hot-kitchen", 7),
        ("Mojito bạc hà", "cocktail", 89000, "bar", 5),
    ]
    for name, category_key, price, station_code, prep_minutes in specs:
        category = categories[category_key]
        menu_item = models.MenuItem(
            branch_id=branch.id,
            name=name,
            category_id=category.id,
            category=category.name,
            selling_price=price,
        )
        db.add(menu_item)
        db.flush()
        db.add(
            models.KitchenMenuRoute(
                branch_id=branch.id,
                menu_item_id=menu_item.id,
                station_id=stations[station_code].id,
                prep_time_minutes=prep_minutes,
            )
        )


def ensure_demo_dining_layout(db: Session, branch: models.Branch) -> None:
    existing_count = db.scalar(
        select(func.count(models.DiningTable.id)).where(
            models.DiningTable.branch_id == branch.id
        )
    ) or 0
    if existing_count:
        return

    main_area = models.DiningArea(
        branch_id=branch.id,
        name="Khu vực chính",
        code="main",
        display_order=10,
    )
    bar_area = models.DiningArea(
        branch_id=branch.id,
        name="Quầy bar",
        code="bar",
        display_order=20,
    )
    db.add_all([main_area, bar_area])
    db.flush()
    ensure_floor_plan(db, main_area)
    ensure_floor_plan(db, bar_area)
    specs = [
        (main_area.id, "T01", "Bàn 01", 2, "available", 10, "rectangle", 100.0, 110.0),
        (main_area.id, "T04", "Bàn 04", 4, "occupied", 20, "rectangle", 320.0, 110.0),
        (main_area.id, "T08", "Bàn 08", 3, "reserved", 30, "circle", 560.0, 110.0),
        (main_area.id, "T12", "Bàn 12", 6, "occupied", 40, "rectangle", 100.0, 320.0),
        (bar_area.id, "BAR", "Quầy bar", 1, "available", 10, "rectangle", 140.0, 140.0),
    ]
    tables = []
    for area_id, code, name, capacity, status, display_order, shape, pos_x, pos_y in specs:
        width, height = default_table_dimensions(shape, capacity)
        tables.append(
            models.DiningTable(
                branch_id=branch.id,
                area_id=area_id,
                code=code.lower(),
                name=name,
                capacity=capacity,
                status=status,
                display_order=display_order,
                shape=shape,
                position_x=pos_x,
                position_y=pos_y,
                width=width,
                height=height,
                rotation=0.0,
                cleaning_required=False,
            )
        )
    db.add_all(tables)


def seed_demo_data(db: Session, force: bool = False) -> None:
    has_branch = db.scalar(select(models.Branch.id).limit(1))
    if has_branch and not force:
        ensure_reference_units(db)
        ensure_demo_auth(db)
        branch = db.get(models.Branch, has_branch)
        kitchen_stations = ensure_kitchen_stations(db, branch) if branch else {}
        if branch:
            ensure_demo_dining_layout(db, branch)
        db.commit()
        ingredient_count = db.scalar(select(func.count(models.Ingredient.id))) or 0
        if ingredient_count:
            if branch:
                ensure_demo_pos_menu(db, branch, kitchen_stations)
                db.commit()
            return
        force = True

    if force:
        for table in [
            models.DiningTable,
            models.DiningArea,
            models.KitchenTicketEvent,
            models.KitchenTicketItem,
            models.KitchenTicket,
            models.KitchenMenuRoute,
            models.KitchenStation,
            models.AuthSession,
            models.SupplierUser,
            models.RestaurantMembership,
            models.User,
            models.AuditLog,
            models.InventoryMovement,
            models.WasteRecord,
            models.RecipeIngredient,
            models.Recipe,
            models.MenuItem,
            models.MenuCategory,
            models.FoodCostAlert,
            models.StockCountLine,
            models.StockCountSession,
            models.PurchaseOrderLine,
            models.PurchaseOrder,
            models.StockDocumentLine,
            models.StockDocument,
            models.StockBalance,
            models.SupplierPriceHistory,
            models.SupplierIngredient,
            models.IngredientWarehouseSetting,
            models.IngredientUnitConversion,
            models.InventoryLot,
            models.Ingredient,
            models.StorageLocation,
            models.Warehouse,
            models.Supplier,
            models.Unit,
            models.Branch,
        ]:
            db.execute(delete(table))
        db.commit()

    branch = models.Branch(name="Chi nhánh Quận 1", code="district-1")
    db.add(branch)
    db.flush()

    kitchen_stations = ensure_kitchen_stations(db, branch)
    ensure_demo_dining_layout(db, branch)

    warehouse = models.Warehouse(
        branch_id=branch.id,
        name="Kho chinh",
        code="district-1-main",
        kind="store",
    )
    db.add(warehouse)
    db.flush()
    default_location = models.StorageLocation(
        warehouse_id=warehouse.id,
        name="Mac dinh",
        code="DEFAULT",
    )
    db.add(default_location)
    db.flush()

    units = ensure_reference_units(db)
    ensure_demo_auth(db, branch=branch)

    ingredients = {
        "beef": models.Ingredient(
            branch_id=branch.id,
            unit_id=units["kg"].id,
            sku="BEEF-RIBEYE",
            name="Thăn ngoại bò",
            category="Thịt",
            current_stock=22.8,
            minimum_stock=18,
            latest_unit_cost=420000,
        ),
        "salmon": models.Ingredient(
            branch_id=branch.id,
            unit_id=units["kg"].id,
            sku="SALMON-FILLET",
            name="Cá hồi phi lê",
            category="Hải sản",
            current_stock=9.4,
            minimum_stock=12,
            latest_unit_cost=310000,
        ),
        "cream": models.Ingredient(
            branch_id=branch.id,
            unit_id=units["l"].id,
            sku="CREAM-WHIP",
            name="Kem whipping",
            category="Sữa",
            current_stock=7.5,
            minimum_stock=6,
            latest_unit_cost=95000,
        ),
        "romaine": models.Ingredient(
            branch_id=branch.id,
            unit_id=units["kg"].id,
            sku="VEG-ROMAINE",
            name="Rau romaine",
            category="Rau",
            current_stock=4.2,
            minimum_stock=5,
            latest_unit_cost=68000,
        ),
        "pasta": models.Ingredient(
            branch_id=branch.id,
            unit_id=units["kg"].id,
            sku="PASTA-DRY",
            name="Mì Ý khô",
            category="Khô",
            current_stock=18,
            minimum_stock=10,
            latest_unit_cost=78000,
        ),
        "mint": models.Ingredient(
            branch_id=branch.id,
            unit_id=units["kg"].id,
            sku="HERB-MINT",
            name="Bạc hà",
            category="Rau",
            current_stock=1.4,
            minimum_stock=2,
            latest_unit_cost=120000,
        ),
    }
    db.add_all(ingredients.values())
    db.flush()

    for ingredient in ingredients.values():
        db.add(
            models.StockBalance(
                branch_id=branch.id,
                warehouse_id=warehouse.id,
                location_id=default_location.id,
                ingredient_id=ingredient.id,
                quantity=ingredient.current_stock,
                average_unit_cost=ingredient.latest_unit_cost,
            )
        )
        db.add(
            models.IngredientWarehouseSetting(
                branch_id=branch.id,
                warehouse_id=warehouse.id,
                ingredient_id=ingredient.id,
                default_location_id=default_location.id,
                min_qty=ingredient.minimum_stock,
                target_qty=max(ingredient.minimum_stock * 2, ingredient.current_stock),
                max_qty=max(ingredient.minimum_stock * 3, ingredient.current_stock * 1.4),
                reorder_point=ingredient.minimum_stock,
            )
        )

    menu_categories = ensure_demo_menu_categories(db, branch)
    menu_items = {
        "ribeye": models.MenuItem(
            branch_id=branch.id,
            category_id=menu_categories["main"].id,
            name="Bò ribeye áp chảo",
            category=menu_categories["main"].name,
            selling_price=390000,
        ),
        "salmon": models.MenuItem(
            branch_id=branch.id,
            category_id=menu_categories["main"].id,
            name="Cá hồi sốt chanh dây",
            category=menu_categories["main"].name,
            selling_price=285000,
        ),
        "caesar": models.MenuItem(
            branch_id=branch.id,
            category_id=menu_categories["starter"].id,
            name="Salad Caesar gà",
            category=menu_categories["starter"].name,
            selling_price=155000,
        ),
        "pasta": models.MenuItem(
            branch_id=branch.id,
            category_id=menu_categories["main"].id,
            name="Mì Ý hải sản",
            category=menu_categories["main"].name,
            selling_price=245000,
        ),
        "mojito": models.MenuItem(
            branch_id=branch.id,
            category_id=menu_categories["cocktail"].id,
            name="Mojito bạc hà",
            category=menu_categories["cocktail"].name,
            selling_price=89000,
        ),
    }
    db.add_all(menu_items.values())
    db.flush()

    station_routes = {
        "ribeye": "grill",
        "salmon": "hot-kitchen",
        "caesar": "cold-kitchen",
        "pasta": "hot-kitchen",
        "mojito": "bar",
    }
    for menu_key, station_code in station_routes.items():
        db.add(
            models.KitchenMenuRoute(
                branch_id=branch.id,
                menu_item_id=menu_items[menu_key].id,
                station_id=kitchen_stations[station_code].id,
                prep_time_minutes=12 if station_code != "bar" else 5,
            )
        )

    recipes = [
        (
            models.Recipe(
                branch_id=branch.id,
                menu_item_id=menu_items["ribeye"].id,
                target_food_cost_percent=30,
            ),
            [("beef", 0.28), ("cream", 0.05)],
        ),
        (
            models.Recipe(
                branch_id=branch.id,
                menu_item_id=menu_items["salmon"].id,
                target_food_cost_percent=32,
            ),
            [("salmon", 0.22), ("cream", 0.04)],
        ),
        (
            models.Recipe(
                branch_id=branch.id,
                menu_item_id=menu_items["caesar"].id,
                target_food_cost_percent=28,
            ),
            [("romaine", 0.18), ("cream", 0.03)],
        ),
        (
            models.Recipe(
                branch_id=branch.id,
                menu_item_id=menu_items["pasta"].id,
                target_food_cost_percent=30,
            ),
            [("pasta", 0.16), ("salmon", 0.12), ("cream", 0.04)],
        ),
        (
            models.Recipe(
                branch_id=branch.id,
                menu_item_id=menu_items["mojito"].id,
                target_food_cost_percent=22,
            ),
            [("mint", 0.02)],
        ),
    ]

    for recipe, lines in recipes:
        db.add(recipe)
        db.flush()
        for ingredient_key, quantity in lines:
            db.add(
                models.RecipeIngredient(
                    recipe_id=recipe.id,
                    ingredient_id=ingredients[ingredient_key].id,
                    quantity=quantity,
                )
            )

    demo_tickets = [
        (
            "KDS-00001",
            "POS-DEMO-001",
            "Bàn 12",
            8,
            [
                ("ribeye", "grill", 2, "Một phần chín vừa"),
                ("caesar", "cold-kitchen", 1, None),
            ],
        ),
        (
            "KDS-00002",
            "POS-DEMO-002",
            "Bàn 04",
            4,
            [("salmon", "hot-kitchen", 1, "Không hành")],
        ),
        (
            "KDS-00003",
            "POS-DEMO-003",
            "Quầy bar",
            11,
            [("mojito", "bar", 3, None)],
        ),
    ]
    for ticket_no, source_order_id, table_name, elapsed, lines in demo_tickets:
        ticket = models.KitchenTicket(
            branch_id=branch.id,
            ticket_no=ticket_no,
            source_order_id=source_order_id,
            table_name=table_name,
            opened_at=datetime.utcnow() - timedelta(minutes=elapsed),
            created_by="POS demo",
        )
        db.add(ticket)
        db.flush()
        for menu_key, station_code, quantity, note in lines:
            item = models.KitchenTicketItem(
                ticket_id=ticket.id,
                menu_item_id=menu_items[menu_key].id,
                station_id=kitchen_stations[station_code].id,
                item_name=menu_items[menu_key].name,
                quantity=quantity,
                note=note,
            )
            db.add(item)
        db.add(
            models.KitchenTicketEvent(
                ticket_id=ticket.id,
                event_type="ticket_created",
                actor="POS demo",
            )
        )

    movements = [
        ("purchase", "beef", 15, 420000, "Nhập hàng đầu tuần", "PO-1001"),
        ("purchase", "salmon", 10, 310000, "Nhập hải sản", "PO-1002"),
        ("usage", "beef", 2.4, 420000, "Prep line Grill", "PREP-2101"),
        ("waste", "romaine", 0.8, 68000, "Sơ chế rau", "WST-3001"),
    ]
    for movement_type, ingredient_key, quantity, unit_cost, reason, code in movements:
        document_type = {
            "purchase": "receipt",
            "usage": "issue",
            "waste": "waste",
            "adjustment": "adjustment",
        }[movement_type]
        document = models.StockDocument(
            branch_id=branch.id,
            warehouse_id=warehouse.id,
            document_no=code,
            document_type=document_type,
            status="posted",
            reason=reason,
            posted_by="seed",
        )
        db.add(document)
        db.flush()
        db.add(
            models.StockDocumentLine(
                document_id=document.id,
                ingredient_id=ingredients[ingredient_key].id,
                quantity=quantity,
                unit_cost=unit_cost,
                total_cost=quantity * unit_cost,
            )
        )
        db.add(
            models.InventoryMovement(
                branch_id=branch.id,
                ingredient_id=ingredients[ingredient_key].id,
                movement_type=movement_type,
                quantity=quantity,
                unit_cost=unit_cost,
                total_cost=quantity * unit_cost,
                reason=reason,
                reference_code=code,
            )
        )

    waste_records = [
        ("romaine", 0.8, 68000, "Sơ chế", "Bếp lạnh", "Loại bỏ lá dập"),
        ("beef", 0.35, 420000, "Sai định lượng", "Grill", "Cắt portion quá chuẩn"),
        ("salmon", 0.25, 310000, "Làm lại món", "Bếp nóng", "Khách đổi yêu cầu"),
    ]
    for ingredient_key, quantity, unit_cost, reason, station, note in waste_records:
        db.add(
            models.WasteRecord(
                branch_id=branch.id,
                ingredient_id=ingredients[ingredient_key].id,
                quantity=quantity,
                unit_cost=unit_cost,
                total_cost=quantity * unit_cost,
                reason=reason,
                station=station,
                note=note,
            )
        )

    alerts = [
        models.FoodCostAlert(
            branch_id=branch.id,
            severity="critical",
            title="Bò ribeye vượt mục tiêu food cost",
            description="Food cost hiện tại cao hơn mục tiêu do định lượng thực tế tăng.",
            cost_impact=980000,
            action="Kiểm tra định lượng",
        ),
        models.FoodCostAlert(
            branch_id=branch.id,
            severity="warning",
            title="Cá hồi sắp dưới tồn tối thiểu",
            description="Tồn hiện tại thấp hơn định mức an toàn cho cuối tuần.",
            cost_impact=310000,
            action="Tạo phiếu mua hàng",
        ),
        models.FoodCostAlert(
            branch_id=branch.id,
            severity="warning",
            title="Hao hụt rau romaine tăng",
            description="Hao hụt sơ chế cao hơn baseline tuần trước.",
            cost_impact=210000,
            action="Xem phiếu waste",
        ),
    ]
    db.add_all(alerts)
    db.commit()
