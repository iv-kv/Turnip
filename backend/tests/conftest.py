"""Shared test setup.

The tests run against a real PostgreSQL database (case numbers use a Postgres lock,
choices are CHECK constraints), but never the one you develop with: DATABASE_URL's
database name gets "_test" added, e.g. turnip -> turnip_test. That database is created
fresh for every test run with all migrations, and emptied after each test.

Run them in the backend container:  docker compose exec backend pytest
"""
import os

from sqlalchemy import create_engine, make_url, text

# Point the app at the test database BEFORE anything from app/ is imported,
# so settings, the engine and Alembic all use it.
_dev_url = make_url(os.environ["DATABASE_URL"])
_test_db = _dev_url.database if _dev_url.database.endswith("_test") else f"{_dev_url.database}_test"
TEST_DATABASE_URL = _dev_url.set(database=_test_db)
os.environ["DATABASE_URL"] = TEST_DATABASE_URL.render_as_string(hide_password=False)
# The API needs these set; tests use their own values and never reach storage.
os.environ.setdefault("JWT_SECRET_KEY", "test-only-jwt-secret-not-used-anywhere-else")
os.environ.setdefault("S3_ACCESS_KEY", "test")
os.environ.setdefault("S3_SECRET_KEY", "test")
os.environ["SEED_DEMO_DATA"] = "false"

import pytest  # noqa: E402
from alembic import command  # noqa: E402
from alembic.config import Config  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app import storage  # noqa: E402
from app.db import SessionLocal, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.models import Project, User, UserRole  # noqa: E402
from app.security import hash_password  # noqa: E402
from app.seed import DEMO_PROJECTS, DEMO_USERS  # noqa: E402

# Password of every user the tests create. A test value only.
TEST_PASSWORD = "test-password"


def _recreate_test_database() -> None:
    assert TEST_DATABASE_URL.database.endswith("_test")  # never drop a real database
    # Connect to the server's default "postgres" database to drop and create the test one.
    admin = create_engine(
        TEST_DATABASE_URL.set(database="postgres"), isolation_level="AUTOCOMMIT"
    )
    with admin.connect() as connection:
        connection.execute(text(f'DROP DATABASE IF EXISTS "{_test_db}" WITH (FORCE)'))
        connection.execute(text(f'CREATE DATABASE "{_test_db}"'))
    admin.dispose()


@pytest.fixture(scope="session", autouse=True)
def database():
    """A fresh test database with all migrations, once per test run."""
    _recreate_test_database()
    here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    command.upgrade(Config(os.path.join(here, "alembic.ini")), "head")
    yield
    engine.dispose()


@pytest.fixture(autouse=True)
def empty_tables(database):
    """Every test starts with empty tables (and ids from 1)."""
    yield
    with engine.begin() as connection:
        tables = connection.scalars(
            text(
                "SELECT tablename FROM pg_tables "
                "WHERE schemaname = 'public' AND tablename <> 'alembic_version'"
            )
        ).all()
        connection.execute(
            text(f"TRUNCATE {', '.join(tables)} RESTART IDENTITY CASCADE")
        )


@pytest.fixture(autouse=True)
def fake_storage(monkeypatch):
    """Keeps uploaded files in a dict instead of the S3 storage."""
    files: dict[str, bytes] = {}
    monkeypatch.setattr(storage, "put_file", lambda key, data, _type: files.update({key: data.read()}))
    monkeypatch.setattr(storage, "delete_file", lambda key: files.pop(key, None))
    return files


@pytest.fixture
def db():
    with SessionLocal() as session:
        yield session


@pytest.fixture
def project(db) -> Project:
    project = Project(name="Test project")
    db.add(project)
    db.commit()
    return project


@pytest.fixture
def demo_database(db):
    """The demo projects and two demo engineers, as on a seeded database."""
    db.add_all(Project(name=name) for name in DEMO_PROJECTS)
    db.add_all(
        User(name=name, email=email, role=role, password_hash=hash_password("x"))
        for name, email, role in DEMO_USERS[:3]  # the admin and two engineers
    )
    db.commit()


@pytest.fixture
def make_user(db):
    """make_user("Ola") adds an engineer ola@test.example; role=UserRole.ADMIN for an admin."""

    def make(name: str, role: UserRole = UserRole.ENGINEER) -> User:
        user = User(
            name=name,
            email=f"{name.lower()}@test.example",
            password_hash=hash_password(TEST_PASSWORD),
            role=role,
        )
        db.add(user)
        db.commit()
        return user

    return make


@pytest.fixture
def client():
    """A client that is not signed in. https, so the Secure login cookie is sent back."""
    return TestClient(app, base_url="https://testserver")


@pytest.fixture
def login():
    """login(user) gives a client signed in as that user."""

    def sign_in(user: User) -> TestClient:
        signed_in = TestClient(app, base_url="https://testserver")
        response = signed_in.post(
            "/api/auth/login", json={"email": user.email, "password": TEST_PASSWORD}
        )
        assert response.status_code == 200, response.text
        return signed_in

    return sign_in
