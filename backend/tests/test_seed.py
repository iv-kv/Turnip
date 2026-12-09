"""The example cases in app/demo/cases.json and the seed that adds the history cases."""
import pytest
from sqlalchemy import func, select

from app.models import Deviation, Project, User, UserRole
from app.schemas import DeviationCreate
from app.seed import DEMO_PROJECTS, DEMO_USERS, load_demo_cases, seed_demo_cases
from app.security import hash_password

HISTORY = [case for case in load_demo_cases() if case["role"] == "history"]


@pytest.mark.parametrize("case", load_demo_cases(), ids=lambda case: case["title"])
def test_every_example_case_is_valid_for_the_api(case):
    """Someone editing cases.json gets an error here, not a crash at startup."""
    DeviationCreate(
        project_id=1,
        title=case["title"],
        description=case["description"],
        additional_note=case.get("additional_note"),
        source=case["source"],
        category=case["category"],
        involved=case["involved"],
        discipline=case["discipline"],
        phase=case["phase"],
        probability=case["probability"],
        consequence=case["consequence"],
        regulation=case["regulation"],
        cause_note=case["cause"],
        solution=case["solution"],
    )


@pytest.fixture
def demo_database(db):
    """The demo projects and two demo engineers, as on a seeded database."""
    db.add_all(Project(name=name) for name in DEMO_PROJECTS)
    db.add_all(
        User(name=name, email=email, role=role, password_hash=hash_password("x"))
        for name, email, role in DEMO_USERS[:3]  # the admin and two engineers
    )
    db.commit()


def find(db, title: str) -> Deviation:
    return db.scalars(select(Deviation).where(Deviation.title == title)).one()


def test_history_cases_are_added_once(db, demo_database):
    assert seed_demo_cases(db) == len(HISTORY)
    assert seed_demo_cases(db) == 0  # second start: already there
    assert db.scalar(select(func.count()).select_from(Deviation)) == len(HISTORY)


def test_history_case_fields(db, demo_database):
    seed_demo_cases(db)

    case = find(db, "Cold water supply dimensioned too small")
    assert case.case_number.startswith("AVV-")
    assert case.category.value == "design"
    assert case.discipline.value == "RIV"
    assert case.cause_note.startswith("The supply run in the basement")
    assert case.solution.startswith("Increase the supply to 42 mm")
    assert case.cause_category is None  # the root cause is free text
    assert case.reporter.role == UserRole.ENGINEER
    assert case.case_officer.role == UserRole.ENGINEER
    assert case.reporter != case.case_officer


def test_some_history_cases_have_no_cause_or_solution(db, demo_database):
    """The gap Turnip is about: cases registered without cause and solution."""
    seed_demo_cases(db)

    case = find(db, "Rooms missing guidance lighting on UPS")
    assert case.cause_note is None
    assert case.solution is None


def test_other_categories_get_no_discipline_or_phase(db, demo_database):
    seed_demo_cases(db)

    case = find(db, "2000 files deleted from external web hotel")
    assert case.category.value == "it"
    assert case.involved == "BIM 360 web hotel; Company 132 (contractor)"
    assert case.discipline is None
    assert case.phase is None


def test_nothing_is_added_without_the_demo_data(db):
    """A real database (no demo projects or users) stays untouched."""
    assert seed_demo_cases(db) == 0
