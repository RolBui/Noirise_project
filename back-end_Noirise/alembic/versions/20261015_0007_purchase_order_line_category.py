"""Store a category snapshot for purchase order lines.

Revision ID: 20261015_0007
Revises: 20261015_0006
"""

from alembic import op


revision = "20261015_0007"
down_revision = "20261015_0006"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute(
        "ALTER TABLE purchase_order_lines "
        "ADD COLUMN IF NOT EXISTS category_name VARCHAR(80)"
    )


def downgrade() -> None:
    op.drop_column("purchase_order_lines", "category_name")
