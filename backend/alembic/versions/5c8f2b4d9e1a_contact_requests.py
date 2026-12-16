"""add contact_requests table

Revision ID: 5c8f2b4d9e1a
Revises: 4b7e9a1c2d3e
Create Date: 2026-12-16 14:55:00.000000
"""

from alembic import op
import sqlalchemy as sa

revision = "5c8f2b4d9e1a"
down_revision = "4b7e9a1c2d3e"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "contact_requests",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("reference_id", sa.String(length=32), nullable=False),
        sa.Column("full_name", sa.String(length=128), nullable=False),
        sa.Column("email", sa.String(length=128), nullable=False),
        sa.Column("organization", sa.String(length=128), nullable=False, server_default=""),
        sa.Column("mission_scope", sa.String(length=128), nullable=False, server_default="Command & Control Evaluation"),
        sa.Column("message", sa.Text(), nullable=False),
        sa.Column("ip_address", sa.String(length=64), nullable=False, server_default="unknown"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_contact_requests_id", "contact_requests", ["id"], unique=False)
    op.create_index("ix_contact_requests_reference_id", "contact_requests", ["reference_id"], unique=True)


def downgrade() -> None:
    op.drop_index("ix_contact_requests_reference_id", table_name="contact_requests")
    op.drop_index("ix_contact_requests_id", table_name="contact_requests")
    op.drop_table("contact_requests")
