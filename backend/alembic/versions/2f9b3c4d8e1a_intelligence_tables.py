"""intelligence_tables

Revision ID: 2f9b3c4d8e1a
Revises: 1e5afc21636b
Create Date: 2026-12-15 19:50:00.000000
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa


revision: str = "2f9b3c4d8e1a"
down_revision: Union[str, None] = "1e5afc21636b"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "resource_plans",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("title", sa.String(length=128), nullable=False),
        sa.Column("duration_days", sa.Integer(), nullable=False),
        sa.Column("requirements_json", sa.Text(), nullable=False),
        sa.Column("readiness_score", sa.Float(), nullable=False),
        sa.Column("verdict", sa.String(length=16), nullable=False),
        sa.Column("result_json", sa.Text(), nullable=False),
        sa.Column("created_by_id", sa.Integer(), nullable=False),
        sa.Column("created_by_name", sa.String(length=128), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["created_by_id"], ["users.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_resource_plans_id"), "resource_plans", ["id"], unique=False)

    op.create_table(
        "asset_type_parts",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("asset_type", sa.String(length=64), nullable=False),
        sa.Column("inventory_item_id", sa.Integer(), nullable=False),
        sa.Column("part_usage_rate", sa.Float(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["inventory_item_id"], ["inventory_items.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_asset_type_parts_id"), "asset_type_parts", ["id"], unique=False)
    op.create_index(
        op.f("ix_asset_type_parts_asset_type"), "asset_type_parts", ["asset_type"], unique=False
    )
    op.create_index(
        op.f("ix_asset_type_parts_inventory_item_id"),
        "asset_type_parts",
        ["inventory_item_id"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index(op.f("ix_asset_type_parts_inventory_item_id"), table_name="asset_type_parts")
    op.drop_index(op.f("ix_asset_type_parts_asset_type"), table_name="asset_type_parts")
    op.drop_index(op.f("ix_asset_type_parts_id"), table_name="asset_type_parts")
    op.drop_table("asset_type_parts")
    op.drop_index(op.f("ix_resource_plans_id"), table_name="resource_plans")
    op.drop_table("resource_plans")
