"""Add POS shift tables and dining sessions.

Revision ID: 20261019_0010
Revises: 20261018_0009
"""

from alembic import op
import sqlalchemy as sa


revision = "20261019_0010"
down_revision = "20261018_0009"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "dining_tables",
        sa.Column("table_type", sa.String(length=40), nullable=True),
    )
    op.add_column(
        "dining_tables",
        sa.Column("service_active", sa.Boolean(), nullable=True),
    )
    op.add_column(
        "dining_tables",
        sa.Column("temporary_expires_at", sa.DateTime(), nullable=True),
    )
    op.execute("UPDATE dining_tables SET table_type='permanent' WHERE table_type IS NULL")
    op.execute("UPDATE dining_tables SET service_active=true WHERE service_active IS NULL")

    op.create_table(
        "dining_table_sessions",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("branch_id", sa.String(length=36), sa.ForeignKey("branches.id"), nullable=False),
        sa.Column("table_id", sa.String(length=36), sa.ForeignKey("dining_tables.id"), nullable=False),
        sa.Column("status", sa.String(length=40), nullable=True),
        sa.Column("covers", sa.Integer(), nullable=True),
        sa.Column("guest_name", sa.String(length=120), nullable=True),
        sa.Column("guest_phone", sa.String(length=40), nullable=True),
        sa.Column("server_name", sa.String(length=120), nullable=True),
        sa.Column("note", sa.Text(), nullable=True),
        sa.Column("opened_at", sa.DateTime(), nullable=True),
        sa.Column("closed_at", sa.DateTime(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=True),
        sa.Column("updated_at", sa.DateTime(), nullable=True),
    )
    op.create_index(
        "ix_dining_table_sessions_table_status",
        "dining_table_sessions",
        ["table_id", "status"],
    )
    op.add_column(
        "kitchen_tickets",
        sa.Column("table_id", sa.String(length=36), sa.ForeignKey("dining_tables.id"), nullable=True),
    )
    op.add_column(
        "kitchen_tickets",
        sa.Column(
            "table_session_id",
            sa.String(length=36),
            sa.ForeignKey("dining_table_sessions.id"),
            nullable=True,
        ),
    )
    op.add_column(
        "kitchen_ticket_items",
        sa.Column("unit_price", sa.Float(), nullable=True),
    )
    op.execute("UPDATE kitchen_ticket_items SET unit_price=0 WHERE unit_price IS NULL")


def downgrade() -> None:
    op.drop_column("kitchen_ticket_items", "unit_price")
    op.drop_column("kitchen_tickets", "table_session_id")
    op.drop_column("kitchen_tickets", "table_id")
    op.drop_index(
        "ix_dining_table_sessions_table_status",
        table_name="dining_table_sessions",
    )
    op.drop_table("dining_table_sessions")
    op.drop_column("dining_tables", "temporary_expires_at")
    op.drop_column("dining_tables", "service_active")
    op.drop_column("dining_tables", "table_type")
