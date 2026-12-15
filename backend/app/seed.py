"""Demo data for local development. Enabled with SEED_DEMO_DATA=true in .env."""
import json
import random
from datetime import datetime, timedelta, timezone
from pathlib import Path

from sqlalchemy import exists, select
from sqlalchemy.orm import Session

from app.config import settings
from app.models import (
    CaseStatus,
    DesignPhase,
    Deviation,
    Discipline,
    Project,
    ReportCategory,
    ReportSource,
    SiteSpot,
    User,
    UserRole,
)
from app.routers.deviations import next_case_number
from app.security import hash_password

DEMO_PROJECTS = ["Fornebu school", "Bjørvika tower", "Lysaker bridge"]

DEMO_USERS = [
    ("Kari Nordmann", "kari@turnip.test", UserRole.ADMIN),
    ("Ola Hansen", "ola@turnip.test", UserRole.ENGINEER),
    ("Ingrid Berg", "ingrid@turnip.test", UserRole.ENGINEER),
    ("Lars Johansen", "lars@turnip.test", UserRole.ENGINEER),
    ("Sofie Larsen", "sofie@turnip.test", UserRole.ENGINEER),
    ("Emil Olsen", "emil@turnip.test", UserRole.ENGINEER),
    # Case officers the image flow showed as examples before it used real users.
    ("Aleksandra Høye", "aleksandra@turnip.test", UserRole.ENGINEER),
    ("Markus Lindqvist", "markus@turnip.test", UserRole.ENGINEER),
]

# (title, latitude, longitude, project name, reporter email) — points near each site.
# Location is optional: the last one has none.
DEMO_DEVIATIONS = [
    ("Crack in foundation wall", 59.8961, 10.6268, "Fornebu school", "ola@turnip.test"),
    ("Missing railing on scaffold", 59.8958, 10.6275, "Fornebu school", "ingrid@turnip.test"),
    ("Wrong rebar spacing in slab", 59.9072, 10.7561, "Bjørvika tower", "lars@turnip.test"),
    ("Water leak in basement", 59.9069, 10.7556, "Bjørvika tower", "ola@turnip.test"),
    ("Damaged expansion joint", 59.9118, 10.6382, "Lysaker bridge", "sofie@turnip.test"),
    ("Paint damage in stairwell", None, None, "Lysaker bridge", "emil@turnip.test"),
]

# (project name, label, latitude, longitude): places with a QR code on site.
DEMO_SITE_SPOTS = [
    ("Fornebu school", "Main entrance", 59.8960, 10.6270),
    ("Fornebu school", "Block A, 3rd floor", 59.8962, 10.6266),
    ("Bjørvika tower", "Receiving area", 59.9070, 10.7559),
    ("Bjørvika tower", "Block B, roof", 59.9073, 10.7563),
    ("Lysaker bridge", "North abutment", 59.9120, 10.6380),
    ("Lysaker bridge", "Site office", None, None),
]


def db_is_empty(db: Session) -> bool:
    """True if there are no projects and no users yet."""
    has_projects = db.scalar(select(exists().where(Project.id.is_not(None))))
    has_users = db.scalar(select(exists().where(User.id.is_not(None))))
    return not has_projects and not has_users


def seed_demo_data(db: Session) -> bool:
    """Insert demo projects, users and deviations if the DB is empty.

    Returns True if it seeded.
    """
    if not db_is_empty(db):
        return False

    projects = {name: Project(name=name) for name in DEMO_PROJECTS}
    # All demo users share one password (from .env), hashed once.
    password_hash = hash_password(settings.demo_user_password)
    users = {
        email: User(name=name, email=email, role=role, password_hash=password_hash)
        for name, email, role in DEMO_USERS
    }
    db.add_all([*projects.values(), *users.values()])
    db.add_all(
        Deviation(
            title=title,
            latitude=lat,
            longitude=lon,
            project=projects[project],
            reporter=users[reporter],
        )
        for title, lat, lon, project, reporter in DEMO_DEVIATIONS
    )
    db.commit()
    return True


