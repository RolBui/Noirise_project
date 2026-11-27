"""Scope direct waste records to a warehouse.

Revision ID: 20261117_0019
Revises: 20261117_0018
"""

from alembic import op
import sqlalchemy as sa


revision = "20261117_0019"
down_revision = "20261117_0018"
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table("waste_records") as batch_op:
        batch_op.add_column(
            sa.Column("warehouse_id", sa.String(length=36), nullable=True)
        )
        batch_op.create_foreign_key(
            "fk_waste_records_warehouse_id",
            "warehouses",
            ["warehouse_id"],
            ["id"],
        )


def downgrade() -> None:
    with op.batch_alter_table("waste_records") as batch_op:
        batch_op.drop_constraint(
            "fk_waste_records_warehouse_id", type_="foreignkey"
        )
        batch_op.drop_column("warehouse_id")
