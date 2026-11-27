from collections.abc import Generator
from datetime import datetime
from uuid import uuid4

from sqlalchemy import create_engine, inspect, text
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.core.config import settings


class Base(DeclarativeBase):
    pass


connect_args = (
    {"check_same_thread": False}
    if settings.database_url.startswith("sqlite")
    else {}
)

engine = create_engine(settings.database_url, connect_args=connect_args)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)


def init_db() -> None:
    from app import models  # noqa: F401

    if settings.auto_create_tables:
        Base.metadata.create_all(bind=engine)
        _backfill_ingredient_categories()
        _upgrade_pos_table_schema()
        _upgrade_menu_category_schema()
        _upgrade_sqlite_demo_schema()
        _upgrade_purchase_order_line_schema()
        _upgrade_stock_document_export_schema()
        _upgrade_supplier_package_schema()
        _upgrade_waste_record_schema()


def _upgrade_stock_document_export_schema() -> None:
    """Keep local databases compatible with internal and external issue details."""
    with engine.begin() as connection:
        inspector = inspect(connection)
        tables = set(inspector.get_table_names())
        if "stock_documents" not in tables:
            return
        columns = {column["name"] for column in inspector.get_columns("stock_documents")}

        def add_column(column: str, ddl: str) -> None:
            if column not in columns:
                connection.execute(text(f"ALTER TABLE stock_documents ADD COLUMN {column} {ddl}"))
                columns.add(column)

        add_column("issue_scope", "VARCHAR(20)")
        add_column("recipient_name", "VARCHAR(160)")
        add_column("recipient_phone", "VARCHAR(40)")
        add_column("destination_address", "VARCHAR(255)")
        add_column("delivery_at", "TIMESTAMP")
        add_column("supplier_id", "VARCHAR(36)")

        if "stock_document_lines" in tables:
            line_columns = {
                column["name"] for column in inspector.get_columns("stock_document_lines")
            }
            if "supplier_ingredient_id" not in line_columns:
                connection.execute(text("ALTER TABLE stock_document_lines ADD COLUMN supplier_ingredient_id VARCHAR(36)"))


def _upgrade_supplier_package_schema() -> None:
    """Add supplier package metadata without destroying existing local data."""
    with engine.begin() as connection:
        inspector = inspect(connection)
        if "supplier_ingredients" not in set(inspector.get_table_names()):
            return
        columns = {column["name"] for column in inspector.get_columns("supplier_ingredients")}
        additions = {
            "inner_unit_id": "VARCHAR(36)",
            "units_per_purchase": "REAL DEFAULT 1",
            "base_quantity_per_inner": "REAL DEFAULT 1",
            "package_label": "VARCHAR(160)",
        }
        for column, ddl in additions.items():
            if column not in columns:
                connection.execute(text(f"ALTER TABLE supplier_ingredients ADD COLUMN {column} {ddl}"))


def _upgrade_waste_record_schema() -> None:
    """Keep local databases warehouse-scoped for direct waste records."""
    with engine.begin() as connection:
        inspector = inspect(connection)
        tables = set(inspector.get_table_names())
        if "waste_records" not in tables:
            return
        columns = {column["name"] for column in inspector.get_columns("waste_records")}
        if "warehouse_id" not in columns:
            connection.execute(
                text("ALTER TABLE waste_records ADD COLUMN warehouse_id VARCHAR(36)")
            )


def _backfill_ingredient_categories() -> None:
    """Create branch category records for legacy ingredient category strings."""
    with engine.begin() as connection:
        inspector = inspect(connection)
        tables = set(inspector.get_table_names())
        if "ingredients" not in tables or "ingredient_categories" not in tables:
            return
        rows = connection.execute(
            text(
                "SELECT DISTINCT branch_id, category FROM ingredients "
                "WHERE category IS NOT NULL AND TRIM(category) <> ''"
            )
        ).mappings()
        for row in rows:
            exists = connection.execute(
                text(
                    "SELECT 1 FROM ingredient_categories "
                    "WHERE branch_id=:branch_id AND LOWER(name)=LOWER(:name) LIMIT 1"
                ),
                {"branch_id": row["branch_id"], "name": row["category"].strip()},
            ).first()
            if exists is None:
                connection.execute(
                    text(
                        "INSERT INTO ingredient_categories "
                        "(id, branch_id, name, active, created_at) "
                        "VALUES (:id, :branch_id, :name, true, :created_at)"
                    ),
                    {
                        "id": str(uuid4()),
                        "branch_id": row["branch_id"],
                        "name": row["category"].strip(),
                        "created_at": datetime.utcnow(),
                    },
                )


