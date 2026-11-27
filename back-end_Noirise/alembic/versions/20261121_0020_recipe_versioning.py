"""recipe versions, yield, and preparation loss

Revision ID: 20261121_0020
Revises: 20261117_0019
Create Date: 2026-11-21
"""

from alembic import op
import sqlalchemy as sa


revision = "20261121_0020"
down_revision = "20261117_0019"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("recipes", sa.Column("version", sa.Integer(), nullable=False, server_default="1"))
    op.add_column("recipes", sa.Column("status", sa.String(length=24), nullable=False, server_default="active"))
    op.add_column("recipes", sa.Column("yield_quantity", sa.Float(), nullable=False, server_default="1"))
    op.add_column("recipes", sa.Column("yield_unit", sa.String(length=40), nullable=False, server_default="phần"))
    op.add_column("recipes", sa.Column("effective_from", sa.DateTime(), nullable=True))
    op.add_column("recipes", sa.Column("approved_at", sa.DateTime(), nullable=True))
    op.add_column("recipes", sa.Column("approved_by", sa.String(length=120), nullable=True))
    op.add_column("recipes", sa.Column("supersedes_recipe_id", sa.String(length=36), nullable=True))
    op.create_foreign_key(
        "fk_recipes_supersedes_recipe",
        "recipes",
        "recipes",
        ["supersedes_recipe_id"],
        ["id"],
    )
    op.create_unique_constraint(
        "uq_recipe_menu_version",
        "recipes",
        ["branch_id", "menu_item_id", "version"],
    )
    op.add_column(
        "recipe_ingredients",
        sa.Column("waste_percent", sa.Float(), nullable=False, server_default="0"),
    )


def downgrade() -> None:
    op.drop_column("recipe_ingredients", "waste_percent")
    op.drop_constraint("uq_recipe_menu_version", "recipes", type_="unique")
    op.drop_constraint("fk_recipes_supersedes_recipe", "recipes", type_="foreignkey")
    for column in (
        "supersedes_recipe_id",
        "approved_by",
        "approved_at",
        "effective_from",
        "yield_unit",
        "yield_quantity",
        "status",
        "version",
    ):
        op.drop_column("recipes", column)
