from datetime import date, timedelta


def test_empty_dashboard(team):
    summary = team["dev"].get("/api/dashboard/summary").json()
    assert summary == {
        "total_projects": 0,
        "total_issues": 0,
        "open_issues": 0,
        "resolved_issues": 0,
        "critical_issues": 0,
        "overdue_issues": 0,
        "my_assigned_issues": 0,
    }
    stats = team["dev"].get("/api/dashboard/issue-statistics").json()
    assert all(item["count"] == 0 for item in stats["by_status"])
    assert len(stats["over_time"]) == 30 and stats["by_assignee"] == []


def test_dashboard_reflects_database(team, make_issue, project):
    dev, qa, pm = team["dev"], team["qa"], team["pm"]
    a = make_issue(priority="critical", assignee_id=dev.id)
    make_issue(priority="high", assignee_id=dev.id, due_date=(date.today() - timedelta(days=1)).isoformat())
    make_issue(priority="low", issue_type="task")
    for status in ("in_progress", "in_review"):
        dev.patch(f"/api/issues/{a['id']}/status", json={"status": status})
    qa.patch(f"/api/issues/{a['id']}/status", json={"status": "resolved"})

    summary = dev.get("/api/dashboard/summary").json()
    assert summary == {
        "total_projects": 1,
        "total_issues": 3,
        "open_issues": 2,
        "resolved_issues": 1,
        "critical_issues": 0,  # the only critical issue is resolved
        "overdue_issues": 1,
        "my_assigned_issues": 1,
    }

    stats = pm.get("/api/dashboard/issue-statistics", params={"days": 7}).json()
    status_counts = {s["key"]: s["count"] for s in stats["by_status"]}
    assert status_counts["open"] == 2 and status_counts["resolved"] == 1
    priorities = {p["key"]: p["count"] for p in stats["by_priority"]}
    assert priorities == {"critical": 1, "high": 1, "medium": 0, "low": 1}
    assert {t["key"]: t["count"] for t in stats["by_type"]}["task"] == 1
    assignees = {a["label"]: a["count"] for a in stats["by_assignee"]}
    assert assignees == {"Dev One": 1, "Unassigned": 1}
    today = stats["over_time"][-1]
    assert len(stats["over_time"]) == 7 and today["date"] == date.today().isoformat()
    assert today["created"] == 3 and today["resolved"] == 1

    projects = pm.get("/api/dashboard/project-statistics").json()["projects"]
    assert projects == [
        {
            "id": project["id"],
            "name": "Payments Platform",
            "project_key": "PAY",
            "status": "active",
            "total": 3,
            "done": 1,
            "open": 2,
            "percent_complete": 33.3,
        }
    ]


def test_dashboard_is_scoped_to_visible_projects(team, make_issue, project):
    make_issue()
    assert team["outsider"].get("/api/dashboard/summary").json()["total_issues"] == 0
    assert team["admin"].get("/api/dashboard/summary").json()["total_issues"] == 1
    assert team["outsider"].get("/api/dashboard/summary", params={"project_id": project["id"]}).status_code == 404
    filtered = team["dev"].get("/api/dashboard/issue-statistics", params={"project_id": project["id"]})
    assert filtered.status_code == 200
    assert team["dev"].get("/api/dashboard/issue-statistics", params={"days": 3}).status_code == 422
