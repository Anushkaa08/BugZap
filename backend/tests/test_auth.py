from datetime import UTC, datetime, timedelta

import jwt

from app.core.config import settings
from app.core.security import hash_password, verify_password
from app.models import User
from tests.conftest import PASSWORD


def test_password_hashing_is_not_plaintext():
    hashed = hash_password("Secret123")
    assert hashed != "Secret123" and hashed.startswith("$2")
    assert verify_password("Secret123", hashed)
    assert not verify_password("wrong", hashed)
    assert not verify_password("x", "not-a-hash")


def test_first_registered_user_becomes_admin_others_keep_role(api, db):
    first = api.register("developer")
    second = api.register("qa_tester")
    assert first.data["role"] == "admin"
    assert second.data["role"] == "qa_tester"
    stored = db.get(User, first.id)
    assert stored.hashed_password != PASSWORD and verify_password(PASSWORD, stored.hashed_password)


def test_register_rejects_admin_role_weak_password_and_duplicate_email(client, api):
    api.register()
    bad_role = client.post(
        "/api/auth/register",
        json={"full_name": "Eve", "email": "eve@example.com", "password": "Passw0rd!", "role": "admin"},
    )
    assert bad_role.status_code == 422
    weak = client.post("/api/auth/register", json={"full_name": "Eve", "email": "eve@example.com", "password": "short"})
    assert weak.status_code == 422
    assert "Password" in weak.json()["detail"]
    bad_email = client.post(
        "/api/auth/register", json={"full_name": "Eve", "email": "not-an-email", "password": "Passw0rd!"}
    )
    assert bad_email.status_code == 422
    api.register(email="dup@example.com")
    dup = client.post(
        "/api/auth/register", json={"full_name": "Dup", "email": "DUP@example.com", "password": "Passw0rd!"}
    )
    assert dup.status_code == 409 and dup.json()["code"] == "email_taken"


def test_login_success_and_failures(client, api):
    api.register(email="login@example.com")
    ok = client.post("/api/auth/login", json={"email": "LOGIN@example.com", "password": PASSWORD})
    assert ok.status_code == 200
    body = ok.json()
    assert body["token_type"] == "bearer" and body["user"]["email"] == "login@example.com"
    assert body["expires_in"] == settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60

    wrong = client.post("/api/auth/login", json={"email": "login@example.com", "password": "Wrong1234"})
    unknown = client.post("/api/auth/login", json={"email": "nobody@example.com", "password": "Wrong1234"})
    # Same response for both, so emails cannot be enumerated.
    assert wrong.status_code == unknown.status_code == 401
    assert wrong.json()["detail"] == unknown.json()["detail"]


def test_me_requires_valid_token(client, api):
    user = api.register()
    assert client.get("/api/auth/me").status_code == 401
    assert client.get("/api/auth/me", headers={"Authorization": "Bearer garbage"}).status_code == 401
    me = user.get("/api/auth/me")
    assert me.status_code == 200 and me.json()["id"] == user.id
    assert "hashed_password" not in me.json()


def test_expired_and_wrong_type_tokens_are_rejected(client, api):
    user = api.register()
    expired = jwt.encode(
        {"sub": str(user.id), "type": "access", "exp": datetime.now(UTC) - timedelta(minutes=1)},
        settings.SECRET_KEY,
        algorithm=settings.JWT_ALGORITHM,
    )
    res = client.get("/api/auth/me", headers={"Authorization": f"Bearer {expired}"})
    assert res.status_code == 401 and res.json()["code"] == "token_expired"
    # A refresh token must not work as an access token.
    res = client.get("/api/auth/me", headers={"Authorization": f"Bearer {user.refresh_token}"})
    assert res.status_code == 401
    # Token signed with another key.
    forged = jwt.encode(
        {"sub": str(user.id), "type": "access", "exp": datetime.now(UTC) + timedelta(minutes=5)},
        "another-secret-key-that-is-also-long-enough",
        algorithm="HS256",
    )
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {forged}"}).status_code == 401


def test_refresh_rotates_and_logout_revokes(client, api):
    user = api.register()
    first = client.post("/api/auth/refresh", json={"refresh_token": user.refresh_token})
    assert first.status_code == 200
    new_refresh = first.json()["refresh_token"]
    # The old refresh token is single-use.
    reuse = client.post("/api/auth/refresh", json={"refresh_token": user.refresh_token})
    assert reuse.status_code == 401
    user.token = first.json()["access_token"]
    assert user.post("/api/auth/logout", json={"refresh_token": new_refresh}).status_code == 200
    assert client.post("/api/auth/refresh", json={"refresh_token": new_refresh}).status_code == 401


