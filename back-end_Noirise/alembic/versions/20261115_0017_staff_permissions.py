"""Add delegated permissions for restaurant memberships.

Revision ID: 20261115_0017
Revises: 20261115_0016
"""

from alembic import op
import sqlalchemy as sa


revision = "20261115_0017"
down_revision = "20261115_0016"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "restaurant_membership_permissions",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("membership_id", sa.String(length=36), nullable=False),
        sa.Column("permission_code", sa.String(length=80), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.ForeignKeyConstraint(
            ["membership_id"],
            ["restaurant_memberships.id"],
            ondelete="CASCADE",
        ),
        sa.UniqueConstraint(
            "membership_id",
            "permission_code",
            name="uq_restaurant_membership_permission",
        ),
    )


def downgrade() -> None:
    op.drop_table("restaurant_membership_permissions")
