"""inventory ingredient business model

Revision ID: 20261003_0002
Revises: 20261002_0001
Create Date: 2026-10-03
"""

from alembic import op
import sqlalchemy as sa

revision = "20261003_0002"
down_revision = "20261002_0001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "units",
        sa.Column("dimension", sa.String(length=40), nullable=True, server_default="count"),
    )
    op.add_column(
        "units",
        sa.Column("ratio_to_dimension_base", sa.Float(), nullable=True, server_default="1"),
    )

    op.add_column("ingredients", sa.Column("recipe_unit_id", sa.String(length=36), nullable=True))
    op.add_column(
        "ingredients",
        sa.Column("allow_fraction", sa.Boolean(), nullable=True, server_default=sa.true()),
    )
    op.add_column(
        "ingredients",
        sa.Column("quantity_precision", sa.Integer(), nullable=True, server_default="3"),
    )
    op.add_column(
        "ingredients",
        sa.Column("track_lot", sa.Boolean(), nullable=True, server_default=sa.false()),
    )
    op.add_column(
        "ingredients",
        sa.Column("track_expiry", sa.Boolean(), nullable=True, server_default=sa.false()),
    )
    op.add_column("ingredients", sa.Column("shelf_life_days_default", sa.Integer(), nullable=True))
    op.add_column("ingredients", sa.Column("expiry_alert_days", sa.Integer(), nullable=True))
    op.add_column("ingredients", sa.Column("storage_instruction", sa.String(length=160), nullable=True))
    op.add_column(
        "ingredients",
        sa.Column("status", sa.String(length=40), nullable=True, server_default="active"),
    )

    op.create_table(
        "ingredient_unit_conversions",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("ingredient_id", sa.String(length=36), sa.ForeignKey("ingredients.id"), nullable=False),
        sa.Column("from_unit_id", sa.String(length=36), sa.ForeignKey("units.id"), nullable=False),
        sa.Column("to_unit_id", sa.String(length=36), sa.ForeignKey("units.id"), nullable=False),
        sa.Column("factor", sa.Float(), nullable=False),
        sa.Column("effective_from", sa.DateTime(), nullable=True),
        sa.Column("effective_to", sa.DateTime(), nullable=True),
    )
    op.create_table(
        "ingredient_warehouse_settings",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("branch_id", sa.String(length=36), sa.ForeignKey("branches.id"), nullable=False),
        sa.Column("ingredient_id", sa.String(length=36), sa.ForeignKey("ingredients.id"), nullable=False),
        sa.Column("warehouse_id", sa.String(length=36), sa.ForeignKey("warehouses.id"), nullable=False),
        sa.Column("default_location_id", sa.String(length=36), sa.ForeignKey("storage_locations.id"), nullable=True),
        sa.Column("min_qty", sa.Float(), nullable=True),
        sa.Column("target_qty", sa.Float(), nullable=True),
        sa.Column("max_qty", sa.Float(), nullable=True),
        sa.Column("reorder_point", sa.Float(), nullable=True),
        sa.Column("preferred_supplier_id", sa.String(length=36), sa.ForeignKey("suppliers.id"), nullable=True),
        sa.Column("is_enabled", sa.Boolean(), nullable=True, server_default=sa.true()),
        sa.UniqueConstraint("ingredient_id", "warehouse_id", name="uq_ingredient_warehouse_setting_scope"),
    )
    op.create_table(
        "supplier_ingredients",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("supplier_id", sa.String(length=36), sa.ForeignKey("suppliers.id"), nullable=False),
        sa.Column("ingredient_id", sa.String(length=36), sa.ForeignKey("ingredients.id"), nullable=False),
        sa.Column("supplier_sku", sa.String(length=80), nullable=True),
        sa.Column("purchase_unit_id", sa.String(length=36), sa.ForeignKey("units.id"), nullable=True),
        sa.Column("pack_to_base_factor", sa.Float(), nullable=True, server_default="1"),
        sa.Column("minimum_order_qty", sa.Float(), nullable=True),
        sa.Column("lead_time_days", sa.Integer(), nullable=True),
        sa.Column("last_purchase_price", sa.Float(), nullable=True),
        sa.Column("currency", sa.String(length=12), nullable=True, server_default="VND"),
        sa.Column("is_preferred", sa.Boolean(), nullable=True, server_default=sa.false()),
        sa.UniqueConstraint("supplier_id", "ingredient_id", "purchase_unit_id", name="uq_supplier_ingredient_pack"),
    )
    op.create_table(
        "supplier_price_history",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("supplier_ingredient_id", sa.String(length=36), sa.ForeignKey("supplier_ingredients.id"), nullable=False),
        sa.Column("price", sa.Float(), nullable=False),
        sa.Column("effective_from", sa.DateTime(), nullable=True),
        sa.Column("effective_to", sa.DateTime(), nullable=True),
    )
    op.create_table(
        "inventory_lots",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("ingredient_id", sa.String(length=36), sa.ForeignKey("ingredients.id"), nullable=False),
        sa.Column("lot_no", sa.String(length=80), nullable=False),
        sa.Column("manufacture_date", sa.DateTime(), nullable=True),
        sa.Column("received_date", sa.DateTime(), nullable=True),
        sa.Column("expiry_date", sa.DateTime(), nullable=True),
        sa.Column("status", sa.String(length=40), nullable=True, server_default="available"),
        sa.UniqueConstraint("ingredient_id", "lot_no", name="uq_inventory_lot_no"),
    )

    op.add_column("stock_balances", sa.Column("location_id", sa.String(length=36), nullable=True))
    op.add_column("stock_balances", sa.Column("lot_id", sa.String(length=36), nullable=True))
    op.add_column(
        "stock_balances",
        sa.Column("reserved_quantity", sa.Float(), nullable=True, server_default="0"),
    )

    op.add_column("stock_documents", sa.Column("occurred_at", sa.DateTime(), nullable=True))
    op.add_column("stock_documents", sa.Column("reference_type", sa.String(length=80), nullable=True))
    op.add_column("stock_documents", sa.Column("reference_id", sa.String(length=80), nullable=True))
    op.add_column("stock_documents", sa.Column("reason_code", sa.String(length=80), nullable=True))
    op.add_column("stock_documents", sa.Column("reversal_of_id", sa.String(length=36), nullable=True))
    op.add_column("stock_documents", sa.Column("idempotency_key", sa.String(length=120), nullable=True))

    op.add_column("stock_document_lines", sa.Column("source_unit_id", sa.String(length=36), nullable=True))
    op.add_column("stock_document_lines", sa.Column("source_quantity", sa.Float(), nullable=True))
    op.add_column(
        "stock_document_lines",
        sa.Column("conversion_factor", sa.Float(), nullable=True, server_default="1"),
    )

    op.add_column("inventory_movements", sa.Column("warehouse_id", sa.String(length=36), nullable=True))
    op.add_column("inventory_movements", sa.Column("document_id", sa.String(length=36), nullable=True))
    op.add_column("inventory_movements", sa.Column("from_location_id", sa.String(length=36), nullable=True))
    op.add_column("inventory_movements", sa.Column("to_location_id", sa.String(length=36), nullable=True))
    op.add_column("inventory_movements", sa.Column("lot_id", sa.String(length=36), nullable=True))
    op.add_column("inventory_movements", sa.Column("quantity_base", sa.Float(), nullable=True))
    op.add_column("inventory_movements", sa.Column("source_unit_id", sa.String(length=36), nullable=True))
    op.add_column("inventory_movements", sa.Column("source_quantity", sa.Float(), nullable=True))
    op.add_column(
        "inventory_movements",
        sa.Column("conversion_factor", sa.Float(), nullable=True, server_default="1"),
    )


