"""Demo data for local development. Enabled with SEED_DEMO_DATA=true in .env."""
from sqlalchemy import exists, select
from sqlalchemy.orm import Session

from app.config import settings
from app.models import Deviation, Project, User, UserRole
from app.security import hash_password

DEMO_PROJECTS = ["Fornebu school", "Bjørvika tower", "Lysaker bridge"]

DEMO_USERS = [
    ("Kari Nordmann", "kari@turnip.test", UserRole.ADMIN),
    ("Ola Hansen", "ola@turnip.test", UserRole.ENGINEER),
    ("Ingrid Berg", "ingrid@turnip.test", UserRole.ENGINEER),
    ("Lars Johansen", "lars@turnip.test", UserRole.ENGINEER),
    ("Sofie Larsen", "sofie@turnip.test", UserRole.ENGINEER),
    ("Emil Olsen", "emil@turnip.test", UserRole.ENGINEER),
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
