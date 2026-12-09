"""add desktop register fields to deviations, create deviation_actions

The new voice and image flows save a case: case number, status, source, when it
happened, discipline, design phase, risk (probability x consequence), regulation,
cause, solution, case officer and follow-up actions. All new columns are optional,
so legacy reports from the phone flow stay valid.

Revision ID: 0007
Revises: 0006_add_note
Create Date: 2026-12-09
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0007"
down_revision: Union[str, None] = "0006_add_note"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def one_of(column: str, values: list[str]) -> str:
    """SQL for a CHECK that the column is one of the values (NULL passes)."""
    return f"{column} IN ({', '.join(repr(value) for value in values)})"


SOURCES = ["own_observation", "letter_or_email", "colleague", "client", "audit", "other"]
DISCIPLINES = ["ARK", "RIB", "RIV", "RIE", "RIBr", "RIAku", "RIG", "other"]
PHASES = ["concept", "preliminary_design", "detailed_design", "construction"]
CAUSES = ["coordination", "regulation", "input_data", "modelling", "other"]
CASE_STATUSES = ["unresolved", "assigned", "fixed", "closed"]
ACTION_STATUSES = ["not_started", "in_progress", "done"]


def upgrade() -> None:
    op.add_column("deviations", sa.Column("case_number", sa.String(length=20), nullable=True))
    op.add_column(
        "deviations",
        sa.Column("status", sa.String(length=20), server_default="unresolved", nullable=False),
    )
    op.add_column("deviations", sa.Column("source", sa.String(length=20), nullable=True))
    op.add_column("deviations", sa.Column("occurred_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("deviations", sa.Column("discipline", sa.String(length=10), nullable=True))
    op.add_column("deviations", sa.Column("phase", sa.String(length=20), nullable=True))
    op.add_column("deviations", sa.Column("probability", sa.Integer(), nullable=True))
    op.add_column("deviations", sa.Column("consequence", sa.Integer(), nullable=True))
    op.add_column("deviations", sa.Column("regulation", sa.String(length=200), nullable=True))
    op.add_column("deviations", sa.Column("cause_category", sa.String(length=20), nullable=True))
    op.add_column("deviations", sa.Column("cause_note", sa.String(length=500), nullable=True))
    op.add_column("deviations", sa.Column("solution", sa.String(length=500), nullable=True))
    op.add_column("deviations", sa.Column("case_officer_id", sa.Integer(), nullable=True))

    op.create_unique_constraint("uq_deviations_case_number", "deviations", ["case_number"])
    op.create_foreign_key(
        "fk_deviations_case_officer_id_users",
        "deviations",
        "users",
        ["case_officer_id"],
        ["id"],
        ondelete="SET NULL",
    )
    op.create_index("ix_deviations_case_officer_id", "deviations", ["case_officer_id"])

    op.create_check_constraint(op.f("ck_deviations_status"), "deviations", one_of("status", CASE_STATUSES))
    op.create_check_constraint(op.f("ck_deviations_source"), "deviations", one_of("source", SOURCES))
    op.create_check_constraint(
        op.f("ck_deviations_discipline"), "deviations", one_of("discipline", DISCIPLINES)
    )
    op.create_check_constraint(op.f("ck_deviations_phase"), "deviations", one_of("phase", PHASES))
    op.create_check_constraint(
        op.f("ck_deviations_cause_category"), "deviations", one_of("cause_category", CAUSES)
    )
    op.create_check_constraint(
        op.f("ck_deviations_probability_range"), "deviations", "probability BETWEEN 1 AND 3"
    )
    op.create_check_constraint(
        op.f("ck_deviations_consequence_range"), "deviations", "consequence BETWEEN 1 AND 3"
    )
    op.create_check_constraint(
        op.f("ck_deviations_risk_complete"),
        "deviations",
        "(probability IS NULL) = (consequence IS NULL)",
    )

    op.create_table(
        "deviation_actions",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("deviation_id", sa.Integer(), nullable=False),
        sa.Column("description", sa.String(length=500), nullable=False),
        sa.Column("owner_id", sa.Integer(), nullable=True),
        sa.Column("deadline", sa.Date(), nullable=True),
        sa.Column("status", sa.String(length=20), server_default="not_started", nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint(
            one_of("status", ACTION_STATUSES), name=op.f("ck_deviation_actions_status")
        ),
        sa.ForeignKeyConstraint(
            ["deviation_id"],
            ["deviations.id"],
            name="fk_deviation_actions_deviation_id_deviations",
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["owner_id"],
            ["users.id"],
            name="fk_deviation_actions_owner_id_users",
            ondelete="SET NULL",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_deviation_actions"),
    )
    op.create_index("ix_deviation_actions_deviation_id", "deviation_actions", ["deviation_id"])
    op.create_index("ix_deviation_actions_owner_id", "deviation_actions", ["owner_id"])


def downgrade() -> None:
    op.drop_index("ix_deviation_actions_owner_id", table_name="deviation_actions")
    op.drop_index("ix_deviation_actions_deviation_id", table_name="deviation_actions")
    op.drop_table("deviation_actions")

    op.drop_index("ix_deviations_case_officer_id", table_name="deviations")
    op.drop_constraint("fk_deviations_case_officer_id_users", "deviations", type_="foreignkey")
    op.drop_constraint("uq_deviations_case_number", "deviations", type_="unique")
    for column in [
        "case_officer_id",
        "solution",
        "cause_note",
        "cause_category",
        "regulation",
        "consequence",
        "probability",
        "phase",
        "discipline",
        "occurred_at",
        "source",
        "status",
        "case_number",
    ]:
        # Dropping a column also drops the CHECK constraints on it.
        op.drop_column("deviations", column)
