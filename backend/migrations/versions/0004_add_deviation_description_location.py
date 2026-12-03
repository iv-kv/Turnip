"""add description and location text to deviations

Both optional. `location` is where on site as text ("Building A, 3rd floor");
the GPS point stays in latitude/longitude.

Revision ID: 0004
Revises: 0003
Create Date: 2026-12-03
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0004"
down_revision: Union[str, None] = "0003"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("deviations", sa.Column("description", sa.String(length=2000), nullable=True))
    op.add_column("deviations", sa.Column("location", sa.String(length=200), nullable=True))


def downgrade() -> None:
    op.drop_column("deviations", "location")
    op.drop_column("deviations", "description")
