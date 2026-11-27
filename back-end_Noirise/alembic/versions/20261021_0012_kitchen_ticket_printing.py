"""Track kitchen ticket printing.

Revision ID: 20261021_0012
Revises: 20261020_0011
"""

from alembic import op
import sqlalchemy as sa


revision = "20261021_0012"
down_revision = "20261020_0011"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "kitchen_tickets",
        sa.Column(
            "print_status",
            sa.String(length=40),
            nullable=False,
            server_default="pending",
        ),
    )
    op.add_column(
        "kitchen_tickets",
        sa.Column(
            "print_count",
            sa.Integer(),
            nullable=False,
            server_default="0",
        ),
    )
    op.add_column(
        "kitchen_tickets",
        sa.Column("printed_at", sa.DateTime(), nullable=True),
    )
    op.add_column(
        "kitchen_tickets",
        sa.Column("last_printed_by", sa.String(length=120), nullable=True),
    )

    # Orders that predate this workflow must not reappear as brand-new print jobs.
    op.execute(
        "UPDATE kitchen_tickets "
        "SET print_status = 'printed', print_count = 1, printed_at = updated_at"
    )


def downgrade() -> None:
    op.drop_column("kitchen_tickets", "last_printed_by")
    op.drop_column("kitchen_tickets", "printed_at")
    op.drop_column("kitchen_tickets", "print_count")
    op.drop_column("kitchen_tickets", "print_status")
