def test_only_admin_and_pm_can_create_projects(team):
    assert team["dev"].post("/api/projects", json={"name": "Nope"}).status_code == 403
    assert team["qa"].post("/api/projects", json={"name": "Nope"}).status_code == 403
    res = team["admin"].post("/api/projects", json={"name": "Admin Project"})
    assert res.status_code == 201


def test_create_project_generates_unique_keys(team):
    pm = team["pm"]
    a = pm.post("/api/projects", json={"name": "Mobile App"}).json()
    b = pm.post("/api/projects", json={"name": "Mobile Apps"}).json()
    c = pm.post("/api/projects", json={"name": "Website"}).json()
    assert a["project_key"] == "MA" and b["project_key"] == "MA2" and c["project_key"] == "WEBS"
    dup = pm.post("/api/projects", json={"name": "Dup", "project_key": "ma"})
    assert dup.status_code == 409 and dup.json()["code"] == "key_taken"
    bad = pm.post("/api/projects", json={"name": "Bad", "project_key": "1X"})
    assert bad.status_code == 422


def test_project_creator_is_manager_and_members_added(project, team):
    roles = {m["user"]["email"]: m["member_role"] for m in project["members"]}
    assert roles == {
        "pm@example.com": "manager",
        "dev@example.com": "member",
        "dev2@example.com": "member",
        "qa@example.com": "member",
    }
    assert project["can_manage"] is True and project["my_role"] == "owner"


def test_project_dates_validation(team):
    res = team["pm"].post("/api/projects", json={"name": "Dates", "start_date": "2026-05-10", "due_date": "2026-05-01"})
    assert res.status_code == 422


def test_project_visibility_is_restricted_to_members(project, team):
    pid = project["id"]
    assert team["outsider"].get(f"/api/projects/{pid}").status_code == 404
    assert team["outsider"].get("/api/projects").json()["total"] == 0
    assert team["dev"].get(f"/api/projects/{pid}").json()["my_role"] == "member"
    assert team["admin"].get("/api/projects").json()["total"] == 1


def test_update_project_permissions(project, team):
    pid = project["id"]
    assert team["dev"].put(f"/api/projects/{pid}", json={"name": "Hijack"}).status_code == 403
    res = team["pm"].put(f"/api/projects/{pid}", json={"name": "Payments v2", "description": "Updated"})
    assert res.status_code == 200 and res.json()["name"] == "Payments v2"
    bad = team["pm"].put(f"/api/projects/{pid}", json={"start_date": "2026-06-01", "due_date": "2026-01-01"})
    assert bad.status_code == 422


def test_search_filter_and_sort_projects(team):
    pm = team["pm"]
    for name in ("Alpha Service", "Beta Portal", "Gamma Data"):
        pm.post("/api/projects", json={"name": name})
    res = pm.get("/api/projects", params={"search": "portal"}).json()
    assert [p["name"] for p in res["items"]] == ["Beta Portal"]
    names = [
        p["name"] for p in pm.get("/api/projects", params={"sort_by": "name", "sort_order": "asc"}).json()["items"]
    ]
    assert names == sorted(names)


def test_member_management(project, team):
    pid, pm = project["id"], team["pm"]
    outsider = team["outsider"]
    assert team["dev"].post(f"/api/projects/{pid}/members", json={"user_id": outsider.id}).status_code == 403
    added = pm.post(f"/api/projects/{pid}/members", json={"user_id": outsider.id})
    assert added.status_code == 201
    assert pm.post(f"/api/projects/{pid}/members", json={"user_id": outsider.id}).status_code == 409
    assert outsider.get(f"/api/projects/{pid}").status_code == 200
    # promote to manager
    promoted = pm.patch(f"/api/projects/{pid}/members/{outsider.id}", json={"member_role": "manager"})
    assert promoted.json()["member_role"] == "manager"
    assert outsider.put(f"/api/projects/{pid}", json={"description": "managed"}).status_code == 200
    # owner cannot be demoted or removed
    assert pm.patch(f"/api/projects/{pid}/members/{pm.id}", json={"member_role": "member"}).status_code == 422
    assert pm.delete(f"/api/projects/{pid}/members/{pm.id}").status_code == 422
    assert pm.delete(f"/api/projects/{pid}/members/{outsider.id}").status_code == 204
    assert outsider.get(f"/api/projects/{pid}").status_code == 404
    assert pm.post(f"/api/projects/{pid}/members", json={"user_id": 99999}).status_code == 422


def test_removing_member_unassigns_their_open_issues(project, team, make_issue):
    issue = make_issue(assignee_id=team["dev"].id)
    team["pm"].delete(f"/api/projects/{project['id']}/members/{team['dev'].id}")
    assert team["pm"].get(f"/api/issues/{issue['id']}").json()["assignee"] is None


def test_archive_and_delete_safeguards(project, team, make_issue):
    pid, pm = project["id"], team["pm"]
    make_issue()
    assert pm.delete(f"/api/projects/{pid}", params={"confirm_key": "PAY"}).status_code == 409  # not archived
    archived = pm.post(f"/api/projects/{pid}/archive")
    assert archived.json()["status"] == "archived"
    assert pm.get("/api/projects").json()["total"] == 0
    assert pm.get("/api/projects", params={"include_archived": True}).json()["total"] == 1
    # archived projects are read-only for issues
    res = team["qa"].post("/api/issues", json={"project_id": pid, "title": "Late bug"})
    assert res.status_code == 422
    assert team["dev"].delete(f"/api/projects/{pid}", params={"confirm_key": "PAY"}).status_code == 403
    assert pm.delete(f"/api/projects/{pid}", params={"confirm_key": "WRONG"}).status_code == 422
    assert pm.delete(f"/api/projects/{pid}", params={"confirm_key": "pay"}).status_code == 204
    assert pm.get(f"/api/projects/{pid}").status_code == 404


def test_unarchive_and_activity_feed(project, team):
    pid, pm = project["id"], team["pm"]
    pm.post(f"/api/projects/{pid}/archive")
    assert pm.post(f"/api/projects/{pid}/unarchive").json()["status"] == "active"
    actions = [a["action"] for a in pm.get(f"/api/projects/{pid}/activity").json()]
    assert "project_created" in actions and "member_added" in actions and "project_archived" in actions


def test_ownership_transfer(project, team):
    pid = project["id"]
    res = team["pm"].put(f"/api/projects/{pid}", json={"owner_id": team["qa"].id})
    assert res.status_code == 200 and res.json()["owner"]["id"] == team["qa"].id
