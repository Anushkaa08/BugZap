def test_admin_can_create_user_others_cannot(team):
    admin, dev = team["admin"], team["dev"]
    payload = {"full_name": "New Hire", "email": "hire@example.com", "password": "Passw0rd1", "role": "project_manager"}
    assert dev.post("/api/users", json=payload).status_code == 403
    res = admin.post("/api/users", json=payload)
    assert res.status_code == 201 and res.json()["role"] == "project_manager"


def test_list_search_filter_and_paginate_users(team):
    admin = team["admin"]
    res = admin.get("/api/users", params={"page_size": 2})
    body = res.json()
    assert res.status_code == 200 and body["total"] == 6 and len(body["items"]) == 2 and body["pages"] == 3
    search = admin.get("/api/users", params={"search": "quinn"}).json()
    assert [u["email"] for u in search["items"]] == ["qa@example.com"]
    devs = admin.get("/api/users", params={"role": "developer"}).json()
    assert {u["email"] for u in devs["items"]} == {"dev@example.com", "dev2@example.com", "out@example.com"}


def test_non_admin_only_sees_active_users(team):
    admin, dev = team["admin"], team["dev"]
    admin.delete(f"/api/users/{team['outsider'].id}")
    assert dev.get("/api/users", params={"is_active": False}).json()["total"] == 5
    assert admin.get("/api/users", params={"is_active": False}).json()["total"] == 1


def test_get_user_profile_with_stats(team, make_issue):
    make_issue(assignee_id=team["dev"].id)
    res = team["pm"].get(f"/api/users/{team['dev'].id}")
    assert res.status_code == 200
    assert res.json()["stats"] == {"assigned_open": 1, "reported": 0, "resolved": 0, "projects": 1}
    assert team["pm"].get("/api/users/99999").status_code == 404
    activity = team["pm"].get(f"/api/users/{team['qa'].id}/activity")
    assert activity.status_code == 200 and activity.json()[0]["action"] == "assignee_changed"


def test_users_can_only_edit_themselves_and_not_their_role(team):
    dev, dev2, admin = team["dev"], team["dev2"], team["admin"]
    assert dev.put(f"/api/users/{dev2.id}", json={"full_name": "Hacked"}).status_code == 403
    res = dev.put(f"/api/users/{dev.id}", json={"role": "admin", "full_name": "Dev Uno"})
    assert res.status_code == 200
    assert res.json()["role"] == "developer" and res.json()["full_name"] == "Dev Uno"
    promoted = admin.put(f"/api/users/{dev.id}", json={"role": "project_manager"})
    assert promoted.json()["role"] == "project_manager"


def test_email_change_must_be_unique(team):
    res = team["dev"].put(f"/api/users/{team['dev'].id}", json={"email": "qa@example.com"})
    assert res.status_code == 409


def test_deactivation_rules(team):
    admin, dev = team["admin"], team["dev"]
    assert dev.delete(f"/api/users/{team['qa'].id}").status_code == 403
    assert admin.delete(f"/api/users/{admin.id}").status_code == 422  # cannot deactivate self
    res = admin.delete(f"/api/users/{dev.id}")
    assert res.status_code == 200 and res.json()["is_active"] is False
    # last admin cannot be demoted
    assert admin.put(f"/api/users/{admin.id}", json={"role": "developer"}).status_code == 422
    reactivated = admin.put(f"/api/users/{dev.id}", json={"is_active": True})
    assert reactivated.json()["is_active"] is True


def test_settings_roundtrip(team):
    dev = team["dev"]
    initial = dev.get("/api/settings").json()
    assert initial["theme"] == "system" and initial["notify_comments"] is True
    res = dev.put("/api/settings", json={"theme": "dark", "notify_comments": False})
    assert res.status_code == 200 and res.json()["theme"] == "dark" and res.json()["notify_comments"] is False
    assert dev.put("/api/settings", json={"theme": "neon"}).status_code == 422
