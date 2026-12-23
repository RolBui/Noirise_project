from __future__ import annotations

from datetime import datetime
from uuid import uuid4

from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Index, Integer, JSON, String, Text, UniqueConstraint, text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.session import Base


def new_id() -> str:
    return str(uuid4())


class Branch(Base):
    __tablename__ = "branches"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    code: Mapped[str] = mapped_column(String(40), unique=True, nullable=False)
    currency: Mapped[str] = mapped_column(String(12), default="VND")
    timezone: Mapped[str] = mapped_column(String(80), default="Asia/Bangkok")
    target_food_cost_percent: Mapped[float] = mapped_column(Float, default=30.0)


class DiningArea(Base):
    __tablename__ = "dining_areas"
    __table_args__ = (
        UniqueConstraint("branch_id", "code", name="uq_dining_area_branch_code"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    branch_id: Mapped[str] = mapped_column(ForeignKey("branches.id"), nullable=False)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    code: Mapped[str] = mapped_column(String(40), nullable=False)
    display_order: Mapped[int] = mapped_column(Integer, default=0)
    active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    branch: Mapped[Branch] = relationship()
    tables: Mapped[list["DiningTable"]] = relationship(back_populates="area")
    floor_plan: Mapped["FloorPlan | None"] = relationship(
        back_populates="area", uselist=False, cascade="all, delete-orphan"
    )


class FloorPlan(Base):
    __tablename__ = "floor_plans"
    __table_args__ = (
        UniqueConstraint("area_id", name="uq_floor_plan_area"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    branch_id: Mapped[str] = mapped_column(ForeignKey("branches.id"), nullable=False)
    area_id: Mapped[str] = mapped_column(ForeignKey("dining_areas.id"), nullable=False)
    canvas_width: Mapped[int] = mapped_column(Integer, default=1200)
    canvas_height: Mapped[int] = mapped_column(Integer, default=720)
    entrance_x: Mapped[float] = mapped_column(Float, default=48.0)
    entrance_y: Mapped[float] = mapped_column(Float, default=320.0)
    entrance_rotation: Mapped[float] = mapped_column(Float, default=0.0)
    version: Mapped[int] = mapped_column(Integer, default=1)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime, default=datetime.utcnow, onupdate=datetime.utcnow
    )

    branch: Mapped[Branch] = relationship()
    area: Mapped[DiningArea] = relationship(back_populates="floor_plan")


class DiningTable(Base):
    __tablename__ = "dining_tables"
    __table_args__ = (
        UniqueConstraint("branch_id", "code", name="uq_dining_table_branch_code"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    branch_id: Mapped[str] = mapped_column(ForeignKey("branches.id"), nullable=False)
    area_id: Mapped[str] = mapped_column(ForeignKey("dining_areas.id"), nullable=False)
    code: Mapped[str] = mapped_column(String(40), nullable=False)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    capacity: Mapped[int] = mapped_column(Integer, default=2)
    shape: Mapped[str] = mapped_column(String(24), default="rectangle")
    position_x: Mapped[float] = mapped_column(Float, default=120.0)
    position_y: Mapped[float] = mapped_column(Float, default=100.0)
    width: Mapped[float] = mapped_column(Float, default=136.0)
    height: Mapped[float] = mapped_column(Float, default=84.0)
    rotation: Mapped[float] = mapped_column(Float, default=0.0)
    status: Mapped[str] = mapped_column(String(40), default="available")
    table_type: Mapped[str] = mapped_column(String(40), default="permanent")
    service_active: Mapped[bool] = mapped_column(Boolean, default=True)
    cleaning_required: Mapped[bool] = mapped_column(Boolean, default=False)
    temporary_expires_at: Mapped[datetime | None] = mapped_column(DateTime)
    display_order: Mapped[int] = mapped_column(Integer, default=0)
    active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime, default=datetime.utcnow, onupdate=datetime.utcnow
    )

    branch: Mapped[Branch] = relationship()
    area: Mapped[DiningArea] = relationship(back_populates="tables")
    sessions: Mapped[list["DiningTableSession"]] = relationship(
        back_populates="table"
    )
    session_links: Mapped[list["SessionTable"]] = relationship(
        back_populates="table"
    )


class DiningTableSession(Base):
    __tablename__ = "dining_table_sessions"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    branch_id: Mapped[str] = mapped_column(ForeignKey("branches.id"), nullable=False)
    table_id: Mapped[str] = mapped_column(
        ForeignKey("dining_tables.id"), nullable=False
    )
    status: Mapped[str] = mapped_column(String(40), default="open")
    covers: Mapped[int] = mapped_column(Integer, default=1)
    guest_name: Mapped[str | None] = mapped_column(String(120))
    guest_phone: Mapped[str | None] = mapped_column(String(40))
    server_name: Mapped[str | None] = mapped_column(String(120))
    note: Mapped[str | None] = mapped_column(Text)
    version: Mapped[int] = mapped_column(Integer, default=1)
    opened_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    closed_at: Mapped[datetime | None] = mapped_column(DateTime)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime, default=datetime.utcnow, onupdate=datetime.utcnow
    )

    branch: Mapped[Branch] = relationship()
    table: Mapped[DiningTable] = relationship(back_populates="sessions")
    table_links: Mapped[list["SessionTable"]] = relationship(
        back_populates="session", cascade="all, delete-orphan"
    )


class SessionTable(Base):
    __tablename__ = "session_tables"
    __table_args__ = (
        Index(
            "uq_active_session_table_assignment",
            "table_id",
            unique=True,
            sqlite_where=text("released_at IS NULL"),
            postgresql_where=text("released_at IS NULL"),
        ),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    branch_id: Mapped[str] = mapped_column(ForeignKey("branches.id"), nullable=False)
    session_id: Mapped[str] = mapped_column(
        ForeignKey("dining_table_sessions.id"), nullable=False
    )
    table_id: Mapped[str] = mapped_column(
        ForeignKey("dining_tables.id"), nullable=False
    )
    allocated_guests: Mapped[int] = mapped_column(Integer, default=1)
    assigned_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    released_at: Mapped[datetime | None] = mapped_column(DateTime)

    session: Mapped[DiningTableSession] = relationship(back_populates="table_links")
    table: Mapped[DiningTable] = relationship(back_populates="session_links")


class TableEvent(Base):
    __tablename__ = "table_events"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    branch_id: Mapped[str] = mapped_column(ForeignKey("branches.id"), nullable=False)
    session_id: Mapped[str | None] = mapped_column(
        ForeignKey("dining_table_sessions.id")
    )
    table_id: Mapped[str | None] = mapped_column(ForeignKey("dining_tables.id"))
    event_type: Mapped[str] = mapped_column(String(60), nullable=False)
    old_data: Mapped[dict | None] = mapped_column(JSON)
    new_data: Mapped[dict | None] = mapped_column(JSON)
    performed_by: Mapped[str] = mapped_column(String(120), default="system")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class Unit(Base):
    __tablename__ = "units"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    name: Mapped[str] = mapped_column(String(80), nullable=False)
    symbol: Mapped[str] = mapped_column(String(20), unique=True, nullable=False)
    dimension: Mapped[str] = mapped_column(String(40), default="count")
    ratio_to_dimension_base: Mapped[float] = mapped_column(Float, default=1)


class Supplier(Base):
    __tablename__ = "suppliers"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    code: Mapped[str | None] = mapped_column(String(40))
    category: Mapped[str | None] = mapped_column(String(240))
    contact_name: Mapped[str | None] = mapped_column(String(120))
    phone: Mapped[str | None] = mapped_column(String(40))
    email: Mapped[str | None] = mapped_column(String(160))
    address: Mapped[str | None] = mapped_column(String(260))
    tax_code: Mapped[str | None] = mapped_column(String(40))
    payment_terms: Mapped[str | None] = mapped_column(String(120))
    notes: Mapped[str | None] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(40), default="active")


class User(Base):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    email: Mapped[str] = mapped_column(String(160), unique=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(String(260), nullable=False)
    full_name: Mapped[str] = mapped_column(String(160), nullable=False)
    account_type: Mapped[str] = mapped_column(String(40), nullable=False)
    status: Mapped[str] = mapped_column(String(40), default="active")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime, default=datetime.utcnow, onupdate=datetime.utcnow
    )
    last_login_at: Mapped[datetime | None] = mapped_column(DateTime)

    restaurant_memberships: Mapped[list["RestaurantMembership"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )
    supplier_memberships: Mapped[list["SupplierUser"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )


class RestaurantMembership(Base):
    __tablename__ = "restaurant_memberships"
    __table_args__ = (
        UniqueConstraint("user_id", "branch_id", name="uq_restaurant_user_branch"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), nullable=False)
    branch_id: Mapped[str] = mapped_column(ForeignKey("branches.id"), nullable=False)
    role: Mapped[str] = mapped_column(String(40), nullable=False)
    status: Mapped[str] = mapped_column(String(40), default="active")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    user: Mapped[User] = relationship(back_populates="restaurant_memberships")
    branch: Mapped[Branch] = relationship()
    permissions: Mapped[list["RestaurantMembershipPermission"]] = relationship(
        back_populates="membership", cascade="all, delete-orphan"
    )


class RestaurantMembershipPermission(Base):
    __tablename__ = "restaurant_membership_permissions"
    __table_args__ = (
        UniqueConstraint(
            "membership_id",
            "permission_code",
            name="uq_restaurant_membership_permission",
        ),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    membership_id: Mapped[str] = mapped_column(
        ForeignKey("restaurant_memberships.id", ondelete="CASCADE"), nullable=False
    )
    permission_code: Mapped[str] = mapped_column(String(80), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    membership: Mapped[RestaurantMembership] = relationship(
        back_populates="permissions"
    )


class SupplierUser(Base):
    __tablename__ = "supplier_users"
    __table_args__ = (
        UniqueConstraint("user_id", "supplier_id", name="uq_supplier_user_scope"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), nullable=False)
    supplier_id: Mapped[str] = mapped_column(ForeignKey("suppliers.id"), nullable=False)
    role: Mapped[str] = mapped_column(String(40), nullable=False)
    status: Mapped[str] = mapped_column(String(40), default="active")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    user: Mapped[User] = relationship(back_populates="supplier_memberships")
    supplier: Mapped[Supplier] = relationship()


class AuthSession(Base):
    __tablename__ = "auth_sessions"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), nullable=False)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    audience: Mapped[str] = mapped_column(String(40), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    expires_at: Mapped[datetime] = mapped_column(DateTime, nullable=False)
    last_seen_at: Mapped[datetime | None] = mapped_column(DateTime)
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime)

    user: Mapped[User] = relationship()


class Warehouse(Base):
    __tablename__ = "warehouses"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    branch_id: Mapped[str] = mapped_column(ForeignKey("branches.id"), nullable=False)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    code: Mapped[str] = mapped_column(String(40), unique=True, nullable=False)
    kind: Mapped[str] = mapped_column(String(40), default="store")
    active: Mapped[bool] = mapped_column(Boolean, default=True)

    branch: Mapped[Branch] = relationship()


class StorageLocation(Base):
    __tablename__ = "storage_locations"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    warehouse_id: Mapped[str] = mapped_column(ForeignKey("warehouses.id"), nullable=False)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    code: Mapped[str] = mapped_column(String(40), nullable=False)
    active: Mapped[bool] = mapped_column(Boolean, default=True)

    warehouse: Mapped[Warehouse] = relationship()


class IngredientCategory(Base):
    __tablename__ = "ingredient_categories"
    __table_args__ = (
        UniqueConstraint(
            "branch_id",
            "name",
            name="uq_ingredient_category_branch_name",
        ),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    branch_id: Mapped[str] = mapped_column(ForeignKey("branches.id"), nullable=False)
    name: Mapped[str] = mapped_column(String(80), nullable=False)
    active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    branch: Mapped[Branch] = relationship()


class Ingredient(Base):
    __tablename__ = "ingredients"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    branch_id: Mapped[str] = mapped_column(ForeignKey("branches.id"), nullable=False)
    unit_id: Mapped[str] = mapped_column(ForeignKey("units.id"), nullable=False)
    recipe_unit_id: Mapped[str | None] = mapped_column(ForeignKey("units.id"))
    supplier_id: Mapped[str | None] = mapped_column(ForeignKey("suppliers.id"))
    sku: Mapped[str] = mapped_column(String(40), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    category: Mapped[str] = mapped_column(String(80), nullable=False)
    allow_fraction: Mapped[bool] = mapped_column(Boolean, default=True)
    quantity_precision: Mapped[int] = mapped_column(Integer, default=3)
    track_lot: Mapped[bool] = mapped_column(Boolean, default=False)
    track_expiry: Mapped[bool] = mapped_column(Boolean, default=False)
    shelf_life_days_default: Mapped[int | None] = mapped_column(Integer)
    expiry_alert_days: Mapped[int | None] = mapped_column(Integer)
    storage_instruction: Mapped[str | None] = mapped_column(String(160))
    status: Mapped[str] = mapped_column(String(40), default="active")
    current_stock: Mapped[float] = mapped_column(Float, default=0)
    minimum_stock: Mapped[float] = mapped_column(Float, default=0)
    latest_unit_cost: Mapped[float] = mapped_column(Float, default=0)
    active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime, default=datetime.utcnow, onupdate=datetime.utcnow
    )

    branch: Mapped[Branch] = relationship()
    unit: Mapped[Unit] = relationship(foreign_keys=[unit_id])
    recipe_unit: Mapped[Unit | None] = relationship(foreign_keys=[recipe_unit_id])
    supplier: Mapped[Supplier | None] = relationship()
    warehouse_settings: Mapped[list["IngredientWarehouseSetting"]] = relationship(
        back_populates="ingredient", cascade="all, delete-orphan"
    )
    stock_balances: Mapped[list["StockBalance"]] = relationship(back_populates="ingredient")
    supplier_links: Mapped[list["SupplierIngredient"]] = relationship(
        back_populates="ingredient", cascade="all, delete-orphan"
    )
    unit_conversions: Mapped[list["IngredientUnitConversion"]] = relationship(
        back_populates="ingredient", cascade="all, delete-orphan"
    )


class IngredientUnitConversion(Base):
    __tablename__ = "ingredient_unit_conversions"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    ingredient_id: Mapped[str] = mapped_column(
        ForeignKey("ingredients.id"), nullable=False
    )
    from_unit_id: Mapped[str] = mapped_column(ForeignKey("units.id"), nullable=False)
    to_unit_id: Mapped[str] = mapped_column(ForeignKey("units.id"), nullable=False)
    factor: Mapped[float] = mapped_column(Float, nullable=False)
    # Human-readable packing description, entered by the operator.  The
    # numeric factor remains the source of truth for stock posting.
    label: Mapped[str | None] = mapped_column(String(160))
    effective_from: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    effective_to: Mapped[datetime | None] = mapped_column(DateTime)

    ingredient: Mapped[Ingredient] = relationship(back_populates="unit_conversions")
    from_unit: Mapped[Unit] = relationship(foreign_keys=[from_unit_id])
    to_unit: Mapped[Unit] = relationship(foreign_keys=[to_unit_id])


class IngredientWarehouseSetting(Base):
    __tablename__ = "ingredient_warehouse_settings"
    __table_args__ = (
        UniqueConstraint(
            "ingredient_id",
            "warehouse_id",
            name="uq_ingredient_warehouse_setting_scope",
        ),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    branch_id: Mapped[str] = mapped_column(ForeignKey("branches.id"), nullable=False)
    ingredient_id: Mapped[str] = mapped_column(
        ForeignKey("ingredients.id"), nullable=False
    )
    warehouse_id: Mapped[str] = mapped_column(ForeignKey("warehouses.id"), nullable=False)
    default_location_id: Mapped[str | None] = mapped_column(
        ForeignKey("storage_locations.id")
    )
    min_qty: Mapped[float | None] = mapped_column(Float)
    target_qty: Mapped[float | None] = mapped_column(Float)
    max_qty: Mapped[float | None] = mapped_column(Float)
    reorder_point: Mapped[float | None] = mapped_column(Float)
    preferred_supplier_id: Mapped[str | None] = mapped_column(ForeignKey("suppliers.id"))
    is_enabled: Mapped[bool] = mapped_column(Boolean, default=True)

    branch: Mapped[Branch] = relationship()
    ingredient: Mapped[Ingredient] = relationship(back_populates="warehouse_settings")
    warehouse: Mapped[Warehouse] = relationship()
    default_location: Mapped[StorageLocation | None] = relationship()
    preferred_supplier: Mapped[Supplier | None] = relationship()


class SupplierIngredient(Base):
    __tablename__ = "supplier_ingredients"
    __table_args__ = (
        UniqueConstraint(
            "supplier_id",
            "ingredient_id",
            "purchase_unit_id",
            name="uq_supplier_ingredient_pack",
        ),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    supplier_id: Mapped[str] = mapped_column(ForeignKey("suppliers.id"), nullable=False)
    ingredient_id: Mapped[str] = mapped_column(
        ForeignKey("ingredients.id"), nullable=False
    )
    supplier_sku: Mapped[str | None] = mapped_column(String(80))
    purchase_unit_id: Mapped[str | None] = mapped_column(ForeignKey("units.id"))
    # Packaging is supplier-specific.  E.g. supplier A can sell a carton as
    # 120 x 42g while supplier B sells a different carton of the same item.
    inner_unit_id: Mapped[str | None] = mapped_column(ForeignKey("units.id"))
    units_per_purchase: Mapped[float] = mapped_column(Float, default=1)
    base_quantity_per_inner: Mapped[float] = mapped_column(Float, default=1)
    package_label: Mapped[str | None] = mapped_column(String(160))
    pack_to_base_factor: Mapped[float] = mapped_column(Float, default=1)
    minimum_order_qty: Mapped[float | None] = mapped_column(Float)
    lead_time_days: Mapped[int | None] = mapped_column(Integer)
    last_purchase_price: Mapped[float | None] = mapped_column(Float)
    currency: Mapped[str] = mapped_column(String(12), default="VND")
    is_preferred: Mapped[bool] = mapped_column(Boolean, default=False)

    supplier: Mapped[Supplier] = relationship()
    ingredient: Mapped[Ingredient] = relationship(back_populates="supplier_links")
    purchase_unit: Mapped[Unit | None] = relationship(foreign_keys=[purchase_unit_id])
    inner_unit: Mapped[Unit | None] = relationship(foreign_keys=[inner_unit_id])


class SupplierPriceHistory(Base):
    __tablename__ = "supplier_price_history"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    supplier_ingredient_id: Mapped[str] = mapped_column(
        ForeignKey("supplier_ingredients.id"), nullable=False
    )
    price: Mapped[float] = mapped_column(Float, nullable=False)
    effective_from: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    effective_to: Mapped[datetime | None] = mapped_column(DateTime)

    supplier_ingredient: Mapped[SupplierIngredient] = relationship()


class PurchaseOrder(Base):
    __tablename__ = "purchase_orders"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    branch_id: Mapped[str] = mapped_column(ForeignKey("branches.id"), nullable=False)
    warehouse_id: Mapped[str] = mapped_column(ForeignKey("warehouses.id"), nullable=False)
    supplier_id: Mapped[str | None] = mapped_column(ForeignKey("suppliers.id"))
    order_no: Mapped[str] = mapped_column(String(40), unique=True, nullable=False)
    status: Mapped[str] = mapped_column(String(40), default="draft")
    source_channel: Mapped[str] = mapped_column(String(40), default="zalo_link")
    supplier_name: Mapped[str | None] = mapped_column(String(160))
    contact_name: Mapped[str | None] = mapped_column(String(120))
    contact_phone: Mapped[str | None] = mapped_column(String(40))
    needed_at: Mapped[datetime | None] = mapped_column(DateTime)
    delivery_note: Mapped[str | None] = mapped_column(Text)
    note: Mapped[str | None] = mapped_column(Text)
    created_by: Mapped[str | None] = mapped_column(String(120))
    sent_at: Mapped[datetime | None] = mapped_column(DateTime)
    supplier_viewed_at: Mapped[datetime | None] = mapped_column(DateTime)
    supplier_confirmed_at: Mapped[datetime | None] = mapped_column(DateTime)
    received_at: Mapped[datetime | None] = mapped_column(DateTime)
    received_document_id: Mapped[str | None] = mapped_column(ForeignKey("stock_documents.id"))
    public_token: Mapped[str | None] = mapped_column(String(120), unique=True)
    invoice_no: Mapped[str | None] = mapped_column(String(80))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime, default=datetime.utcnow, onupdate=datetime.utcnow
    )

    branch: Mapped[Branch] = relationship()
    warehouse: Mapped[Warehouse] = relationship()
    supplier: Mapped[Supplier | None] = relationship()
    received_document: Mapped["StockDocument | None"] = relationship()
    lines: Mapped[list["PurchaseOrderLine"]] = relationship(
        back_populates="order", cascade="all, delete-orphan"
    )


class PurchaseOrderLine(Base):
    __tablename__ = "purchase_order_lines"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    purchase_order_id: Mapped[str] = mapped_column(
        ForeignKey("purchase_orders.id"), nullable=False
    )
    ingredient_id: Mapped[str | None] = mapped_column(
        ForeignKey("ingredients.id"), nullable=True
    )
    ingredient_name: Mapped[str | None] = mapped_column(String(160))
    category_name: Mapped[str | None] = mapped_column(String(80))
    unit_id: Mapped[str | None] = mapped_column(
        ForeignKey("units.id"), nullable=True
    )
    unit_name: Mapped[str | None] = mapped_column(String(40))
    ordered_qty: Mapped[float] = mapped_column(Float, nullable=False)
    confirmed_qty: Mapped[float | None] = mapped_column(Float)
    received_qty: Mapped[float | None] = mapped_column(Float)
    proposed_unit_price: Mapped[float] = mapped_column(Float, default=0)
    confirmed_unit_price: Mapped[float | None] = mapped_column(Float)
    status: Mapped[str] = mapped_column(String(40), default="pending")
    note: Mapped[str | None] = mapped_column(Text)
    supplier_note: Mapped[str | None] = mapped_column(Text)

    order: Mapped[PurchaseOrder] = relationship(back_populates="lines")
    ingredient: Mapped[Ingredient | None] = relationship()
    unit: Mapped[Unit | None] = relationship()


class InventoryLot(Base):
    __tablename__ = "inventory_lots"
    __table_args__ = (
        UniqueConstraint("ingredient_id", "lot_no", name="uq_inventory_lot_no"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    ingredient_id: Mapped[str] = mapped_column(
        ForeignKey("ingredients.id"), nullable=False
    )
    lot_no: Mapped[str] = mapped_column(String(80), nullable=False)
    manufacture_date: Mapped[datetime | None] = mapped_column(DateTime)
    received_date: Mapped[datetime | None] = mapped_column(DateTime)
    expiry_date: Mapped[datetime | None] = mapped_column(DateTime)
    status: Mapped[str] = mapped_column(String(40), default="available")

    ingredient: Mapped[Ingredient] = relationship()


class StockBalance(Base):
    __tablename__ = "stock_balances"
    __table_args__ = (
        UniqueConstraint(
            "branch_id",
            "warehouse_id",
            "ingredient_id",
            name="uq_stock_balance_scope",
        ),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    branch_id: Mapped[str] = mapped_column(ForeignKey("branches.id"), nullable=False)
    warehouse_id: Mapped[str] = mapped_column(ForeignKey("warehouses.id"), nullable=False)
    location_id: Mapped[str | None] = mapped_column(ForeignKey("storage_locations.id"))
    ingredient_id: Mapped[str] = mapped_column(
        ForeignKey("ingredients.id"), nullable=False
    )
    lot_id: Mapped[str | None] = mapped_column(ForeignKey("inventory_lots.id"))
    quantity: Mapped[float] = mapped_column(Float, default=0)
    reserved_quantity: Mapped[float] = mapped_column(Float, default=0)
    average_unit_cost: Mapped[float] = mapped_column(Float, default=0)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime, default=datetime.utcnow, onupdate=datetime.utcnow
    )

    branch: Mapped[Branch] = relationship()
    warehouse: Mapped[Warehouse] = relationship()
    location: Mapped[StorageLocation | None] = relationship()
    ingredient: Mapped[Ingredient] = relationship(back_populates="stock_balances")
    lot: Mapped[InventoryLot | None] = relationship()


class StockDocument(Base):
    __tablename__ = "stock_documents"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    branch_id: Mapped[str] = mapped_column(ForeignKey("branches.id"), nullable=False)
    warehouse_id: Mapped[str] = mapped_column(ForeignKey("warehouses.id"), nullable=False)
    document_no: Mapped[str] = mapped_column(String(40), unique=True, nullable=False)
    document_type: Mapped[str] = mapped_column(String(40), nullable=False)
    status: Mapped[str] = mapped_column(String(40), default="draft")
    occurred_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    reference_type: Mapped[str | None] = mapped_column(String(80))
    reference_id: Mapped[str | None] = mapped_column(String(80))
    reason_code: Mapped[str | None] = mapped_column(String(80))
    issue_scope: Mapped[str | None] = mapped_column(String(20))
    partner_name: Mapped[str | None] = mapped_column(String(160))
    supplier_id: Mapped[str | None] = mapped_column(ForeignKey("suppliers.id"))
    recipient_name: Mapped[str | None] = mapped_column(String(160))
    recipient_phone: Mapped[str | None] = mapped_column(String(40))
    destination_address: Mapped[str | None] = mapped_column(String(255))
    delivery_at: Mapped[datetime | None] = mapped_column(DateTime)
    reason: Mapped[str] = mapped_column(String(160), default="")
    note: Mapped[str | None] = mapped_column(Text)
    created_by: Mapped[str | None] = mapped_column(String(120))
    posted_by: Mapped[str | None] = mapped_column(String(120))
    reversal_of_id: Mapped[str | None] = mapped_column(ForeignKey("stock_documents.id"))
    idempotency_key: Mapped[str | None] = mapped_column(String(120), unique=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    posted_at: Mapped[datetime | None] = mapped_column(DateTime)

    branch: Mapped[Branch] = relationship()
    warehouse: Mapped[Warehouse] = relationship()
    supplier: Mapped[Supplier | None] = relationship()
    reversal_of: Mapped["StockDocument | None"] = relationship(remote_side=[id])
    lines: Mapped[list["StockDocumentLine"]] = relationship(
        back_populates="document", cascade="all, delete-orphan"
    )


class StockDocumentLine(Base):
    __tablename__ = "stock_document_lines"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    document_id: Mapped[str] = mapped_column(
        ForeignKey("stock_documents.id"), nullable=False
    )
    ingredient_id: Mapped[str] = mapped_column(
        ForeignKey("ingredients.id"), nullable=False
    )
    quantity: Mapped[float] = mapped_column(Float, nullable=False)
    source_unit_id: Mapped[str | None] = mapped_column(ForeignKey("units.id"))
    supplier_ingredient_id: Mapped[str | None] = mapped_column(ForeignKey("supplier_ingredients.id"))
    source_quantity: Mapped[float | None] = mapped_column(Float)
    conversion_factor: Mapped[float] = mapped_column(Float, default=1)
    package_inner_unit_id: Mapped[str | None] = mapped_column(
        ForeignKey("units.id")
    )
    package_units_per_purchase: Mapped[float | None] = mapped_column(Float)
    package_base_quantity_per_inner: Mapped[float | None] = mapped_column(Float)
    package_label: Mapped[str | None] = mapped_column(String(160))
    unit_cost: Mapped[float] = mapped_column(Float, default=0)
    total_cost: Mapped[float] = mapped_column(Float, default=0)
    note: Mapped[str | None] = mapped_column(Text)

    document: Mapped[StockDocument] = relationship(back_populates="lines")
    ingredient: Mapped[Ingredient] = relationship()
    source_unit: Mapped[Unit | None] = relationship(
        foreign_keys=[source_unit_id]
    )
    package_inner_unit: Mapped[Unit | None] = relationship(
        foreign_keys=[package_inner_unit_id]
    )
    supplier_ingredient: Mapped[SupplierIngredient | None] = relationship()


class StockTransfer(Base):
    __tablename__ = "stock_transfers"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    transfer_no: Mapped[str] = mapped_column(String(40), unique=True, nullable=False)
    source_branch_id: Mapped[str] = mapped_column(ForeignKey("branches.id"), nullable=False)
    destination_branch_id: Mapped[str] = mapped_column(ForeignKey("branches.id"), nullable=False)
    source_warehouse_id: Mapped[str] = mapped_column(ForeignKey("warehouses.id"), nullable=False)
    destination_warehouse_id: Mapped[str] = mapped_column(ForeignKey("warehouses.id"), nullable=False)
    source_document_id: Mapped[str | None] = mapped_column(ForeignKey("stock_documents.id"))
    destination_document_id: Mapped[str | None] = mapped_column(ForeignKey("stock_documents.id"))
    status: Mapped[str] = mapped_column(String(40), default="draft")
    priority: Mapped[str] = mapped_column(String(20), default="normal")
    reason: Mapped[str] = mapped_column(String(160), default="Điều chuyển nội bộ")
    note: Mapped[str | None] = mapped_column(Text)
    created_by: Mapped[str | None] = mapped_column(String(120))
    dispatched_by: Mapped[str | None] = mapped_column(String(120))
    received_by: Mapped[str | None] = mapped_column(String(120))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    dispatched_at: Mapped[datetime | None] = mapped_column(DateTime)
    received_at: Mapped[datetime | None] = mapped_column(DateTime)

    source_branch: Mapped[Branch] = relationship(foreign_keys=[source_branch_id])
    destination_branch: Mapped[Branch] = relationship(foreign_keys=[destination_branch_id])
    source_warehouse: Mapped[Warehouse] = relationship(foreign_keys=[source_warehouse_id])
    destination_warehouse: Mapped[Warehouse] = relationship(foreign_keys=[destination_warehouse_id])
    source_document: Mapped[StockDocument | None] = relationship(foreign_keys=[source_document_id])
    destination_document: Mapped[StockDocument | None] = relationship(foreign_keys=[destination_document_id])
    lines: Mapped[list["StockTransferLine"]] = relationship(
        back_populates="transfer", cascade="all, delete-orphan"
    )


class StockTransferLine(Base):
    __tablename__ = "stock_transfer_lines"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    transfer_id: Mapped[str] = mapped_column(ForeignKey("stock_transfers.id"), nullable=False)
    ingredient_id: Mapped[str] = mapped_column(ForeignKey("ingredients.id"), nullable=False)
    quantity: Mapped[float] = mapped_column(Float, nullable=False)
    received_quantity: Mapped[float | None] = mapped_column(Float)
    unit_cost: Mapped[float] = mapped_column(Float, default=0)
    note: Mapped[str | None] = mapped_column(Text)

    transfer: Mapped[StockTransfer] = relationship(back_populates="lines")
    ingredient: Mapped[Ingredient] = relationship()


class InventoryMovement(Base):
    __tablename__ = "inventory_movements"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    branch_id: Mapped[str] = mapped_column(ForeignKey("branches.id"), nullable=False)
    warehouse_id: Mapped[str | None] = mapped_column(ForeignKey("warehouses.id"))
    document_id: Mapped[str | None] = mapped_column(ForeignKey("stock_documents.id"))
    ingredient_id: Mapped[str] = mapped_column(
        ForeignKey("ingredients.id"), nullable=False
    )
    from_location_id: Mapped[str | None] = mapped_column(ForeignKey("storage_locations.id"))
    to_location_id: Mapped[str | None] = mapped_column(ForeignKey("storage_locations.id"))
    lot_id: Mapped[str | None] = mapped_column(ForeignKey("inventory_lots.id"))
    movement_type: Mapped[str] = mapped_column(String(40), nullable=False)
    quantity: Mapped[float] = mapped_column(Float, nullable=False)
    quantity_base: Mapped[float | None] = mapped_column(Float)
    source_unit_id: Mapped[str | None] = mapped_column(ForeignKey("units.id"))
    source_quantity: Mapped[float | None] = mapped_column(Float)
    conversion_factor: Mapped[float] = mapped_column(Float, default=1)
    unit_cost: Mapped[float] = mapped_column(Float, default=0)
    total_cost: Mapped[float] = mapped_column(Float, default=0)
    reason: Mapped[str] = mapped_column(String(120), default="")
    reference_code: Mapped[str | None] = mapped_column(String(80))
    note: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    branch: Mapped[Branch] = relationship()
    warehouse: Mapped[Warehouse | None] = relationship()
    document: Mapped[StockDocument | None] = relationship()
    ingredient: Mapped[Ingredient] = relationship()
    from_location: Mapped[StorageLocation | None] = relationship(
        foreign_keys=[from_location_id]
    )
    to_location: Mapped[StorageLocation | None] = relationship(
        foreign_keys=[to_location_id]
    )
    lot: Mapped[InventoryLot | None] = relationship()
    source_unit: Mapped[Unit | None] = relationship()


class StockCountSession(Base):
    __tablename__ = "stock_count_sessions"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    branch_id: Mapped[str] = mapped_column(ForeignKey("branches.id"), nullable=False)
    warehouse_id: Mapped[str] = mapped_column(ForeignKey("warehouses.id"), nullable=False)
    adjustment_document_id: Mapped[str | None] = mapped_column(
        ForeignKey("stock_documents.id")
    )
    session_no: Mapped[str] = mapped_column(String(40), unique=True, nullable=False)
    status: Mapped[str] = mapped_column(String(40), default="draft")
    area: Mapped[str] = mapped_column(String(120), default="Tất cả khu")
    method: Mapped[str] = mapped_column(String(120), default="Theo kệ + quét mã")
    assignee: Mapped[str | None] = mapped_column(String(120))
    note: Mapped[str | None] = mapped_column(Text)
    created_by: Mapped[str | None] = mapped_column(String(120))
    posted_by: Mapped[str | None] = mapped_column(String(120))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    posted_at: Mapped[datetime | None] = mapped_column(DateTime)

    branch: Mapped[Branch] = relationship()
    warehouse: Mapped[Warehouse] = relationship()
    adjustment_document: Mapped[StockDocument | None] = relationship()
    lines: Mapped[list["StockCountLine"]] = relationship(
        back_populates="session", cascade="all, delete-orphan"
    )


class StockCountLine(Base):
    __tablename__ = "stock_count_lines"
    __table_args__ = (
        UniqueConstraint(
            "session_id",
            "ingredient_id",
            name="uq_stock_count_line_ingredient",
        ),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    session_id: Mapped[str] = mapped_column(
        ForeignKey("stock_count_sessions.id"), nullable=False
    )
    ingredient_id: Mapped[str] = mapped_column(
        ForeignKey("ingredients.id"), nullable=False
    )
    location_id: Mapped[str | None] = mapped_column(ForeignKey("storage_locations.id"))
    expected_qty: Mapped[float] = mapped_column(Float, default=0)
    counted_qty: Mapped[float | None] = mapped_column(Float)
    unit_cost: Mapped[float] = mapped_column(Float, default=0)
    note: Mapped[str | None] = mapped_column(Text)
    counted_at: Mapped[datetime | None] = mapped_column(DateTime)

    session: Mapped[StockCountSession] = relationship(back_populates="lines")
    ingredient: Mapped[Ingredient] = relationship()
    location: Mapped[StorageLocation | None] = relationship()


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    branch_id: Mapped[str | None] = mapped_column(ForeignKey("branches.id"))
    actor: Mapped[str | None] = mapped_column(String(120))
    action: Mapped[str] = mapped_column(String(80), nullable=False)
    entity_type: Mapped[str] = mapped_column(String(80), nullable=False)
    entity_id: Mapped[str] = mapped_column(String(80), nullable=False)
    before: Mapped[dict | None] = mapped_column(JSON)
    after: Mapped[dict | None] = mapped_column(JSON)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    branch: Mapped[Branch | None] = relationship()


class MenuCategory(Base):
    __tablename__ = "menu_categories"
    __table_args__ = (
        UniqueConstraint("branch_id", "code", name="uq_menu_category_branch_code"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    branch_id: Mapped[str] = mapped_column(ForeignKey("branches.id"), nullable=False)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    code: Mapped[str] = mapped_column(String(80), nullable=False)
    display_order: Mapped[int] = mapped_column(Integer, default=0)
    active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    branch: Mapped[Branch] = relationship()


class MenuItem(Base):
    __tablename__ = "menu_items"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    branch_id: Mapped[str] = mapped_column(ForeignKey("branches.id"), nullable=False)
    category_id: Mapped[str | None] = mapped_column(ForeignKey("menu_categories.id"))
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    category: Mapped[str] = mapped_column(String(80), nullable=False)
    selling_price: Mapped[float] = mapped_column(Float, nullable=False)
    image_url: Mapped[str | None] = mapped_column(String(500))
    active: Mapped[bool] = mapped_column(Boolean, default=True)

    branch: Mapped[Branch] = relationship()
    menu_category: Mapped[MenuCategory | None] = relationship()


class Recipe(Base):
    __tablename__ = "recipes"
    __table_args__ = (
        UniqueConstraint(
            "branch_id", "menu_item_id", "version", name="uq_recipe_menu_version"
        ),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    branch_id: Mapped[str] = mapped_column(ForeignKey("branches.id"), nullable=False)
    menu_item_id: Mapped[str] = mapped_column(
        ForeignKey("menu_items.id"), nullable=False
    )
    version: Mapped[int] = mapped_column(Integer, default=1)
    status: Mapped[str] = mapped_column(String(24), default="draft")
    yield_quantity: Mapped[float] = mapped_column(Float, default=1)
    yield_unit: Mapped[str] = mapped_column(String(40), default="phần")
    effective_from: Mapped[datetime | None] = mapped_column(DateTime)
    approved_at: Mapped[datetime | None] = mapped_column(DateTime)
    approved_by: Mapped[str | None] = mapped_column(String(120))
    supersedes_recipe_id: Mapped[str | None] = mapped_column(ForeignKey("recipes.id"))
    target_food_cost_percent: Mapped[float] = mapped_column(Float, default=30)
    notes: Mapped[str | None] = mapped_column(Text)
    active: Mapped[bool] = mapped_column(Boolean, default=True)

    branch: Mapped[Branch] = relationship()
    menu_item: Mapped[MenuItem] = relationship()
    ingredients: Mapped[list[RecipeIngredient]] = relationship(
        back_populates="recipe", cascade="all, delete-orphan"
    )
    supersedes_recipe: Mapped["Recipe | None"] = relationship(remote_side=[id])


class RecipeIngredient(Base):
    __tablename__ = "recipe_ingredients"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    recipe_id: Mapped[str] = mapped_column(ForeignKey("recipes.id"), nullable=False)
    ingredient_id: Mapped[str] = mapped_column(
        ForeignKey("ingredients.id"), nullable=False
    )
    # `quantity` remains the quantity in the inventory base unit.  The two
    # fields below preserve what the chef actually entered (for example 30 g
    # instead of the converted 0.03 kg) when reopening the recipe.
    recipe_unit_id: Mapped[str | None] = mapped_column(ForeignKey("units.id"))
    recipe_quantity: Mapped[float | None] = mapped_column(Float)
    quantity: Mapped[float] = mapped_column(Float, nullable=False)
    waste_percent: Mapped[float] = mapped_column(Float, default=0)

    recipe: Mapped[Recipe] = relationship(back_populates="ingredients")
    ingredient: Mapped[Ingredient] = relationship()
    recipe_unit: Mapped[Unit | None] = relationship(foreign_keys=[recipe_unit_id])


class KitchenStation(Base):
    __tablename__ = "kitchen_stations"
    __table_args__ = (
        UniqueConstraint("branch_id", "code", name="uq_kitchen_station_branch_code"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    branch_id: Mapped[str] = mapped_column(ForeignKey("branches.id"), nullable=False)
    code: Mapped[str] = mapped_column(String(40), nullable=False)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    station_type: Mapped[str] = mapped_column(String(40), default="production")
    display_order: Mapped[int] = mapped_column(Integer, default=0)
    active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    branch: Mapped[Branch] = relationship()


class KitchenMenuRoute(Base):
    __tablename__ = "kitchen_menu_routes"
    __table_args__ = (
        UniqueConstraint(
            "branch_id", "menu_item_id", name="uq_kitchen_menu_route_branch_item"
        ),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    branch_id: Mapped[str] = mapped_column(ForeignKey("branches.id"), nullable=False)
    menu_item_id: Mapped[str] = mapped_column(
        ForeignKey("menu_items.id"), nullable=False
    )
    station_id: Mapped[str] = mapped_column(
        ForeignKey("kitchen_stations.id"), nullable=False
    )
    prep_time_minutes: Mapped[int] = mapped_column(Integer, default=15)
    active: Mapped[bool] = mapped_column(Boolean, default=True)

    branch: Mapped[Branch] = relationship()
    menu_item: Mapped[MenuItem] = relationship()
    station: Mapped[KitchenStation] = relationship()


class KitchenTicket(Base):
    __tablename__ = "kitchen_tickets"
    __table_args__ = (
        UniqueConstraint(
            "branch_id", "source_order_id", name="uq_kitchen_ticket_source_order"
        ),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    branch_id: Mapped[str] = mapped_column(ForeignKey("branches.id"), nullable=False)
    table_id: Mapped[str | None] = mapped_column(ForeignKey("dining_tables.id"))
    table_session_id: Mapped[str | None] = mapped_column(
        ForeignKey("dining_table_sessions.id")
    )
    ticket_no: Mapped[str] = mapped_column(String(40), unique=True, nullable=False)
    source_order_id: Mapped[str | None] = mapped_column(String(80))
    table_name: Mapped[str] = mapped_column(String(80), nullable=False)
    order_type: Mapped[str] = mapped_column(String(40), default="dine_in")
    priority: Mapped[str] = mapped_column(String(40), default="normal")
    note: Mapped[str | None] = mapped_column(Text)
    created_by: Mapped[str | None] = mapped_column(String(120))
    print_status: Mapped[str] = mapped_column(String(40), default="pending")
    print_count: Mapped[int] = mapped_column(Integer, default=0)
    printed_at: Mapped[datetime | None] = mapped_column(DateTime)
    last_printed_by: Mapped[str | None] = mapped_column(String(120))
    opened_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime, default=datetime.utcnow, onupdate=datetime.utcnow
    )

    branch: Mapped[Branch] = relationship()
    dining_table: Mapped[DiningTable | None] = relationship()
    table_session: Mapped[DiningTableSession | None] = relationship()
    items: Mapped[list["KitchenTicketItem"]] = relationship(
        back_populates="ticket", cascade="all, delete-orphan"
    )
    events: Mapped[list["KitchenTicketEvent"]] = relationship(
        back_populates="ticket", cascade="all, delete-orphan"
    )


class KitchenTicketItem(Base):
    __tablename__ = "kitchen_ticket_items"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    ticket_id: Mapped[str] = mapped_column(
        ForeignKey("kitchen_tickets.id"), nullable=False
    )
    menu_item_id: Mapped[str | None] = mapped_column(ForeignKey("menu_items.id"))
    station_id: Mapped[str] = mapped_column(
        ForeignKey("kitchen_stations.id"), nullable=False
    )
    item_name: Mapped[str] = mapped_column(String(160), nullable=False)
    quantity: Mapped[int] = mapped_column(Integer, default=1)
    unit_price: Mapped[float] = mapped_column(Float, default=0)
    course: Mapped[str] = mapped_column(String(40), default="main")
    priority: Mapped[str] = mapped_column(String(40), default="normal")
    note: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime, default=datetime.utcnow, onupdate=datetime.utcnow
    )

    ticket: Mapped[KitchenTicket] = relationship(back_populates="items")
    menu_item: Mapped[MenuItem | None] = relationship()
    station: Mapped[KitchenStation] = relationship()


class KitchenTicketEvent(Base):
    __tablename__ = "kitchen_ticket_events"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    ticket_id: Mapped[str] = mapped_column(
        ForeignKey("kitchen_tickets.id"), nullable=False
    )
    ticket_item_id: Mapped[str | None] = mapped_column(
        ForeignKey("kitchen_ticket_items.id")
    )
    event_type: Mapped[str] = mapped_column(String(40), nullable=False)
    actor: Mapped[str | None] = mapped_column(String(120))
    note: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    ticket: Mapped[KitchenTicket] = relationship(back_populates="events")
    ticket_item: Mapped[KitchenTicketItem | None] = relationship()


class WasteRecord(Base):
    __tablename__ = "waste_records"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    branch_id: Mapped[str] = mapped_column(ForeignKey("branches.id"), nullable=False)
    warehouse_id: Mapped[str | None] = mapped_column(ForeignKey("warehouses.id"))
    ingredient_id: Mapped[str] = mapped_column(
        ForeignKey("ingredients.id"), nullable=False
    )
    quantity: Mapped[float] = mapped_column(Float, nullable=False)
    unit_cost: Mapped[float] = mapped_column(Float, default=0)
    total_cost: Mapped[float] = mapped_column(Float, default=0)
    reason: Mapped[str] = mapped_column(String(120), nullable=False)
    station: Mapped[str | None] = mapped_column(String(80))
    note: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    branch: Mapped[Branch] = relationship()
    warehouse: Mapped[Warehouse | None] = relationship()
    ingredient: Mapped[Ingredient] = relationship()


class FoodCostAlert(Base):
    __tablename__ = "food_cost_alerts"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    branch_id: Mapped[str] = mapped_column(ForeignKey("branches.id"), nullable=False)
    severity: Mapped[str] = mapped_column(String(40), nullable=False)
    title: Mapped[str] = mapped_column(String(180), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    cost_impact: Mapped[float] = mapped_column(Float, default=0)
    action: Mapped[str] = mapped_column(String(120), nullable=False)
    status: Mapped[str] = mapped_column(String(40), default="open")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    branch: Mapped[Branch] = relationship()


class PosOrder(Base):
    __tablename__ = "pos_orders"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    branch_id: Mapped[str] = mapped_column(ForeignKey("branches.id"), nullable=False)
    order_code: Mapped[str] = mapped_column(String(40), nullable=False)
    table_id: Mapped[str | None] = mapped_column(ForeignKey("dining_tables.id"))
    table_session_id: Mapped[str | None] = mapped_column(
        ForeignKey("dining_table_sessions.id")
    )
    table_name: Mapped[str] = mapped_column(String(80), nullable=False)
    order_type: Mapped[str] = mapped_column(String(40), default="dine_in")
    status: Mapped[str] = mapped_column(String(40), default="serving")
    subtotal: Mapped[float] = mapped_column(Float, default=0)
    discount_amt: Mapped[float] = mapped_column(Float, default=0)
    discount_code: Mapped[str | None] = mapped_column(String(80))
    promotion_id: Mapped[str | None] = mapped_column(ForeignKey("promotions.id"))
    promotion_name: Mapped[str | None] = mapped_column(String(160))
    tax_amt: Mapped[float] = mapped_column(Float, default=0)
    total_amt: Mapped[float] = mapped_column(Float, default=0)
    payment_method: Mapped[str | None] = mapped_column(String(40))
    payment_status: Mapped[str] = mapped_column(String(40), default="unpaid")
    cash_received_amount: Mapped[float | None] = mapped_column(Float)
    cash_change_amount: Mapped[float | None] = mapped_column(Float)
    payment_reference: Mapped[str | None] = mapped_column(String(120))
    payment_requested_at: Mapped[datetime | None] = mapped_column(DateTime)
    cashier_name: Mapped[str] = mapped_column(String(120), default="Thu ngân")
    cancel_reason: Mapped[str | None] = mapped_column(String(255))
    note: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime)

    items: Mapped[list[PosOrderItem]] = relationship(
        back_populates="order", cascade="all, delete-orphan"
    )


class Promotion(Base):
    __tablename__ = "promotions"
    __table_args__ = (
        UniqueConstraint("branch_id", "code", name="uq_promotion_branch_code"),
        Index("ix_promotions_branch_status", "branch_id", "status"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    branch_id: Mapped[str] = mapped_column(ForeignKey("branches.id"), nullable=False)
    code: Mapped[str] = mapped_column(String(40), nullable=False)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    description: Mapped[str | None] = mapped_column(Text)
    discount_type: Mapped[str] = mapped_column(String(20), nullable=False)
    discount_value: Mapped[float] = mapped_column(Float, nullable=False)
    gift_items_json: Mapped[str | None] = mapped_column(Text)
    max_discount_amt: Mapped[float | None] = mapped_column(Float)
    min_order_amt: Mapped[float] = mapped_column(Float, default=0)
    starts_at: Mapped[datetime | None] = mapped_column(DateTime)
    ends_at: Mapped[datetime | None] = mapped_column(DateTime)
    start_time: Mapped[str | None] = mapped_column(String(5))
    end_time: Mapped[str | None] = mapped_column(String(5))
    status: Mapped[str] = mapped_column(String(20), default="draft")
    usage_limit: Mapped[int | None] = mapped_column(Integer)
    usage_count: Mapped[int] = mapped_column(Integer, default=0)
    applies_dine_in: Mapped[bool] = mapped_column(Boolean, default=True)
    applies_takeaway: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    branch: Mapped[Branch] = relationship()


class PromotionRedemption(Base):
    __tablename__ = "promotion_redemptions"
    __table_args__ = (UniqueConstraint("order_id", name="uq_promotion_redemption_order"),)

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    branch_id: Mapped[str] = mapped_column(ForeignKey("branches.id"), nullable=False)
    promotion_id: Mapped[str] = mapped_column(ForeignKey("promotions.id"), nullable=False)
    order_id: Mapped[str] = mapped_column(ForeignKey("pos_orders.id"), nullable=False)
    code: Mapped[str] = mapped_column(String(40), nullable=False)
    promotion_name: Mapped[str] = mapped_column(String(160), nullable=False)
    subtotal_amt: Mapped[float] = mapped_column(Float, default=0)
    discount_amt: Mapped[float] = mapped_column(Float, default=0)
    status: Mapped[str] = mapped_column(String(20), default="applied")
    applied_by: Mapped[str | None] = mapped_column(String(120))
    applied_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    released_at: Mapped[datetime | None] = mapped_column(DateTime)

    branch: Mapped[Branch] = relationship()
    promotion: Mapped[Promotion] = relationship()
    order: Mapped[PosOrder] = relationship()


class PosOrderItem(Base):
    __tablename__ = "pos_order_items"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    order_id: Mapped[str] = mapped_column(ForeignKey("pos_orders.id"), nullable=False)
    menu_item_id: Mapped[str | None] = mapped_column(ForeignKey("menu_items.id"))
    item_name: Mapped[str] = mapped_column(String(160), nullable=False)
    quantity: Mapped[int] = mapped_column(Integer, default=1)
    unit_price: Mapped[float] = mapped_column(Float, default=0)
    note: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    order: Mapped[PosOrder] = relationship(back_populates="items")
    menu_item: Mapped[MenuItem | None] = relationship()


class PosPayment(Base):
    __tablename__ = "pos_payments"
    __table_args__ = (
        UniqueConstraint("payment_code", name="uq_pos_payment_code"),
        UniqueConstraint("sepay_transaction_id", name="uq_pos_payment_sepay_transaction"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    order_id: Mapped[str] = mapped_column(ForeignKey("pos_orders.id"), nullable=False)
    provider: Mapped[str] = mapped_column(String(40), default="sepay")
    payment_code: Mapped[str] = mapped_column(String(80), nullable=False)
    expected_amount: Mapped[float] = mapped_column(Float, nullable=False)
    received_amount: Mapped[float | None] = mapped_column(Float)
    status: Mapped[str] = mapped_column(String(40), default="pending")
    sepay_transaction_id: Mapped[str | None] = mapped_column(String(80))
    sepay_reference_code: Mapped[str | None] = mapped_column(String(120))
    expires_at: Mapped[datetime] = mapped_column(DateTime, nullable=False)
    paid_at: Mapped[datetime | None] = mapped_column(DateTime)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    order: Mapped[PosOrder] = relationship()

