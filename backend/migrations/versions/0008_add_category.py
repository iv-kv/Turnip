"""add category and involved to deviations

The voice and image flows ask what kind of issue it is (design, process, commercial,
IT, HSE). Non-design categories also say who or what is involved. Both columns are
optional, so earlier cases stay valid.

Revision ID: 0008
Revises: 0007
Create Date: 2026-12-09
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0008"
down_revision: Union[str, None] = "0007"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

CATEGORIES = ["design", "process", "commercial", "it", "hse"]


def upgrade() -> None:
    op.add_column("deviations", sa.Column("category", sa.String(length=20), nullable=True))
    op.add_column("deviations", sa.Column("involved", sa.String(length=200), nullable=True))
    op.create_check_constraint(
        op.f("ck_deviations_category"),
        "deviations",
        f"category IN ({', '.join(repr(value) for value in CATEGORIES)})",
    )


def downgrade() -> None:
    # Dropping the column also drops its CHECK constraint.
    op.drop_column("deviations", "involved")
    op.drop_column("deviations", "category")
