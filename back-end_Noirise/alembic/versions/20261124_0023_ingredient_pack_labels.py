"""Store manually declared ingredient packing labels.

Revision ID: 20261124_0023
Revises: 20261123_0022
"""

from alembic import op
import sqlalchemy as sa


revision = "20261124_0023"
down_revision = "20261123_0022"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("ingredient_unit_conversions", sa.Column("label", sa.String(length=160)))


def downgrade() -> None:
    op.drop_column("ingredient_unit_conversions", "label")
