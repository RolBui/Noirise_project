"""Allow purchase orders to contain free-text item lines.

Revision ID: 20261015_0006
Revises: 20261008_0005
"""

from alembic import op


revision = "20261015_0006"
down_revision = "20261008_0005"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute(
        "ALTER TABLE purchase_order_lines "
        "ADD COLUMN IF NOT EXISTS ingredient_name VARCHAR(160)"
    )
    op.execute(
        "ALTER TABLE purchase_order_lines "
        "ADD COLUMN IF NOT EXISTS unit_name VARCHAR(40)"
    )
    op.alter_column("purchase_order_lines", "ingredient_id", nullable=True)
    op.alter_column("purchase_order_lines", "unit_id", nullable=True)


def downgrade() -> None:
    op.alter_column("purchase_order_lines", "unit_id", nullable=False)
    op.alter_column("purchase_order_lines", "ingredient_id", nullable=False)
    op.drop_column("purchase_order_lines", "unit_name")
    op.drop_column("purchase_order_lines", "ingredient_name")
