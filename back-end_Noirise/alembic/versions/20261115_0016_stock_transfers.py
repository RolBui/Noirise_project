"""Add internal warehouse transfer workflow.

Revision ID: 20261115_0016
Revises: 20261028_0015
"""

from alembic import op
import sqlalchemy as sa


revision = "20261115_0016"
down_revision = "20261028_0015"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "stock_transfers",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("transfer_no", sa.String(length=40), nullable=False, unique=True),
        sa.Column("source_branch_id", sa.String(length=36), nullable=False),
        sa.Column("destination_branch_id", sa.String(length=36), nullable=False),
        sa.Column("source_warehouse_id", sa.String(length=36), nullable=False),
        sa.Column("destination_warehouse_id", sa.String(length=36), nullable=False),
        sa.Column("source_document_id", sa.String(length=36), nullable=True),
        sa.Column("destination_document_id", sa.String(length=36), nullable=True),
        sa.Column("status", sa.String(length=40), nullable=False, server_default="draft"),
        sa.Column("priority", sa.String(length=20), nullable=False, server_default="normal"),
        sa.Column("reason", sa.String(length=160), nullable=False, server_default="Điều chuyển nội bộ"),
        sa.Column("note", sa.Text(), nullable=True),
        sa.Column("created_by", sa.String(length=120), nullable=True),
        sa.Column("dispatched_by", sa.String(length=120), nullable=True),
        sa.Column("received_by", sa.String(length=120), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("dispatched_at", sa.DateTime(), nullable=True),
        sa.Column("received_at", sa.DateTime(), nullable=True),
        sa.ForeignKeyConstraint(["source_branch_id"], ["branches.id"]),
        sa.ForeignKeyConstraint(["destination_branch_id"], ["branches.id"]),
        sa.ForeignKeyConstraint(["source_warehouse_id"], ["warehouses.id"]),
        sa.ForeignKeyConstraint(["destination_warehouse_id"], ["warehouses.id"]),
        sa.ForeignKeyConstraint(["source_document_id"], ["stock_documents.id"]),
        sa.ForeignKeyConstraint(["destination_document_id"], ["stock_documents.id"]),
    )
    op.create_table(
        "stock_transfer_lines",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("transfer_id", sa.String(length=36), nullable=False),
        sa.Column("ingredient_id", sa.String(length=36), nullable=False),
        sa.Column("quantity", sa.Float(), nullable=False),
        sa.Column("received_quantity", sa.Float(), nullable=True),
        sa.Column("unit_cost", sa.Float(), nullable=False, server_default="0"),
        sa.Column("note", sa.Text(), nullable=True),
        sa.ForeignKeyConstraint(["transfer_id"], ["stock_transfers.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["ingredient_id"], ["ingredients.id"]),
    )


def downgrade() -> None:
    op.drop_table("stock_transfer_lines")
    op.drop_table("stock_transfers")
