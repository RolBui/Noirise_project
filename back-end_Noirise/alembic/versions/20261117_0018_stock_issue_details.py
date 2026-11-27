"""Add internal/external stock issue details.

Revision ID: 20261117_0018
Revises: 20261115_0017
"""

from alembic import op
import sqlalchemy as sa


revision = "20261117_0018"
down_revision = "20261115_0017"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("stock_documents", sa.Column("issue_scope", sa.String(length=20), nullable=True))
    op.add_column("stock_documents", sa.Column("recipient_name", sa.String(length=160), nullable=True))
    op.add_column("stock_documents", sa.Column("recipient_phone", sa.String(length=40), nullable=True))
    op.add_column("stock_documents", sa.Column("destination_address", sa.String(length=255), nullable=True))
    op.add_column("stock_documents", sa.Column("delivery_at", sa.DateTime(), nullable=True))


def downgrade() -> None:
    op.drop_column("stock_documents", "delivery_at")
    op.drop_column("stock_documents", "destination_address")
    op.drop_column("stock_documents", "recipient_phone")
    op.drop_column("stock_documents", "recipient_name")
    op.drop_column("stock_documents", "issue_scope")
