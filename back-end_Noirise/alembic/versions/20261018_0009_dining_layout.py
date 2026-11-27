"""Add dining areas and tables.

Revision ID: 20261018_0009
Revises: 20261017_0008
"""

from alembic import op
import sqlalchemy as sa


revision = "20261018_0009"
down_revision = "20261017_0008"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "dining_areas",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column(
            "branch_id",
            sa.String(length=36),
            sa.ForeignKey("branches.id"),
            nullable=False,
        ),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("code", sa.String(length=40), nullable=False),
        sa.Column("display_order", sa.Integer(), nullable=True),
        sa.Column("active", sa.Boolean(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=True),
        sa.UniqueConstraint(
            "branch_id", "code", name="uq_dining_area_branch_code"
        ),
    )
    op.create_table(
        "dining_tables",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column(
            "branch_id",
            sa.String(length=36),
            sa.ForeignKey("branches.id"),
            nullable=False,
        ),
        sa.Column(
            "area_id",
            sa.String(length=36),
            sa.ForeignKey("dining_areas.id"),
            nullable=False,
        ),
        sa.Column("code", sa.String(length=40), nullable=False),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("capacity", sa.Integer(), nullable=True),
        sa.Column("status", sa.String(length=40), nullable=True),
        sa.Column("display_order", sa.Integer(), nullable=True),
        sa.Column("active", sa.Boolean(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=True),
        sa.Column("updated_at", sa.DateTime(), nullable=True),
        sa.UniqueConstraint(
            "branch_id", "code", name="uq_dining_table_branch_code"
        ),
    )


def downgrade() -> None:
    op.drop_table("dining_tables")
    op.drop_table("dining_areas")
