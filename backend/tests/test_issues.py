from datetime import date, timedelta

import pytest


def test_create_issue_generates_sequential_keys_and_logs(team, make_issue, project):
    first = make_issue(
        description="Clicking pay does nothing",
        priority="high",
        severity="major",
        environment="Chrome 131 / Windows 11",
        steps_to_reproduce="1. Add item\n2. Click pay",
        expected_result="Payment dialog opens",
        actual_result="Nothing happens",
        due_date=(date.today() + timedelta(days=5)).isoformat(),
    )
    second = make_issue(title="Second issue", issue_type="task")
    assert first["issue_key"] == "PAY-1" and second["issue_key"] == "PAY-2"
    assert first["status"] == "open" and first["reporter"]["id"] == team["qa"].id
    assert first["environment"].startswith("Chrome") and first["priority"] == "high"
    history = team["qa"].get(f"/api/issues/{first['id']}/history").json()
    assert history[0]["action"] == "issue_created"


def test_create_issue_validation(team, project):
    qa = team["qa"]
    assert qa.post("/api/issues", json={"project_id": project["id"], "title": "ab"}).status_code == 422
    bad = qa.post("/api/issues", json={"project_id": project["id"], "title": "Valid", "priority": "urgent"})
    assert bad.status_code == 422
    missing = qa.post("/api/issues", json={"project_id": 9999, "title": "Valid title"})
    assert missing.status_code == 404
    # assignee must be a project member
    res = qa.post(
        "/api/issues", json={"project_id": project["id"], "title": "Valid", "assignee_id": team["outsider"].id}
    )
    assert res.status_code == 422 and "member" in res.json()["detail"]


def test_outsider_cannot_see_or_create_issues(team, make_issue, project):
    issue = make_issue()
    outsider = team["outsider"]
    assert outsider.get(f"/api/issues/{issue['id']}").status_code == 404
    assert outsider.get("/api/issues").json()["total"] == 0
    assert outsider.post("/api/issues", json={"project_id": project["id"], "title": "Sneaky"}).status_code == 404
    assert outsider.put(f"/api/issues/{issue['id']}", json={"title": "Hacked"}).status_code == 404
    assert outsider.patch(f"/api/issues/{issue['id']}/status", json={"status": "in_progress"}).status_code == 404


