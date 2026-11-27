"""Add the standard packet unit.

Revision ID: 20261122_0021
Revises: 20261121_0020
"""

from alembic import op


revision = "20261122_0021"
down_revision = "20261121_0020"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute(
        """
        INSERT INTO units (id, name, symbol, dimension, ratio_to_dimension_base)
        SELECT 'unit-packet-standard', 'Gói', 'gói', 'pack', 1
        WHERE NOT EXISTS (SELECT 1 FROM units WHERE symbol = 'gói')
        """
    )


def downgrade() -> None:
    op.execute("DELETE FROM units WHERE id = 'unit-packet-standard'")