def _upgrade_pos_table_schema() -> None:
    """Keep existing local databases compatible with POS table operations."""
    with engine.begin() as connection:
        inspector = inspect(connection)
        tables = set(inspector.get_table_names())
        columns = {
            table: {column["name"] for column in inspector.get_columns(table)}
            for table in tables
        }

        def add_column(table: str, column: str, ddl: str) -> None:
            if table in tables and column not in columns.get(table, set()):
                connection.execute(text(f"ALTER TABLE {table} ADD COLUMN {column} {ddl}"))
                columns.setdefault(table, set()).add(column)

        add_column("dining_tables", "table_type", "VARCHAR(40) DEFAULT 'permanent'")
        add_column("dining_tables", "service_active", "BOOLEAN DEFAULT true")
        add_column("dining_tables", "temporary_expires_at", "TIMESTAMP")
        add_column("pos_orders", "table_session_id", "VARCHAR(36)")
        add_column("kitchen_tickets", "table_id", "VARCHAR(36)")
        add_column("kitchen_tickets", "table_session_id", "VARCHAR(36)")
        add_column("kitchen_ticket_items", "unit_price", "REAL DEFAULT 0")

        if "dining_tables" in tables:
            connection.execute(
                text("UPDATE dining_tables SET table_type='permanent' WHERE table_type IS NULL")
            )
            connection.execute(
                text("UPDATE dining_tables SET service_active=true WHERE service_active IS NULL")
            )


def _upgrade_menu_category_schema() -> None:
    """Flatten legacy menu taxonomy and backfill one category per menu item."""
    with engine.begin() as connection:
        inspector = inspect(connection)
        tables = set(inspector.get_table_names())
        if "menu_items" not in tables or "menu_categories" not in tables:
            return

        columns = {column["name"] for column in inspector.get_columns("menu_items")}
        if "category_id" not in columns:
            connection.execute(
                text("ALTER TABLE menu_items ADD COLUMN category_id VARCHAR(36)")
            )

        category_columns = {
            column["name"] for column in inspector.get_columns("menu_categories")
        }
        if "parent_id" in category_columns:
            parent_rows = connection.execute(
                text(
                    "SELECT id, active FROM menu_categories "
                    "WHERE parent_id IS NULL AND id IN "
                    "(SELECT DISTINCT parent_id FROM menu_categories WHERE parent_id IS NOT NULL)"
                )
            ).mappings().all()
            for parent in parent_rows:
                if not parent["active"]:
                    connection.execute(
                        text("UPDATE menu_categories SET active=false WHERE parent_id=:parent_id"),
                        {"parent_id": parent["id"]},
                    )
            connection.execute(
                text("UPDATE menu_categories SET parent_id=NULL WHERE parent_id IS NOT NULL")
            )
            for parent in parent_rows:
                referenced = connection.execute(
                    text("SELECT 1 FROM menu_items WHERE category_id=:id LIMIT 1"),
                    {"id": parent["id"]},
                ).first()
                if not referenced:
                    connection.execute(
                        text("DELETE FROM menu_categories WHERE id=:id"),
                        {"id": parent["id"]},
                    )

        rows = connection.execute(
            text("SELECT id, branch_id, category FROM menu_items WHERE category_id IS NULL")
        ).mappings().all()
        category_rows = connection.execute(
            text("SELECT id, branch_id, name, code FROM menu_categories")
        ).mappings().all()
        categories = {
            (row["branch_id"], row["name"].strip().lower()): row["id"]
            for row in category_rows
        }
        used_codes = {
            (row["branch_id"], row["code"])
            for row in category_rows
        }

        def unique_code(branch_id: str, base: str) -> str:
            normalized = "-".join(base.strip().lower().split()) or "category"
            candidate = normalized
            suffix = 2
            while (branch_id, candidate) in used_codes:
                candidate = f"{normalized}-{suffix}"
                suffix += 1
            used_codes.add((branch_id, candidate))
            return candidate

        def ensure_category(branch_id: str, name: str, order: int) -> str:
            key = (branch_id, name.strip().lower())
            existing = categories.get(key)
            if existing:
                return existing
            category_id = str(uuid4())
            connection.execute(
                text(
                    "INSERT INTO menu_categories "
                    "(id, branch_id, name, code, display_order, active, created_at) "
                    "VALUES (:id, :branch_id, :name, :code, :display_order, :active, :created_at)"
                ),
                {
                    "id": category_id,
                    "branch_id": branch_id,
                    "name": name,
                    "code": unique_code(branch_id, name),
                    "display_order": order,
                    "active": True,
                    "created_at": datetime.utcnow(),
                },
            )
            categories[key] = category_id
            return category_id

        for row in rows:
            category_name = (row["category"] or "Món khác").strip()
            category_id = ensure_category(row["branch_id"], category_name, 10)
            connection.execute(
                text(
                    "UPDATE menu_items SET category_id=:category_id, category=:category "
                    "WHERE id=:item_id"
                ),
                {"category_id": category_id, "category": category_name, "item_id": row["id"]},
            )


