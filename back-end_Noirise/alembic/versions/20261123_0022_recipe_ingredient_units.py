"""Preserve recipe entry units alongside stock-base quantities.

Revision ID: 20261123_0022
Revises: 20261122_0021
"""

from alembic import op
import sqlalchemy as sa


revision = "20261123_0022"
down_revision = "20261122_0021"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("recipe_ingredients", sa.Column("recipe_unit_id", sa.String(36)))
    op.add_column("recipe_ingredients", sa.Column("recipe_quantity", sa.Float()))
    op.create_foreign_key(
        "fk_recipe_ingredients_recipe_unit_id_units",
        "recipe_ingredients",
        "units",
        ["recipe_unit_id"],
        ["id"],
    )
    op.execute("UPDATE recipe_ingredients SET recipe_quantity=quantity WHERE recipe_quantity IS NULL")
    op.execute(
        "UPDATE recipe_ingredients SET recipe_unit_id=("
        "SELECT COALESCE(ingredients.recipe_unit_id, ingredients.unit_id) "
        "FROM ingredients WHERE ingredients.id=recipe_ingredients.ingredient_id"
        ") WHERE recipe_unit_id IS NULL"
    )


def downgrade() -> None:
    op.drop_constraint("fk_recipe_ingredients_recipe_unit_id_units", "recipe_ingredients", type_="foreignkey")
    op.drop_column("recipe_ingredients", "recipe_quantity")
    op.drop_column("recipe_ingredients", "recipe_unit_id")
