"""Keep draft receipt package declarations on their document lines.

Revision ID: 20261126_0024
Revises: 20261124_0023
"""

from alembic import op
import sqlalchemy as sa


revision = "20261126_0024"
down_revision = "20261124_0023"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "stock_document_lines",
        sa.Column("package_inner_unit_id", sa.String(length=36), nullable=True),
    )
    op.add_column(
        "stock_document_lines",
        sa.Column("package_units_per_purchase", sa.Float(), nullable=True),
    )
    op.add_column(
        "stock_document_lines",
        sa.Column("package_base_quantity_per_inner", sa.Float(), nullable=True),
    )
    op.add_column(
        "stock_document_lines",
        sa.Column("package_label", sa.String(length=160), nullable=True),
    )
    op.create_foreign_key(
        "fk_stock_document_lines_package_inner_unit",
        "stock_document_lines",
        "units",
        ["package_inner_unit_id"],
        ["id"],
    )


def downgrade() -> None:
    op.drop_constraint(
        "fk_stock_document_lines_package_inner_unit",
        "stock_document_lines",
        type_="foreignkey",
    )
    op.drop_column("stock_document_lines", "package_label")
    op.drop_column("stock_document_lines", "package_base_quantity_per_inner")
    op.drop_column("stock_document_lines", "package_units_per_purchase")
    op.drop_column("stock_document_lines", "package_inner_unit_id")