def test_change_password(client, api):
    user = api.register(email="pw@example.com")
    wrong = user.post("/api/auth/change-password", json={"current_password": "nope", "new_password": "NewPassw0rd"})
    assert wrong.status_code == 422
    same = user.post("/api/auth/change-password", json={"current_password": PASSWORD, "new_password": PASSWORD})
    assert same.status_code == 422
    ok = user.post("/api/auth/change-password", json={"current_password": PASSWORD, "new_password": "NewPassw0rd"})
    assert ok.status_code == 200
    assert client.post("/api/auth/login", json={"email": "pw@example.com", "password": PASSWORD}).status_code == 401
    assert (
        client.post("/api/auth/login", json={"email": "pw@example.com", "password": "NewPassw0rd"}).status_code == 200
    )
    # Existing refresh tokens were revoked.
    assert client.post("/api/auth/refresh", json={"refresh_token": user.refresh_token}).status_code == 401


def test_deactivated_user_cannot_log_in_or_use_token(client, team):
    admin, dev = team["admin"], team["dev"]
    assert admin.delete(f"/api/users/{dev.id}").status_code == 200
    assert dev.get("/api/auth/me").status_code == 401
    res = client.post("/api/auth/login", json={"email": "dev@example.com", "password": PASSWORD})
    assert res.status_code == 401 and res.json()["code"] == "inactive_account"


def test_update_own_profile(api):
    user = api.register()
    res = user.put("/api/auth/me", json={"full_name": "  New   Name ", "job_title": "Backend Engineer"})
    assert res.status_code == 200
    assert res.json()["full_name"] == "New Name" and res.json()["job_title"] == "Backend Engineer"
    bad = user.put("/api/auth/me", json={"profile_image": "javascript:alert(1)"})
    assert bad.status_code == 422

def test_refresh_rejects_token_without_jti(client, api):
    user = api.register()

    token = jwt.encode(
        {
            "sub": str(user.id),
            "type": "refresh",
            "exp": datetime.now(UTC) + timedelta(minutes=10),
        },
        settings.SECRET_KEY,
        algorithm=settings.JWT_ALGORITHM,
    )

    response = client.post(
        "/api/auth/refresh",
        json={"refresh_token": token},
    )

    assert response.status_code == 401


def test_refresh_rejects_invalid_subject(client):
    token = jwt.encode(
        {
            "sub": "not-a-valid-user-id",
            "type": "refresh",
            "jti": "test-invalid-subject",
            "exp": datetime.now(UTC) + timedelta(minutes=10),
        },
        settings.SECRET_KEY,
        algorithm=settings.JWT_ALGORITHM,
    )

    response = client.post(
        "/api/auth/refresh",
        json={"refresh_token": token},
    )

    assert response.status_code == 401


def test_refresh_rejects_mismatched_user_id(client, api):
    first_user = api.register(email="first@example.com")
    second_user = api.register(email="second@example.com")

    original_payload = jwt.decode(
        first_user.refresh_token,
        settings.SECRET_KEY,
        algorithms=[settings.JWT_ALGORITHM],
    )

    mismatched_token = jwt.encode(
        {
            **original_payload,
            "sub": str(second_user.id),
        },
        settings.SECRET_KEY,
        algorithm=settings.JWT_ALGORITHM,
    )

    response = client.post(
        "/api/auth/refresh",
        json={"refresh_token": mismatched_token},
    )

    assert response.status_code == 401


def test_deactivated_user_cannot_refresh_token(client, team):
    admin = team["admin"]
    dev = team["dev"]

    deactivation = admin.delete(f"/api/users/{dev.id}")
    assert deactivation.status_code == 200

    response = client.post(
        "/api/auth/refresh",
        json={"refresh_token": dev.refresh_token},
    )

    assert response.status_code == 401
    assert response.json()["code"] == "invalid_refresh_token"


def test_logout_with_invalid_refresh_token_does_not_revoke_valid_token(
    client, api
):
    user = api.register()

    logout_response = user.post(
        "/api/auth/logout",
        json={"refresh_token": "malformed-refresh-token"},
    )

    assert logout_response.status_code == 200

    refresh_response = client.post(
        "/api/auth/refresh",
        json={"refresh_token": user.refresh_token},
    )

    assert refresh_response.status_code == 200