def _upgrade_purchase_order_line_schema() -> None:
    """Bring existing demo databases in line with free-text PO lines."""
    with engine.begin() as connection:
        inspector = inspect(connection)
        tables = set(inspector.get_table_names())
        if "purchase_order_lines" not in tables:
            return

        columns = {
            column["name"] for column in inspector.get_columns("purchase_order_lines")
        }
        if "ingredient_name" not in columns:
            connection.execute(
                text(
                    "ALTER TABLE purchase_order_lines "
                    "ADD COLUMN ingredient_name VARCHAR(160)"
                )
            )
        if "category_name" not in columns:
            connection.execute(
                text(
                    "ALTER TABLE purchase_order_lines "
                    "ADD COLUMN category_name VARCHAR(80)"
                )
            )
        if "unit_name" not in columns:
            connection.execute(
                text(
                    "ALTER TABLE purchase_order_lines "
                    "ADD COLUMN unit_name VARCHAR(40)"
                )
            )

        if settings.database_url.startswith("postgresql"):
            connection.execute(
                text(
                    "ALTER TABLE purchase_order_lines "
                    "ALTER COLUMN ingredient_id DROP NOT NULL"
                )
            )
            connection.execute(
                text(
                    "ALTER TABLE purchase_order_lines "
                    "ALTER COLUMN unit_id DROP NOT NULL"
                )
            )


