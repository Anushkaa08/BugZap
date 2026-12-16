"""Comments, attachments, notifications and activity logs."""

from datetime import date, timedelta

from app.models import ActivityLog


# ---------------------------------------------------------------- comments
def test_comment_crud_and_permissions(team, make_issue):
    issue = make_issue(assignee_id=team["dev"].id)
    url = f"/api/issues/{issue['id']}/comments"
    first = team["dev"].post(url, json={"body": "  Looking into it  "})
    assert first.status_code == 201 and first.json()["body"] == "Looking into it"
    team["qa"].post(url, json={"body": "Thanks!"})
    assert team["dev"].post(url, json={"body": "   "}).status_code == 422

    comments = team["pm"].get(url).json()
    assert [c["body"] for c in comments] == ["Looking into it", "Thanks!"]  # chronological
    assert comments[0]["author"]["full_name"] == "Dev One"
    assert team["outsider"].get(url).status_code == 404

    cid = first.json()["id"]
    assert team["qa"].put(f"/api/comments/{cid}", json={"body": "edited by qa"}).status_code == 403
    edited = team["dev"].put(f"/api/comments/{cid}", json={"body": "Root cause found"})
    assert edited.status_code == 200 and edited.json()["is_edited"] is True and edited.json()["edited_at"]

    history = team["pm"].get(f"/api/issues/{issue['id']}/history").json()
    edit_log = next(h for h in history if h["action"] == "comment_edited")
    assert edit_log["old_value"] == "Looking into it" and edit_log["new_value"] == "Root cause found"

    assert team["qa"].delete(f"/api/comments/{cid}").status_code == 403
    second_id = comments[1]["id"]
    assert team["pm"].delete(f"/api/comments/{second_id}").status_code == 204  # managers can moderate
    assert team["dev"].delete(f"/api/comments/{cid}").status_code == 204
    assert team["pm"].get(url).json() == []
    assert team["dev"].put("/api/comments/9999", json={"body": "x"}).status_code == 404


def test_comment_notifies_reporter_and_assignee_but_not_author(team, make_issue):
    issue = make_issue(assignee_id=team["dev"].id)  # reporter = qa
    team["pm"].post(f"/api/issues/{issue['id']}/comments", json={"body": "Any update?"})
    for user in (team["qa"], team["dev"]):
        types = [n["type"] for n in user.get("/api/notifications").json()["items"]]
        assert "issue_commented" in types
    assert team["pm"].get("/api/notifications/unread-count").json()["unread"] == 0


def test_notification_preferences_are_respected(team, make_issue):
    team["dev"].patch("/api/notifications/read-all")  # clear the "added to project" notice
    team["dev"].put("/api/settings", json={"notify_assignments": False})
    make_issue(assignee_id=team["dev"].id)
    assert team["dev"].get("/api/notifications/unread-count").json()["unread"] == 0


# ---------------------------------------------------------------- notifications
def test_notification_read_flow(team, make_issue):
    team["dev"].patch("/api/notifications/read-all")  # clear the "added to project" notice
    make_issue(assignee_id=team["dev"].id)
    make_issue(title="Another one", assignee_id=team["dev"].id)
    dev = team["dev"]
    assert dev.get("/api/notifications/unread-count").json()["unread"] == 2
    items = dev.get("/api/notifications").json()["items"]
    read = dev.patch(f"/api/notifications/{items[0]['id']}/read")
    assert read.status_code == 200 and read.json()["is_read"] is True
    unread = dev.get("/api/notifications", params={"unread_only": True}).json()
    assert unread["total"] == 1 and unread["items"][0]["id"] == items[1]["id"]
    # cannot touch someone else's notification
    assert team["qa"].patch(f"/api/notifications/{items[1]['id']}/read").status_code == 404
    assert dev.patch("/api/notifications/read-all").json() == {"unread": 0}
    assert dev.get("/api/notifications/unread-count").json()["unread"] == 0


def test_project_membership_notification(team, project):
    notes = team["dev"].get("/api/notifications").json()["items"]
    assert notes[0]["type"] == "project_assigned" and notes[0]["link"] == f"/projects/{project['id']}"


