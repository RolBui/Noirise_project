"""stock count sessions

Revision ID: 20261005_0003
Revises: 20261003_0002
Create Date: 2026-10-05
"""

from alembic import op
import sqlalchemy as sa

revision = "20261005_0003"
down_revision = "20261003_0002"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "stock_count_sessions",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("branch_id", sa.String(length=36), sa.ForeignKey("branches.id"), nullable=False),
        sa.Column("warehouse_id", sa.String(length=36), sa.ForeignKey("warehouses.id"), nullable=False),
        sa.Column("adjustment_document_id", sa.String(length=36), sa.ForeignKey("stock_documents.id"), nullable=True),
        sa.Column("session_no", sa.String(length=40), nullable=False, unique=True),
        sa.Column("status", sa.String(length=40), nullable=True, server_default="draft"),
        sa.Column("area", sa.String(length=120), nullable=True, server_default="Tất cả khu"),
        sa.Column("method", sa.String(length=120), nullable=True, server_default="Theo kệ + quét mã"),
        sa.Column("assignee", sa.String(length=120), nullable=True),
        sa.Column("note", sa.Text(), nullable=True),
        sa.Column("created_by", sa.String(length=120), nullable=True),
        sa.Column("posted_by", sa.String(length=120), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=True),
        sa.Column("posted_at", sa.DateTime(), nullable=True),
    )
    op.create_table(
        "stock_count_lines",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("session_id", sa.String(length=36), sa.ForeignKey("stock_count_sessions.id"), nullable=False),
        sa.Column("ingredient_id", sa.String(length=36), sa.ForeignKey("ingredients.id"), nullable=False),
        sa.Column("location_id", sa.String(length=36), sa.ForeignKey("storage_locations.id"), nullable=True),
        sa.Column("expected_qty", sa.Float(), nullable=True, server_default="0"),
        sa.Column("counted_qty", sa.Float(), nullable=True),
        sa.Column("unit_cost", sa.Float(), nullable=True, server_default="0"),
        sa.Column("note", sa.Text(), nullable=True),
        sa.Column("counted_at", sa.DateTime(), nullable=True),
        sa.UniqueConstraint("session_id", "ingredient_id", name="uq_stock_count_line_ingredient"),
    )


def downgrade() -> None:
    op.drop_table("stock_count_lines")
    op.drop_table("stock_count_sessions")