def _upgrade_sqlite_demo_schema() -> None:
    if not settings.database_url.startswith("sqlite"):
        return

    with engine.begin() as connection:
        inspector = inspect(connection)
        tables = set(inspector.get_table_names())
        columns = {
            table: {column["name"] for column in inspector.get_columns(table)}
            for table in tables
        }

        def add_column(table: str, column: str, ddl: str) -> None:
            if table in tables and column not in columns.get(table, set()):
                connection.execute(text(f"ALTER TABLE {table} ADD COLUMN {column} {ddl}"))
                columns.setdefault(table, set()).add(column)

        add_column("units", "dimension", "TEXT DEFAULT 'count'")
        add_column("units", "ratio_to_dimension_base", "REAL DEFAULT 1")

        add_column("suppliers", "code", "TEXT")
        add_column("suppliers", "category", "TEXT")
        add_column("suppliers", "address", "TEXT")
        add_column("suppliers", "tax_code", "TEXT")
        add_column("suppliers", "payment_terms", "TEXT")
        add_column("suppliers", "notes", "TEXT")

        for statement in [
            "UPDATE units SET dimension='mass', ratio_to_dimension_base=1000 WHERE symbol='kg'",
            "UPDATE units SET dimension='mass', ratio_to_dimension_base=1 WHERE symbol='g'",
            "UPDATE units SET dimension='volume', ratio_to_dimension_base=1000 WHERE symbol='l'",
            "UPDATE units SET dimension='volume', ratio_to_dimension_base=1 WHERE symbol='ml'",
            "UPDATE units SET dimension='count', ratio_to_dimension_base=1 WHERE symbol='cái'",
        ]:
            connection.execute(text(statement))

        add_column("ingredients", "recipe_unit_id", "TEXT")
        add_column("ingredients", "allow_fraction", "BOOLEAN DEFAULT 1")
        add_column("ingredients", "quantity_precision", "INTEGER DEFAULT 3")
        add_column("ingredients", "track_lot", "BOOLEAN DEFAULT 0")
        add_column("ingredients", "track_expiry", "BOOLEAN DEFAULT 0")
        add_column("ingredients", "shelf_life_days_default", "INTEGER")
        add_column("ingredients", "expiry_alert_days", "INTEGER")
        add_column("ingredients", "storage_instruction", "TEXT")
        add_column("ingredients", "status", "TEXT DEFAULT 'active'")
        add_column("ingredient_unit_conversions", "label", "TEXT")
        if "ingredients" in tables:
            connection.execute(
                text("UPDATE ingredients SET recipe_unit_id=unit_id WHERE recipe_unit_id IS NULL")
            )
            connection.execute(
                text("UPDATE ingredients SET status='active' WHERE status IS NULL")
            )

        add_column("recipe_ingredients", "recipe_unit_id", "TEXT")
        add_column("recipe_ingredients", "recipe_quantity", "REAL")
        if "recipe_ingredients" in tables:
            connection.execute(
                text(
                    "UPDATE recipe_ingredients "
                    "SET recipe_quantity=quantity WHERE recipe_quantity IS NULL"
                )
            )
            connection.execute(
                text(
                    "UPDATE recipe_ingredients SET recipe_unit_id=("
                    "SELECT COALESCE(ingredients.recipe_unit_id, ingredients.unit_id) "
                    "FROM ingredients WHERE ingredients.id=recipe_ingredients.ingredient_id"
                    ") WHERE recipe_unit_id IS NULL"
                )
            )

        add_column("stock_balances", "location_id", "TEXT")
        add_column("stock_balances", "lot_id", "TEXT")
        add_column("stock_balances", "reserved_quantity", "REAL DEFAULT 0")
        add_column("stock_documents", "occurred_at", "DATETIME")
        add_column("stock_documents", "reference_type", "TEXT")
        add_column("stock_documents", "reference_id", "TEXT")
        add_column("stock_documents", "reason_code", "TEXT")
        add_column("stock_documents", "reversal_of_id", "TEXT")
        add_column("stock_documents", "idempotency_key", "TEXT")
        if "stock_documents" in tables:
            connection.execute(
                text("UPDATE stock_documents SET occurred_at=created_at WHERE occurred_at IS NULL")
            )

        add_column("stock_document_lines", "source_unit_id", "TEXT")
        add_column("stock_document_lines", "source_quantity", "REAL")
        add_column("stock_document_lines", "conversion_factor", "REAL DEFAULT 1")
        add_column("inventory_movements", "warehouse_id", "TEXT")
        add_column("inventory_movements", "document_id", "TEXT")
        add_column("inventory_movements", "from_location_id", "TEXT")
        add_column("inventory_movements", "to_location_id", "TEXT")
        add_column("inventory_movements", "lot_id", "TEXT")
        add_column("inventory_movements", "quantity_base", "REAL")
        add_column("inventory_movements", "source_unit_id", "TEXT")
        add_column("inventory_movements", "source_quantity", "REAL")
        add_column("inventory_movements", "conversion_factor", "REAL DEFAULT 1")
        if "inventory_movements" in tables:
            connection.execute(
                text(
                    "UPDATE inventory_movements "
                    "SET quantity_base=quantity WHERE quantity_base IS NULL"
                )
            )


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
