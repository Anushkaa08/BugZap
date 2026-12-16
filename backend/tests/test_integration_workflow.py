"""End-to-end API workflow from the specification:

register -> login -> create project -> add members -> create bug -> assign ->
developer works it -> QA reviews -> resolved -> dashboard updates -> activity log
records the whole story.
"""

from tests.conftest import PASSWORD


def _login(client, email):
    res = client.post("/api/auth/login", json={"email": email, "password": PASSWORD})
    assert res.status_code == 200, res.text
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def test_complete_bug_lifecycle(client):
    # 1-2. Users register and log in
    for name, email, role in [
        ("Alice Admin", "alice@bugzap.dev", "developer"),  # first account -> admin
        ("Mona Manager", "mona@bugzap.dev", "project_manager"),
        ("Dan Developer", "dan@bugzap.dev", "developer"),
        ("Quinn Tester", "quinn@bugzap.dev", "qa_tester"),
    ]:
        res = client.post(
            "/api/auth/register", json={"full_name": name, "email": email, "password": PASSWORD, "role": role}
        )
        assert res.status_code == 201
    pm, dev, qa = (
        _login(client, "mona@bugzap.dev"),
        _login(client, "dan@bugzap.dev"),
        _login(client, "quinn@bugzap.dev"),
    )
    users = {u["email"]: u["id"] for u in client.get("/api/users", headers=pm).json()["items"]}

    # 3. PM creates a project
    project = client.post("/api/projects", headers=pm, json={"name": "BugZap Web", "project_key": "WEB"}).json()
    pid = project["id"]

    # 4. PM adds team members
    for email in ("dan@bugzap.dev", "quinn@bugzap.dev"):
        assert (
            client.post(f"/api/projects/{pid}/members", headers=pm, json={"user_id": users[email]}).status_code == 201
        )

    before = client.get("/api/dashboard/summary", headers=pm).json()
    assert before["total_issues"] == 0

    # 5. QA reports a bug
    bug = client.post(
        "/api/issues",
        headers=qa,
        json={
            "project_id": pid,
            "title": "Login fails with uppercase email",
            "priority": "high",
            "severity": "major",
            "steps_to_reproduce": "Sign in as USER@EXAMPLE.COM",
            "expected_result": "Signed in",
            "actual_result": "401 error",
        },
    ).json()
    bid = bug["id"]
    assert bug["issue_key"] == "WEB-1"

    # 6. PM assigns it to the developer
    assert (
        client.patch(
            f"/api/issues/{bid}/assignee", headers=pm, json={"assignee_id": users["dan@bugzap.dev"]}
        ).status_code
        == 200
    )
    assert client.get("/api/dashboard/summary", headers=dev).json()["my_assigned_issues"] == 1

    # 7. Developer works on it and sends it for review
    for status in ("in_progress", "in_review"):
        assert client.patch(f"/api/issues/{bid}/status", headers=dev, json={"status": status}).status_code == 200
    client.post(f"/api/issues/{bid}/comments", headers=dev, json={"body": "Emails are now normalised to lowercase."})

    # 8. QA reviews: sends it back once, then resolves
    assert client.patch(f"/api/issues/{bid}/status", headers=qa, json={"status": "in_progress"}).status_code == 200
    client.post(f"/api/issues/{bid}/comments", headers=qa, json={"body": "Still fails on the mobile app."})
    for status in ("in_review",):
        client.patch(f"/api/issues/{bid}/status", headers=dev, json={"status": status})

    # 9. QA resolves it
    resolved = client.patch(
        f"/api/issues/{bid}/status", headers=qa, json={"status": "resolved", "resolution": "Fixed in 1.4.2"}
    )
    assert resolved.status_code == 200 and resolved.json()["status"] == "resolved"

    # 10. Dashboard statistics update
    after = client.get("/api/dashboard/summary", headers=pm).json()
    assert after["total_issues"] == 1 and after["resolved_issues"] == 1 and after["open_issues"] == 0
    progress = client.get("/api/dashboard/project-statistics", headers=pm).json()["projects"][0]
    assert progress["percent_complete"] == 100.0

    # 11. Activity log records the complete workflow (newest first)
    history = client.get(f"/api/issues/{bid}/history", headers=pm).json()
    story = [(h["action"], h["new_value"]) for h in reversed(history)]
    assert story == [
        ("issue_created", "Login fails with uppercase email"),
        ("assignee_changed", "Dan Developer"),
        ("status_changed", "in_progress"),
        ("status_changed", "in_review"),
        ("comment_added", "Emails are now normalised to lowercase."),
        ("status_changed", "in_progress"),
        ("comment_added", "Still fails on the mobile app."),
        ("status_changed", "in_review"),
        ("status_changed", "resolved"),
    ]
    project_feed = {a["action"] for a in client.get(f"/api/projects/{pid}/activity", headers=pm).json()}
    assert {"project_created", "member_added", "issue_created", "status_changed"} <= project_feed

    # Notifications reached the right people
    dev_types = {n["type"] for n in client.get("/api/notifications", headers=dev).json()["items"]}
    assert {"project_assigned", "issue_assigned", "status_changed", "issue_commented"} <= dev_types
