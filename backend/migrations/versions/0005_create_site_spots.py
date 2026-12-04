"""create site_spots

A site spot is a fixed place on a project site with a QR code on it. Its
random `code` is what the QR holds; the QR image is generated on demand.

Revision ID: 0005
Revises: 0004
Create Date: 2026-12-04
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0005"
down_revision: Union[str, None] = "0004"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "site_spots",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("project_id", sa.Integer(), nullable=False),
        sa.Column("label", sa.String(length=200), nullable=False),
        sa.Column("code", sa.String(length=64), nullable=False),
        sa.Column("latitude", sa.Float(), nullable=True),
        sa.Column("longitude", sa.Float(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("latitude BETWEEN -90 AND 90", name=op.f("ck_site_spots_latitude_range")),
        sa.CheckConstraint("longitude BETWEEN -180 AND 180", name=op.f("ck_site_spots_longitude_range")),
        sa.CheckConstraint(
            "(latitude IS NULL) = (longitude IS NULL)", name=op.f("ck_site_spots_location_complete")
        ),
        sa.ForeignKeyConstraint(
            ["project_id"], ["projects.id"], name="fk_site_spots_project_id_projects"
        ),
        sa.PrimaryKeyConstraint("id", name="pk_site_spots"),
        sa.UniqueConstraint("code", name="uq_site_spots_code"),
    )
    op.create_index("ix_site_spots_project_id", "site_spots", ["project_id"])


def downgrade() -> None:
    op.drop_index("ix_site_spots_project_id", table_name="site_spots")
    op.drop_table("site_spots")
