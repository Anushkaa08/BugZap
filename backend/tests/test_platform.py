"""Migrations, health, error format, rate limiting, CORS, security headers, WebSocket."""

import tempfile
from pathlib import Path

import pytest
from alembic import command
from alembic.autogenerate import compare_metadata
from alembic.migration import MigrationContext
from sqlalchemy import create_engine, inspect
from starlette.websockets import WebSocketDisconnect

from app.core.config import settings
from app.db.base import Base
from tests.conftest import alembic_config


def test_migrations_upgrade_downgrade_and_match_models():
    path = Path(tempfile.mkdtemp()) / "migrations.db"
    url = f"sqlite:///{path.as_posix()}"
    cfg = alembic_config(url)
    command.upgrade(cfg, "head")
    engine = create_engine(url)
    with engine.connect() as conn:
        tables = set(inspect(conn).get_table_names())
        assert {
            "users",
            "projects",
            "project_members",
            "issues",
            "comments",
            "attachments",
            "notifications",
            "activity_logs",
            "refresh_tokens",
        } <= tables
        diff = compare_metadata(MigrationContext.configure(conn), Base.metadata)
        assert diff == [], f"Models and migrations differ: {diff}"
    command.downgrade(cfg, "base")
    with engine.connect() as conn:
        assert set(inspect(conn).get_table_names()) == {"alembic_version"}
    engine.dispose()


def test_health(client):
    res = client.get("/api/health")
    assert res.status_code == 200 and res.json()["database"] == "ok"
    assert res.headers["x-frame-options"] == "DENY"


def test_openapi_docs_available(client):
    spec = client.get("/openapi.json").json()
    for path in (
        "/api/auth/login",
        "/api/issues/{issue_id}/status",
        "/api/dashboard/summary",
        "/api/notifications/read-all",
    ):
        assert path in spec["paths"]


def test_error_responses_have_consistent_shape(client, api):
    user = api.register()
    not_found = user.get("/api/issues/12345")
    assert not_found.status_code == 404 and set(not_found.json()) == {"detail", "code"}
    invalid = user.post("/api/projects", json={"name": ""})
    assert invalid.status_code in (403, 422)
    body = client.post("/api/auth/login", json={"email": "x"}).json()
    assert body["code"] == "validation_error" and body["errors"]


def test_rate_limit_on_login(client, monkeypatch):
    monkeypatch.setattr(settings, "RATE_LIMIT_ENABLED", True)
    monkeypatch.setattr(settings, "AUTH_RATE_LIMIT_PER_MINUTE", 3)
    codes = [client.post("/api/auth/login", json={"email": "a@b.co", "password": "x"}).status_code for _ in range(5)]
    assert codes[:3] == [401, 401, 401] and codes[3:] == [429, 429]


def test_cors_allows_frontend_origin_only(client):
    ok = client.options(
        "/api/auth/login",
        headers={"Origin": "http://localhost:5173", "Access-Control-Request-Method": "POST"},
    )
    assert ok.headers.get("access-control-allow-origin") == "http://localhost:5173"
    evil = client.options(
        "/api/auth/login",
        headers={"Origin": "https://evil.example", "Access-Control-Request-Method": "POST"},
    )
    assert "access-control-allow-origin" not in evil.headers


def test_websocket_requires_token_and_receives_pushes(client, team, project):
    with pytest.raises(WebSocketDisconnect):
        with client.websocket_connect("/api/ws/notifications") as ws:
            ws.send_json({"token": "bad"})
            ws.receive_json()

    dev = team["dev"]
    with client.websocket_connect("/api/ws/notifications") as ws:
        ws.send_json({"token": dev.token})
        assert ws.receive_json() == {"type": "connected"}
        team["qa"].post("/api/issues", json={"project_id": project["id"], "title": "Push me", "assignee_id": dev.id})
        assert ws.receive_json() == {"type": "notification"}


def test_settings_accept_comma_separated_lists(tmp_path, monkeypatch):
    """Regression: .env.example uses comma-separated CORS origins (not JSON)."""
    from app.core.config import Settings

    env_file = tmp_path / ".env"
    env_file.write_text("CORS_ORIGINS=http://a.test, http://b.test\nALLOWED_UPLOAD_EXTENSIONS=.png,.pdf\n")
    monkeypatch.delenv("CORS_ORIGINS", raising=False)
    s = Settings(_env_file=env_file)
    assert s.CORS_ORIGINS == ["http://a.test", "http://b.test"]
    assert s.ALLOWED_UPLOAD_EXTENSIONS == [".png", ".pdf"]
    json_style = Settings(_env_file=None, CORS_ORIGINS='["http://c.test"]')
    assert json_style.CORS_ORIGINS == ["http://c.test"]
