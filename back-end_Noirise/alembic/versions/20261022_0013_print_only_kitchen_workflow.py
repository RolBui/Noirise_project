"""Replace kitchen production states with a print-only order workflow.

Revision ID: 20261022_0013
Revises: 20261021_0012
"""

from alembic import op
import sqlalchemy as sa


revision = "20261022_0013"
down_revision = "20261021_0012"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Production-state events came from the retired KDS interaction model.
    # Ticket creation and print events remain as the operational audit trail.
    op.execute(
        "DELETE FROM kitchen_ticket_events "
        "WHERE event_type IN ('item_status_changed', 'item_remake_requested')"
    )

    op.drop_column("kitchen_ticket_events", "to_status")
    op.drop_column("kitchen_ticket_events", "from_status")

    op.drop_column("kitchen_ticket_items", "served_at")
    op.drop_column("kitchen_ticket_items", "ready_at")
    op.drop_column("kitchen_ticket_items", "started_at")
    op.drop_column("kitchen_ticket_items", "status")

    op.drop_column("kitchen_tickets", "served_at")
    op.drop_column("kitchen_tickets", "ready_at")
    op.drop_column("kitchen_tickets", "status")


def downgrade() -> None:
    op.add_column(
        "kitchen_tickets",
        sa.Column("status", sa.String(length=40), nullable=True),
    )
    op.add_column(
        "kitchen_tickets",
        sa.Column("ready_at", sa.DateTime(), nullable=True),
    )
    op.add_column(
        "kitchen_tickets",
        sa.Column("served_at", sa.DateTime(), nullable=True),
    )
    op.execute("UPDATE kitchen_tickets SET status = 'waiting'")

    op.add_column(
        "kitchen_ticket_items",
        sa.Column("status", sa.String(length=40), nullable=True),
    )
    op.add_column(
        "kitchen_ticket_items",
        sa.Column("started_at", sa.DateTime(), nullable=True),
    )
    op.add_column(
        "kitchen_ticket_items",
        sa.Column("ready_at", sa.DateTime(), nullable=True),
    )
    op.add_column(
        "kitchen_ticket_items",
        sa.Column("served_at", sa.DateTime(), nullable=True),
    )
    op.execute("UPDATE kitchen_ticket_items SET status = 'waiting'")

    op.add_column(
        "kitchen_ticket_events",
        sa.Column("from_status", sa.String(length=40), nullable=True),
    )
    op.add_column(
        "kitchen_ticket_events",
        sa.Column("to_status", sa.String(length=40), nullable=True),
    )