def test_update_issue_tracks_each_change(team, make_issue):
    issue = make_issue()
    res = team["qa"].put(
        f"/api/issues/{issue['id']}",
        json={"title": "Checkout button broken on Safari", "priority": "critical", "description": "More detail"},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["priority"] == "critical" and body["title"].endswith("Safari")
    history = team["qa"].get(f"/api/issues/{issue['id']}/history").json()
    by_field = {h["field"]: h for h in history if h["field"]}
    assert by_field["priority"]["action"] == "priority_changed"
    assert by_field["priority"]["old_value"] == "medium" and by_field["priority"]["new_value"] == "critical"
    assert by_field["title"]["old_value"] == "Checkout button unresponsive"
    assert by_field["description"]["old_value"] is None  # long text values are not duplicated in the log


def test_only_participants_can_edit(team, make_issue):
    issue = make_issue(by=team["dev"])  # reporter dev, not assigned
    assert team["dev2"].put(f"/api/issues/{issue['id']}", json={"title": "Not mine"}).status_code == 403
    assert team["dev"].put(f"/api/issues/{issue['id']}", json={"title": "Mine to edit"}).status_code == 200
    assert team["qa"].put(f"/api/issues/{issue['id']}", json={"severity": "blocker"}).status_code == 200


def test_assign_issue_and_notify(team, make_issue):
    issue = make_issue()
    res = team["pm"].patch(f"/api/issues/{issue['id']}/assignee", json={"assignee_id": team["dev"].id})
    assert res.status_code == 200 and res.json()["assignee"]["id"] == team["dev"].id
    notes = team["dev"].get("/api/notifications").json()["items"]
    assert notes[0]["type"] == "issue_assigned" and notes[0]["link"] == f"/issues/{issue['id']}"
    unassign = team["pm"].patch(f"/api/issues/{issue['id']}/assignee", json={"assignee_id": None})
    assert unassign.json()["assignee"] is None
    assert team["pm"].patch(f"/api/issues/{issue['id']}/assignee", json={"assignee_id": 9999}).status_code == 422


def test_full_status_lifecycle(team, make_issue):
    issue = make_issue(assignee_id=team["dev"].id)
    iid, dev, qa = issue["id"], team["dev"], team["qa"]

    detail = dev.get(f"/api/issues/{iid}").json()
    assert detail["allowed_transitions"] == ["in_progress"]  # dev cannot close
    assert dev.patch(f"/api/issues/{iid}/status", json={"status": "in_progress"}).json()["status"] == "in_progress"
    assert dev.patch(f"/api/issues/{iid}/status", json={"status": "in_review"}).json()["status"] == "in_review"
    # Developers cannot verify their own work.
    denied = dev.patch(f"/api/issues/{iid}/status", json={"status": "resolved"})
    assert denied.status_code == 403
    resolved = qa.patch(f"/api/issues/{iid}/status", json={"status": "resolved", "resolution": "Fixed in v1.2"})
    assert resolved.status_code == 200
    body = resolved.json()
    assert body["status"] == "resolved" and body["resolution"] == "Fixed in v1.2" and body["resolved_at"]
    reopened = qa.patch(f"/api/issues/{iid}/status", json={"status": "reopened"}).json()
    assert reopened["status"] == "reopened" and reopened["resolved_at"] is None
    assert dev.patch(f"/api/issues/{iid}/status", json={"status": "in_progress"}).status_code == 200
    statuses = [h["new_value"] for h in qa.get(f"/api/issues/{iid}/history").json() if h["action"] == "status_changed"]
    assert statuses == ["in_progress", "reopened", "resolved", "in_review", "in_progress"]


@pytest.mark.parametrize(
    ("path", "target"),
    [([], "resolved"), ([], "in_review"), (["in_progress"], "closed"), (["closed"], "in_progress")],
)
def test_invalid_transitions_are_rejected(team, make_issue, path, target):
    issue = make_issue()
    for step in path:
        assert team["pm"].patch(f"/api/issues/{issue['id']}/status", json={"status": step}).status_code == 200
    res = team["pm"].patch(f"/api/issues/{issue['id']}/status", json={"status": target})
    assert res.status_code == 422 and res.json()["code"] == "invalid_transition"


def test_reporter_can_reopen_own_closed_issue(team, make_issue):
    issue = make_issue(by=team["dev"])
    team["pm"].patch(f"/api/issues/{issue['id']}/status", json={"status": "closed"})
    res = team["dev"].patch(f"/api/issues/{issue['id']}/status", json={"status": "reopened"})
    assert res.status_code == 200 and res.json()["status"] == "reopened"


def test_status_change_notifies_reporter_and_assignee(team, make_issue):
    issue = make_issue(assignee_id=team["dev"].id)
    team["dev"].patch(f"/api/issues/{issue['id']}/status", json={"status": "in_progress"})
    qa_notes = team["qa"].get("/api/notifications").json()["items"]
    assert qa_notes[0]["type"] == "status_changed" and "In Progress" in qa_notes[0]["title"]
    # the actor is not notified about their own change
    assert all(n["type"] != "status_changed" for n in team["dev"].get("/api/notifications").json()["items"])


def test_delete_issue_permissions(team, make_issue):
    issue = make_issue()
    assert team["qa"].delete(f"/api/issues/{issue['id']}").status_code == 403
    assert team["pm"].delete(f"/api/issues/{issue['id']}").status_code == 204
    assert team["pm"].get(f"/api/issues/{issue['id']}").status_code == 404
    other = make_issue()
    assert team["admin"].delete(f"/api/issues/{other['id']}").status_code == 204


def test_search_filter_sort_and_paginate(team, make_issue, project):
    make_issue(title="Login page crash", priority="critical", severity="blocker", assignee_id=team["dev"].id)
    make_issue(title="Typo in footer", priority="low", issue_type="documentation", severity="trivial")
    make_issue(title="Add dark mode", priority="medium", issue_type="feature", assignee_id=team["dev2"].id)
    make_issue(
        by=team["dev"], title="Slow login API", priority="high", due_date=(date.today() - timedelta(days=1)).isoformat()
    )
    qa = team["qa"]

    def search(**params):
        res = qa.get("/api/issues", params=params)
        assert res.status_code == 200, res.text
        return res.json()

    assert search()["total"] == 4
    assert {i["title"] for i in search(q="login")["items"]} == {"Login page crash", "Slow login API"}
    assert search(q="PAY-2")["items"][0]["title"] == "Typo in footer"
    assert search(priority=["critical", "high"])["total"] == 2
    assert search(issue_type="feature")["items"][0]["title"] == "Add dark mode"
    assert search(severity="blocker")["total"] == 1
    assert search(assignee_id=team["dev"].id)["total"] == 1
    assert search(unassigned=True)["total"] == 2
    assert search(reporter_id=team["dev"].id)["total"] == 1
    assert search(overdue=True)["items"][0]["title"] == "Slow login API"
    assert search(project_id=project["id"], status="open")["total"] == 4
    assert search(created_from=date.today().isoformat(), created_to=date.today().isoformat())["total"] == 4
    assert search(created_to=(date.today() - timedelta(days=3)).isoformat())["total"] == 0

    by_priority = [i["priority"] for i in search(sort_by="priority", sort_order="asc")["items"]]
    assert by_priority == ["critical", "high", "medium", "low"]
    by_title = [i["title"] for i in search(sort_by="title", sort_order="asc")["items"]]
    assert by_title == sorted(by_title)

    page = search(page=2, page_size=3)
    assert page["page"] == 2 and page["pages"] == 2 and len(page["items"]) == 1
    assert qa.get("/api/issues", params={"page_size": 500}).status_code == 422
    assert qa.get("/api/issues", params={"sort_by": "password"}).status_code == 422

    mine = team["dev"].get("/api/issues", params={"assigned_to_me": True}).json()
    assert [i["title"] for i in mine["items"]] == ["Login page crash"]


def test_issue_detail_flags(team, make_issue):
    issue = make_issue(assignee_id=team["dev"].id, due_date=(date.today() - timedelta(days=2)).isoformat())
    detail = team["pm"].get(f"/api/issues/{issue['id']}").json()
    assert detail["can_edit"] and detail["can_delete"] and detail["is_overdue"]
    assert set(detail["allowed_transitions"]) == {"in_progress", "closed"}
    dev2_view = team["dev2"].get(f"/api/issues/{issue['id']}").json()
    assert dev2_view["can_edit"] is False and dev2_view["allowed_transitions"] == []
