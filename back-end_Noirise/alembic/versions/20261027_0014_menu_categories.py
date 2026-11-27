"""Add two-level menu categories.

Revision ID: 20261027_0014
Revises: 20261022_0013
"""

from alembic import op
import sqlalchemy as sa


revision = "20261027_0014"
down_revision = "20261022_0013"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "menu_categories",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("branch_id", sa.String(length=36), sa.ForeignKey("branches.id"), nullable=False),
        sa.Column("parent_id", sa.String(length=36), sa.ForeignKey("menu_categories.id"), nullable=True),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("code", sa.String(length=80), nullable=False),
        sa.Column("display_order", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("created_at", sa.DateTime(), nullable=True),
        sa.UniqueConstraint("branch_id", "code", name="uq_menu_category_branch_code"),
    )
    with op.batch_alter_table("menu_items") as batch_op:
        batch_op.add_column(
            sa.Column("category_id", sa.String(length=36), nullable=True),
        )
        batch_op.create_foreign_key(
            "fk_menu_items_category_id",
            "menu_categories",
            ["category_id"],
            ["id"],
        )


def downgrade() -> None:
    with op.batch_alter_table("menu_items") as batch_op:
        batch_op.drop_constraint("fk_menu_items_category_id", type_="foreignkey")
        batch_op.drop_column("category_id")
    op.drop_table("menu_categories")