def test_due_soon_notifications_are_generated_once(team, make_issue):
    make_issue(
        assignee_id=team["dev"].id, title="Due tomorrow", due_date=(date.today() + timedelta(days=1)).isoformat()
    )
    make_issue(assignee_id=team["dev"].id, title="Overdue", due_date=(date.today() - timedelta(days=3)).isoformat())
    make_issue(assignee_id=team["dev"].id, title="Far away", due_date=(date.today() + timedelta(days=30)).isoformat())
    dev = team["dev"]
    dev.patch("/api/notifications/read-all")
    dev.get("/api/notifications")  # triggers generation
    dev.get("/api/notifications")
    due = [n for n in dev.get("/api/notifications").json()["items"] if n["type"] == "due_soon"]
    assert sorted(n["title"] for n in due) == ["PAY-1 is due soon", "PAY-2 is overdue"]


# ---------------------------------------------------------------- attachments
PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 64


def test_attachment_upload_download_delete(team, make_issue):
    issue = make_issue()
    url = f"/api/issues/{issue['id']}/attachments"
    res = team["qa"].post(url, files={"file": ("screen shot.png", PNG, "image/png")})
    assert res.status_code == 201, res.text
    att = res.json()
    assert att["original_filename"] == "screen shot.png" and att["size_bytes"] == len(PNG)
    detail = team["pm"].get(f"/api/issues/{issue['id']}").json()
    assert detail["attachments"][0]["id"] == att["id"]

    download = team["dev"].get(f"/api/attachments/{att['id']}/download")
    assert download.status_code == 200 and download.content == PNG
    assert download.headers["x-content-type-options"] == "nosniff"
    assert team["outsider"].get(f"/api/attachments/{att['id']}/download").status_code == 404

    assert team["dev"].delete(f"/api/attachments/{att['id']}").status_code == 403
    assert team["qa"].delete(f"/api/attachments/{att['id']}").status_code == 204
    assert team["qa"].get(f"/api/attachments/{att['id']}/download").status_code == 404


def test_attachment_validation(team, make_issue, monkeypatch):
    from app.core.config import settings

    issue = make_issue()
    url = f"/api/issues/{issue['id']}/attachments"
    qa = team["qa"]
    exe = qa.post(url, files={"file": ("virus.exe", b"MZ....", "application/octet-stream")})
    assert exe.status_code == 422 and exe.json()["code"] == "invalid_file_type"
    fake_png = qa.post(url, files={"file": ("fake.png", b"MZ not a png at all", "image/png")})
    assert fake_png.status_code == 422 and fake_png.json()["code"] == "invalid_file"
    empty = qa.post(url, files={"file": ("empty.txt", b"", "text/plain")})
    assert empty.status_code == 422
    traversal = qa.post(url, files={"file": ("../../etc/notes.txt", b"hello", "text/plain")})
    assert traversal.status_code == 201 and traversal.json()["original_filename"] == "notes.txt"

    monkeypatch.setattr(settings, "MAX_UPLOAD_SIZE_MB", 0)
    too_big = qa.post(url, files={"file": ("log.txt", b"x" * 10, "text/plain")})
    assert too_big.status_code == 422 and too_big.json()["code"] == "file_too_large"


# ---------------------------------------------------------------- activity log
def test_activity_log_has_no_write_api(team, make_issue, db):
    issue = make_issue()
    entry = db.query(ActivityLog).filter(ActivityLog.entity_id == issue["id"]).first()
    for method in ("put", "patch", "delete"):
        res = getattr(team["admin"].client, method)(f"/api/activity/{entry.id}", headers=team["admin"].headers)
        assert res.status_code in (404, 405)


def test_dashboard_activity_feed_scoped(team, make_issue):
    make_issue()
    feed = team["dev"].get("/api/dashboard/activity").json()
    assert feed and feed[0]["action"] == "issue_created"
    assert team["outsider"].get("/api/dashboard/activity").json() == []
