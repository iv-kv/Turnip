"""Demo data for local development. Enabled with SEED_DEMO_DATA=true in .env."""
from sqlalchemy import exists, select
from sqlalchemy.orm import Session

from app.models import Project, User, UserRole

DEMO_PROJECTS = ["Fornebu school", "Bjørvika tower", "Lysaker bridge"]

DEMO_USERS = [
    ("Kari Nordmann", "kari@turnip.test", UserRole.ADMIN),
    ("Ola Hansen", "ola@turnip.test", UserRole.ENGINEER),
    ("Ingrid Berg", "ingrid@turnip.test", UserRole.ENGINEER),
    ("Lars Johansen", "lars@turnip.test", UserRole.ENGINEER),
    ("Sofie Larsen", "sofie@turnip.test", UserRole.ENGINEER),
    ("Emil Olsen", "emil@turnip.test", UserRole.ENGINEER),
]


def db_is_empty(db: Session) -> bool:
    """True if there are no projects and no users yet."""
    has_projects = db.scalar(select(exists().where(Project.id.is_not(None))))
    has_users = db.scalar(select(exists().where(User.id.is_not(None))))
    return not has_projects and not has_users


def seed_demo_data(db: Session) -> bool:
    """Insert demo projects and users if the DB is empty. Returns True if it seeded."""
    if not db_is_empty(db):
        return False

    db.add_all(Project(name=name) for name in DEMO_PROJECTS)
    db.add_all(User(name=name, email=email, role=role) for name, email, role in DEMO_USERS)
    db.commit()
    return True