def downgrade() -> None:
    for column in [
        "conversion_factor",
        "source_quantity",
        "source_unit_id",
        "quantity_base",
        "lot_id",
        "to_location_id",
        "from_location_id",
        "document_id",
        "warehouse_id",
    ]:
        op.drop_column("inventory_movements", column)

    for column in ["conversion_factor", "source_quantity", "source_unit_id"]:
        op.drop_column("stock_document_lines", column)

    for column in ["idempotency_key", "reversal_of_id", "reason_code", "reference_id", "reference_type", "occurred_at"]:
        op.drop_column("stock_documents", column)

    for column in ["reserved_quantity", "lot_id", "location_id"]:
        op.drop_column("stock_balances", column)

    op.drop_table("inventory_lots")
    op.drop_table("supplier_price_history")
    op.drop_table("supplier_ingredients")
    op.drop_table("ingredient_warehouse_settings")
    op.drop_table("ingredient_unit_conversions")

    for column in [
        "status",
        "storage_instruction",
        "expiry_alert_days",
        "shelf_life_days_default",
        "track_expiry",
        "track_lot",
        "quantity_precision",
        "allow_fraction",
        "recipe_unit_id",
    ]:
        op.drop_column("ingredients", column)

    op.drop_column("units", "ratio_to_dimension_base")
    op.drop_column("units", "dimension")
