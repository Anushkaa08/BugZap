"""Test fixtures.

The schema is created by running the real Alembic migrations once per session
against a temporary SQLite database, so every test run also proves the migrations
work. Tables are emptied between tests.
"""

import os
import tempfile
from pathlib import Path

_TMP = Path(tempfile.mkdtemp(prefix="bugzap-tests-"))
os.environ.update(
    {
        "ENVIRONMENT": "test",
        # Set TEST_DATABASE_URL to run the suite against PostgreSQL (use an empty database).
        "DATABASE_URL": os.environ.get("TEST_DATABASE_URL") or f"sqlite:///{(_TMP / 'test.db').as_posix()}",
        "UPLOAD_DIR": str(_TMP / "uploads"),
        "RATE_LIMIT_ENABLED": "false",
        "BCRYPT_ROUNDS": "4",
        "SECRET_KEY": "test-secret-key-that-is-long-enough-for-hs256",
    }
)

import pytest  # noqa: E402
from alembic import command  # noqa: E402
from alembic.config import Config  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.db.base import Base  # noqa: E402
from app.db.session import SessionLocal, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.middleware.rate_limit import limiter  # noqa: E402

BACKEND_DIR = Path(__file__).resolve().parents[1]
PASSWORD = "Passw0rd!"


def alembic_config(url: str) -> Config:
    cfg = Config(str(BACKEND_DIR / "alembic.ini"))
    cfg.set_main_option("script_location", str(BACKEND_DIR / "migrations"))
    cfg.set_main_option("sqlalchemy.url", url)
    cfg.attributes["configure_logger"] = False
    return cfg


@pytest.fixture(scope="session", autouse=True)
def _migrated_database():
    cfg = alembic_config(os.environ["DATABASE_URL"])
    command.upgrade(cfg, "head")
    yield
    engine.dispose()
    if os.environ.get("TEST_DATABASE_URL"):
        command.downgrade(cfg, "base")  # leave the PostgreSQL test database empty


@pytest.fixture(autouse=True)
def _clean_tables():
    yield
    with engine.begin() as conn:
        for table in reversed(Base.metadata.sorted_tables):
            conn.execute(table.delete())
    limiter.reset()


@pytest.fixture
def db():
    session = SessionLocal()
    try:
        yield session
    finally:
        session.close()


@pytest.fixture
def client():
    with TestClient(app) as c:
        yield c


class Api:
    """Tiny helper around TestClient that remembers who is logged in."""

    def __init__(self, client: TestClient):
        self.client = client
        self._counter = 0

    def register(self, role="developer", name=None, email=None, password=PASSWORD):
        self._counter += 1
        email = email or f"user{self._counter}-{role}@example.com"
        res = self.client.post(
            "/api/auth/register",
            json={"full_name": name or f"User {self._counter}", "email": email, "password": password, "role": role},
        )
        assert res.status_code == 201, res.text
        body = res.json()
        return User(self.client, body["user"], body["access_token"], body["refresh_token"])


class User:
    def __init__(self, client, data, token, refresh):
        self.client, self.data, self.token, self.refresh_token = client, data, token, refresh
        self.id = data["id"]

    @property
    def headers(self):
        return {"Authorization": f"Bearer {self.token}"}

    def get(self, url, **kw):
        return self.client.get(url, headers=self.headers, **kw)

    def post(self, url, **kw):
        return self.client.post(url, headers=self.headers, **kw)

    def put(self, url, **kw):
        return self.client.put(url, headers=self.headers, **kw)

    def patch(self, url, **kw):
        return self.client.patch(url, headers=self.headers, **kw)

    def delete(self, url, **kw):
        return self.client.delete(url, headers=self.headers, **kw)


@pytest.fixture
def api(client):
    return Api(client)


@pytest.fixture
def team(api):
    """admin (first user), a project manager, two developers, a QA tester and an outsider."""
    admin = api.register("developer", name="Ada Admin", email="admin@example.com")  # first user -> admin
    pm = api.register("project_manager", name="Paula PM", email="pm@example.com")
    dev = api.register("developer", name="Dev One", email="dev@example.com")
    dev2 = api.register("developer", name="Dev Two", email="dev2@example.com")
    qa = api.register("qa_tester", name="Quinn QA", email="qa@example.com")
    outsider = api.register("developer", name="Out Sider", email="out@example.com")
    return {"admin": admin, "pm": pm, "dev": dev, "dev2": dev2, "qa": qa, "outsider": outsider}


@pytest.fixture
def project(team):
    pm = team["pm"]
    res = pm.post(
        "/api/projects",
        json={
            "name": "Payments Platform",
            "project_key": "PAY",
            "description": "Billing services",
            "member_ids": [team["dev"].id, team["dev2"].id, team["qa"].id],
        },
    )
    assert res.status_code == 201, res.text
    return res.json()


@pytest.fixture
def make_issue(project, team):
    def _make(by=None, **overrides):
        by = by or team["qa"]
        payload = {"project_id": project["id"], "title": "Checkout button unresponsive", "issue_type": "bug"}
        payload.update(overrides)
        res = by.post("/api/issues", json=payload)
        assert res.status_code == 201, res.text
        return res.json()

    return _make
