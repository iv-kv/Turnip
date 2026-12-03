"""create attachments, drop deviations.photo_path

Photos and voice notes now live in S3 storage, with one attachments row per
file. photo_path was never filled in (upload wasn't built), so no data is lost.

Revision ID: 0003
Revises: 0002
Create Date: 2026-12-03
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0003"
down_revision: Union[str, None] = "0002"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "attachments",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("deviation_id", sa.Integer(), nullable=False),
        sa.Column("kind", sa.String(length=10), nullable=False),
        sa.Column("storage_key", sa.String(length=500), nullable=False),
        sa.Column("content_type", sa.String(length=100), nullable=False),
        sa.Column("size_bytes", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("kind IN ('photo', 'audio')", name=op.f("ck_attachments_kind")),
        sa.CheckConstraint("size_bytes > 0", name=op.f("ck_attachments_size_positive")),
        sa.ForeignKeyConstraint(
            ["deviation_id"],
            ["deviations.id"],
            name="fk_attachments_deviation_id_deviations",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_attachments"),
        sa.UniqueConstraint("storage_key", name="uq_attachments_storage_key"),
    )
    op.create_index("ix_attachments_deviation_id", "attachments", ["deviation_id"])

    op.drop_column("deviations", "photo_path")


def downgrade() -> None:
    op.add_column("deviations", sa.Column("photo_path", sa.String(length=500), nullable=True))

    op.drop_index("ix_attachments_deviation_id", table_name="attachments")
    op.drop_table("attachments")
