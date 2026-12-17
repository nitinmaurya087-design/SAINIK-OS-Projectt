"""add nullable unit_name to inventory_items

Revision ID: 6d9e3f1a2b4c
Revises: 5c8f2b4d9e1a
Create Date: 2026-12-17 10:30:00.000000
"""

from alembic import op
import sqlalchemy as sa

revision = "6d9e3f1a2b4c"
down_revision = "5c8f2b4d9e1a"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("inventory_items", sa.Column("unit_name", sa.String(length=64), nullable=True))
    op.create_index("ix_inventory_items_unit_name", "inventory_items", ["unit_name"], unique=False)


def downgrade() -> None:
    op.drop_index("ix_inventory_items_unit_name", table_name="inventory_items")
    op.drop_column("inventory_items", "unit_name")