def seed_missing_demo_users(db: Session) -> int:
    """Add demo users added to DEMO_USERS after the database was first seeded.

    Only on a seeded database (it has the demo projects), so a real one stays untouched.
    Returns how many users it added.
    """
    if not db.scalar(select(exists().where(Project.name.in_(DEMO_PROJECTS)))):
        return 0

    existing = set(db.scalars(select(User.email)))
    missing = [user for user in DEMO_USERS if user[1] not in existing]
    if not missing:
        return 0

    password_hash = hash_password(settings.demo_user_password)
    db.add_all(
        User(name=name, email=email, role=role, password_hash=password_hash)
        for name, email, role in missing
    )
    db.commit()
    return len(missing)


def seed_demo_site_spots(db: Session) -> int:
    """Add the demo QR spots if there are none yet, for demo projects that exist.

    Separate from seed_demo_data, so a database seeded before spots existed gets them too.
    Returns how many spots it added.
    """
    if db.scalar(select(exists().where(SiteSpot.id.is_not(None)))):
        return 0

    projects = {
        project.name: project
        for project in db.scalars(select(Project).where(Project.name.in_(DEMO_PROJECTS)))
    }
    spots = [
        SiteSpot(project=projects[project], label=label, latitude=lat, longitude=lon)
        for project, label, lat, lon in DEMO_SITE_SPOTS
        if project in projects
    ]
    db.add_all(spots)
    db.commit()
    return len(spots)


# Example cases, based on anonymised real deviations (see "inferred" in the file for what
# was filled in by us). "history" cases go into the database as past cases; "demo" cases
# are reported live in a demo, with a sample image (demo/files/) or a voice script.
DEMO_CASES_FILE = Path(__file__).parent / "demo" / "cases.json"

# Fixed, so everyone gets the same projects, people and dates for the history cases.
DEMO_CASES_RANDOM_SEED = 2026


def load_demo_cases() -> list[dict]:
    with DEMO_CASES_FILE.open(encoding="utf-8") as file:
        return json.load(file)


def seed_demo_cases(db: Session) -> int:
    """Add the history cases from demo/cases.json: past cases for the knowledge bank,
    some on purpose without a cause or solution (the gap Turnip is about).

    Only on a seeded database (it has the demo projects and engineers), and only once:
    skipped when the history cases are already there. Returns how many cases it added.
    """
    history = [case for case in load_demo_cases() if case["role"] == "history"]
    titles = [case["title"] for case in history]
    if not history or db.scalar(select(exists().where(Deviation.title.in_(titles)))):
        return 0

    projects = db.scalars(
        select(Project).where(Project.name.in_(DEMO_PROJECTS)).order_by(Project.id)
    ).all()
    engineers = db.scalars(
        select(User)
        .where(User.email.in_([email for _, email, _ in DEMO_USERS]))
        .where(User.role == UserRole.ENGINEER)
        .order_by(User.id)
    ).all()
    if not projects or len(engineers) < 2:
        return 0

    rng = random.Random(DEMO_CASES_RANDOM_SEED)
    now = datetime.now(timezone.utc)
    # Spread over the past two years, oldest first, so case numbers follow the dates.
    days_ago = sorted((rng.randint(30, 730) for _ in history), reverse=True)

    for case, days in zip(history, days_ago):
        reporter, case_officer = rng.sample(engineers, 2)
        occurred_at = now - timedelta(days=days)
        # Like the app: only design deviations have a discipline and phase.
        is_design = case["category"] == ReportCategory.DESIGN.value
        db.add(
            Deviation(
                case_number=next_case_number(db),
                title=case["title"],
                description=case["description"],
                additional_note=case.get("additional_note"),
                location=case.get("location"),
                project=rng.choice(projects),
                reporter=reporter,
                case_officer=case_officer,
                status=CaseStatus(case["status"]),
                source=ReportSource(case["source"]),
                category=ReportCategory(case["category"]),
                involved=case["involved"],
                occurred_at=occurred_at,
                created_at=occurred_at,
                discipline=Discipline(case["discipline"]) if is_design else None,
                phase=DesignPhase(case["phase"]) if is_design and case["phase"] else None,
                probability=case["probability"],
                consequence=case["consequence"],
                regulation=case["regulation"],
                # The root cause is free text, like in the app.
                cause_note=case["cause"],
                solution=case["solution"],
            )
        )
        db.flush()  # so next_case_number sees this case's number
    db.commit()
    return len(history)
