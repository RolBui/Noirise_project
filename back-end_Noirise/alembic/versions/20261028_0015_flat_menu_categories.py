"""Flatten menu categories to one level.

Revision ID: 20261028_0015
Revises: 20261027_0014
"""

from alembic import op
import sqlalchemy as sa


revision = "20261028_0015"
down_revision = "20261027_0014"
branch_labels = None
depends_on = None


def upgrade() -> None:
    connection = op.get_bind()
    parent_rows = connection.execute(
        sa.text(
            "SELECT id, active FROM menu_categories "
            "WHERE parent_id IS NULL AND id IN "
            "(SELECT DISTINCT parent_id FROM menu_categories WHERE parent_id IS NOT NULL)"
        )
    ).mappings().all()

    for parent in parent_rows:
        if not parent["active"]:
            connection.execute(
                sa.text("UPDATE menu_categories SET active=false WHERE parent_id=:parent_id"),
                {"parent_id": parent["id"]},
            )

    connection.execute(sa.text("UPDATE menu_categories SET parent_id=NULL"))
    for parent in parent_rows:
        referenced = connection.execute(
            sa.text("SELECT 1 FROM menu_items WHERE category_id=:id LIMIT 1"),
            {"id": parent["id"]},
        ).first()
        if not referenced:
            connection.execute(
                sa.text("DELETE FROM menu_categories WHERE id=:id"),
                {"id": parent["id"]},
            )

    inspector = sa.inspect(connection)
    foreign_keys = inspector.get_foreign_keys("menu_categories")
    with op.batch_alter_table("menu_categories") as batch_op:
        for foreign_key in foreign_keys:
            if foreign_key.get("constrained_columns") == ["parent_id"] and foreign_key.get("name"):
                batch_op.drop_constraint(foreign_key["name"], type_="foreignkey")
        batch_op.drop_column("parent_id")


def downgrade() -> None:
    with op.batch_alter_table("menu_categories") as batch_op:
        batch_op.add_column(sa.Column("parent_id", sa.String(length=36), nullable=True))
        batch_op.create_foreign_key(
            "fk_menu_categories_parent_id",
            "menu_categories",
            ["parent_id"],
            ["id"],
        )
