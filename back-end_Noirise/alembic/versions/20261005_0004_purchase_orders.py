"""purchase orders and supplier collaboration

Revision ID: 20261005_0004
Revises: 20261005_0003
Create Date: 2026-10-05
"""

from alembic import op
import sqlalchemy as sa

revision = "20261005_0004"
down_revision = "20261005_0003"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "purchase_orders",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("branch_id", sa.String(length=36), sa.ForeignKey("branches.id"), nullable=False),
        sa.Column("warehouse_id", sa.String(length=36), sa.ForeignKey("warehouses.id"), nullable=False),
        sa.Column("supplier_id", sa.String(length=36), sa.ForeignKey("suppliers.id"), nullable=True),
        sa.Column("order_no", sa.String(length=40), nullable=False, unique=True),
        sa.Column("status", sa.String(length=40), nullable=True, server_default="draft"),
        sa.Column("source_channel", sa.String(length=40), nullable=True, server_default="zalo_link"),
        sa.Column("supplier_name", sa.String(length=160), nullable=True),
        sa.Column("contact_name", sa.String(length=120), nullable=True),
        sa.Column("contact_phone", sa.String(length=40), nullable=True),
        sa.Column("needed_at", sa.DateTime(), nullable=True),
        sa.Column("delivery_note", sa.Text(), nullable=True),
        sa.Column("note", sa.Text(), nullable=True),
        sa.Column("created_by", sa.String(length=120), nullable=True),
        sa.Column("sent_at", sa.DateTime(), nullable=True),
        sa.Column("supplier_viewed_at", sa.DateTime(), nullable=True),
        sa.Column("supplier_confirmed_at", sa.DateTime(), nullable=True),
        sa.Column("received_at", sa.DateTime(), nullable=True),
        sa.Column("received_document_id", sa.String(length=36), sa.ForeignKey("stock_documents.id"), nullable=True),
        sa.Column("public_token", sa.String(length=120), nullable=True, unique=True),
        sa.Column("invoice_no", sa.String(length=80), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=True),
        sa.Column("updated_at", sa.DateTime(), nullable=True),
    )
    op.create_table(
        "purchase_order_lines",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("purchase_order_id", sa.String(length=36), sa.ForeignKey("purchase_orders.id"), nullable=False),
        sa.Column("ingredient_id", sa.String(length=36), sa.ForeignKey("ingredients.id"), nullable=False),
        sa.Column("unit_id", sa.String(length=36), sa.ForeignKey("units.id"), nullable=False),
        sa.Column("ordered_qty", sa.Float(), nullable=False),
        sa.Column("confirmed_qty", sa.Float(), nullable=True),
        sa.Column("received_qty", sa.Float(), nullable=True),
        sa.Column("proposed_unit_price", sa.Float(), nullable=True, server_default="0"),
        sa.Column("confirmed_unit_price", sa.Float(), nullable=True),
        sa.Column("status", sa.String(length=40), nullable=True, server_default="pending"),
        sa.Column("note", sa.Text(), nullable=True),
        sa.Column("supplier_note", sa.Text(), nullable=True),
    )


def downgrade() -> None:
    op.drop_table("purchase_order_lines")
    op.drop_table("purchase_orders")
