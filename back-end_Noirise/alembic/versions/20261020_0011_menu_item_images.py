"""Add image URL to menu items.

Revision ID: 20261020_0011
Revises: 20261019_0010
"""

from alembic import op
import sqlalchemy as sa


revision = "20261020_0011"
down_revision = "20261019_0010"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "menu_items",
        sa.Column("image_url", sa.String(length=500), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("menu_items", "image_url")
