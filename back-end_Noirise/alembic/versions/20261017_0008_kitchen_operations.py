"""Add kitchen operations stations and ticket workflow.

Revision ID: 20261017_0008
Revises: 20261015_0007
"""

from alembic import op
import sqlalchemy as sa


revision = "20261017_0008"
down_revision = "20261015_0007"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "kitchen_stations",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column(
            "branch_id",
            sa.String(length=36),
            sa.ForeignKey("branches.id"),
            nullable=False,
        ),
        sa.Column("code", sa.String(length=40), nullable=False),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("station_type", sa.String(length=40), nullable=True),
        sa.Column("display_order", sa.Integer(), nullable=True),
        sa.Column("active", sa.Boolean(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=True),
        sa.UniqueConstraint(
            "branch_id", "code", name="uq_kitchen_station_branch_code"
        ),
    )
    op.create_table(
        "kitchen_menu_routes",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column(
            "branch_id",
            sa.String(length=36),
            sa.ForeignKey("branches.id"),
            nullable=False,
        ),
        sa.Column(
            "menu_item_id",
            sa.String(length=36),
            sa.ForeignKey("menu_items.id"),
            nullable=False,
        ),
        sa.Column(
            "station_id",
            sa.String(length=36),
            sa.ForeignKey("kitchen_stations.id"),
            nullable=False,
        ),
        sa.Column("prep_time_minutes", sa.Integer(), nullable=True),
        sa.Column("active", sa.Boolean(), nullable=True),
        sa.UniqueConstraint(
            "branch_id",
            "menu_item_id",
            name="uq_kitchen_menu_route_branch_item",
        ),
    )
    op.create_table(
        "kitchen_tickets",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column(
            "branch_id",
            sa.String(length=36),
            sa.ForeignKey("branches.id"),
            nullable=False,
        ),
        sa.Column("ticket_no", sa.String(length=40), nullable=False, unique=True),
        sa.Column("source_order_id", sa.String(length=80), nullable=True),
        sa.Column("table_name", sa.String(length=80), nullable=False),
        sa.Column("order_type", sa.String(length=40), nullable=True),
        sa.Column("status", sa.String(length=40), nullable=True),
        sa.Column("priority", sa.String(length=40), nullable=True),
        sa.Column("note", sa.Text(), nullable=True),
        sa.Column("created_by", sa.String(length=120), nullable=True),
        sa.Column("opened_at", sa.DateTime(), nullable=True),
        sa.Column("ready_at", sa.DateTime(), nullable=True),
        sa.Column("served_at", sa.DateTime(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=True),
        sa.Column("updated_at", sa.DateTime(), nullable=True),
        sa.UniqueConstraint(
            "branch_id",
            "source_order_id",
            name="uq_kitchen_ticket_source_order",
        ),
    )
    op.create_table(
        "kitchen_ticket_items",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column(
            "ticket_id",
            sa.String(length=36),
            sa.ForeignKey("kitchen_tickets.id"),
            nullable=False,
        ),
        sa.Column(
            "menu_item_id",
            sa.String(length=36),
            sa.ForeignKey("menu_items.id"),
            nullable=True,
        ),
        sa.Column(
            "station_id",
            sa.String(length=36),
            sa.ForeignKey("kitchen_stations.id"),
            nullable=False,
        ),
        sa.Column("item_name", sa.String(length=160), nullable=False),
        sa.Column("quantity", sa.Integer(), nullable=True),
        sa.Column("course", sa.String(length=40), nullable=True),
        sa.Column("status", sa.String(length=40), nullable=True),
        sa.Column("priority", sa.String(length=40), nullable=True),
        sa.Column("note", sa.Text(), nullable=True),
        sa.Column("started_at", sa.DateTime(), nullable=True),
        sa.Column("ready_at", sa.DateTime(), nullable=True),
        sa.Column("served_at", sa.DateTime(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=True),
        sa.Column("updated_at", sa.DateTime(), nullable=True),
    )
    op.create_table(
        "kitchen_ticket_events",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column(
            "ticket_id",
            sa.String(length=36),
            sa.ForeignKey("kitchen_tickets.id"),
            nullable=False,
        ),
        sa.Column(
            "ticket_item_id",
            sa.String(length=36),
            sa.ForeignKey("kitchen_ticket_items.id"),
            nullable=True,
        ),
        sa.Column("event_type", sa.String(length=40), nullable=False),
        sa.Column("from_status", sa.String(length=40), nullable=True),
        sa.Column("to_status", sa.String(length=40), nullable=True),
        sa.Column("actor", sa.String(length=120), nullable=True),
        sa.Column("note", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=True),
    )


def downgrade() -> None:
    op.drop_table("kitchen_ticket_events")
    op.drop_table("kitchen_ticket_items")
    op.drop_table("kitchen_tickets")
    op.drop_table("kitchen_menu_routes")
    op.drop_table("kitchen_stations")
