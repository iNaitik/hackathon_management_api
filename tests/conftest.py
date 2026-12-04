import os
import sys
from datetime import datetime, timezone
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[1]

if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

# Explicitly isolate the test environment
os.environ["DATABASE_URL"] = "sqlite://"
os.environ["SECRET_KEY"] = "test-secret-not-for-production"
os.environ["ALGORITHM"] = "HS256"
os.environ["ACCESS_TOKEN_EXPIRE_MINUTES"] = "60"

import pytest
from datetime import date, timedelta
import importlib
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.database import Base, get_db
from app.main import app


@pytest.fixture()
def client():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )

    @event.listens_for(engine, "connect")
    def configure_sqlite(dbapi_connection, connection_record):

        # Enable foreign key constraints
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

        # Support PostgreSQL-style now() defaults
        dbapi_connection.create_function(
            "now",
            0,
            lambda: datetime.now(timezone.utc).strftime(
                "%Y-%m-%d %H:%M:%S"
            ),
        )

    TestingSessionLocal = sessionmaker(
        autocommit=False,
        autoflush=False,
        bind=engine
    )

    Base.metadata.create_all(bind=engine)

    def override_get_db():
        db = TestingSessionLocal()

        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db

    try:
        with TestClient(app) as test_client:
            yield test_client

    finally:
        app.dependency_overrides.pop(get_db, None)
        Base.metadata.drop_all(bind=engine)
        engine.dispose()


def login(client, email, password="password123"):
    response = client.post(
        "/login",
        data={
            "username": email,
            "password": password
        }
    )

    assert response.status_code == 200, response.text

    return {
        "Authorization": (
            f"Bearer {response.json()['access_token']}"
        )
    }


@pytest.fixture()
def create_user(client):

    def _create_user(
        email,
        role="participant",
        name="Test User",
        password="password123"
    ):
        response = client.post(
            "/register",
            json={
                "name": name,
                "email": email,
                "password": password,
                "role": role
            }
        )

        assert response.status_code == 201, response.text

        return {
            "user": response.json(),
            "headers": login(client, email, password)
        }

    return _create_user


@pytest.fixture()
def organizer(create_user):
    return create_user(
        email="organizer@example.com",
        role="organizer",
        name="Test Organizer"
    )


@pytest.fixture()
def participant(create_user):
    return create_user(
        email="participant@example.com",
        role="participant",
        name="Test Participant"
    )


@pytest.fixture()
def second_participant(create_user):
    return create_user(
        email="participant2@example.com",
        role="participant",
        name="Second Participant"
    )


@pytest.fixture()
def second_organizer(create_user):
    return create_user(
        email="organizer2@example.com",
        role="organizer",
        name="Second Organizer"
    )


@pytest.fixture()
def hackathon_factory(client):
    def _create(headers, title="Test Hackathon", team_size=1,
                registration_deadline=None, start_date=None, end_date=None,
                location="Online"):
        today = date.today()
        payload = {
            "title": title,
            "description": "Test hackathon description",
            "location": location,
            "team_size": team_size,
            "registration_deadline": (
                registration_deadline or today
            ).isoformat(),
            "start_date": (
                start_date or (today + timedelta(days=1))
            ).isoformat(),
            "end_date": (
                end_date or (today + timedelta(days=7))
            ).isoformat(),
        }
        response = client.post("/hackathons", headers=headers, json=payload)
        assert response.status_code == 200, response.text
        return response.json()

    return _create


@pytest.fixture()
def freeze_dates(monkeypatch):
    def _freeze(current_date, *module_names):
        class FrozenDate(date):
            @classmethod
            def today(cls):
                return current_date

        for module_name in module_names:
            if module_name.endswith(".date"):
                module_name = module_name[:-5]
            module = importlib.import_module(module_name)
            monkeypatch.setattr(module, "date", FrozenDate)

    return _freeze