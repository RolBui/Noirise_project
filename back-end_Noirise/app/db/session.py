from collections.abc import Generator

from sqlalchemy import create_engine, inspect, text
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.core.config import settings


class Base(DeclarativeBase):
    pass


_connect_args = (
    {"check_same_thread": False}
    if settings.database_url.startswith("sqlite")
    else {}
)

engine = create_engine(
    settings.database_url,
    connect_args=_connect_args,
    pool_pre_ping=not settings.database_url.startswith("sqlite"),
)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)


def _sync_table_management_columns() -> None:
    """Safely add new table-management columns to existing databases without dropping data."""
    inspector = inspect(engine)
    table_names = set(inspector.get_table_names())
    dialect = engine.dialect.name

    def add_missing(table: str, specs: list[tuple[str, str]]) -> None:
        if table not in table_names:
            return
        existing = {col["name"] for col in inspector.get_columns(table)}
        with engine.begin() as conn:
            for col_name, col_def in specs:
                if col_name not in existing:
                    conn.execute(
                        text(f"ALTER TABLE {table} ADD COLUMN {col_name} {col_def}")
                    )

    bool_false = "FALSE" if dialect == "postgresql" else "0"
    add_missing(
        "dining_tables",
        [
            ("shape", "VARCHAR(24) NOT NULL DEFAULT 'rectangle'"),
            ("position_x", "DOUBLE PRECISION NOT NULL DEFAULT 120.0" if dialect == "postgresql" else "FLOAT NOT NULL DEFAULT 120.0"),
            ("position_y", "DOUBLE PRECISION NOT NULL DEFAULT 100.0" if dialect == "postgresql" else "FLOAT NOT NULL DEFAULT 100.0"),
            ("width", "DOUBLE PRECISION NOT NULL DEFAULT 136.0" if dialect == "postgresql" else "FLOAT NOT NULL DEFAULT 136.0"),
            ("height", "DOUBLE PRECISION NOT NULL DEFAULT 84.0" if dialect == "postgresql" else "FLOAT NOT NULL DEFAULT 84.0"),
            ("rotation", "DOUBLE PRECISION NOT NULL DEFAULT 0.0" if dialect == "postgresql" else "FLOAT NOT NULL DEFAULT 0.0"),
            ("cleaning_required", f"BOOLEAN NOT NULL DEFAULT {bool_false}"),
        ],
    )
    add_missing(
        "dining_table_sessions",
        [
            ("version", "INTEGER NOT NULL DEFAULT 1"),
        ],
    )
    number_type = "DOUBLE PRECISION" if dialect == "postgresql" else "FLOAT"
    datetime_type = "TIMESTAMP" if dialect == "postgresql" else "DATETIME"
    add_missing(
        "branches",
        [
            ("target_food_cost_percent", f"{number_type} NOT NULL DEFAULT 30.0"),
        ],
    )
    add_missing(
        "pos_orders",
        [
            ("payment_status", "VARCHAR(40) NOT NULL DEFAULT 'unpaid'"),
            ("cash_received_amount", number_type),
            ("cash_change_amount", number_type),
            ("payment_reference", "VARCHAR(120)"),
            ("payment_requested_at", datetime_type),
            ("promotion_id", "VARCHAR(36)"),
            ("promotion_name", "VARCHAR(160)"),
        ],
    )
    add_missing(
        "promotions",
        [
            ("gift_items_json", "TEXT"),
        ],
    )


def init_db() -> None:
    """Create the application schema when connecting to an empty database."""
    from app import models  # noqa: F401

    if settings.auto_create_tables:
        Base.metadata.create_all(bind=engine)
        _sync_table_management_columns()


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
