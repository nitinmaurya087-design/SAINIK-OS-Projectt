"""add performance indexes for risk and maintenance queries

Revision ID: 4b7e9a1c2d3e
Revises: 3a8c4d5e9f2b
Create Date: 2026-12-16 14:45:00.000000
"""

from alembic import op

revision = "4b7e9a1c2d3e"
down_revision = "3a8c4d5e9f2b"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_index(
        "ix_faults_asset_status_created",
        "faults",
        ["asset_id", "status", "created_at"],
        unique=False,
    )
    op.create_index(
        "ix_maint_asset_status_completed",
        "maintenance_records",
        ["asset_id", "status", "completed_at"],
        unique=False,
    )
    op.create_index(
        "ix_assets_unit_name",
        "assets",
        ["unit_name"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index("ix_assets_unit_name", table_name="assets")
    op.drop_index("ix_maint_asset_status_completed", table_name="maintenance_records")
    op.drop_index("ix_faults_asset_status_created", table_name="faults")
