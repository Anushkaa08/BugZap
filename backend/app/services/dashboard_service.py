"""Dashboard analytics. Every figure is computed from the database and scoped to
the projects the requesting user can see."""

from datetime import UTC, date, datetime, time, timedelta

from sqlalchemy import case, func, select
from sqlalchemy.orm import Session

from app.core.permissions import DONE_STATUSES, accessible_project_ids
from app.models import Issue, IssuePriority, IssueStatus, IssueType, Project, ProjectStatus, User


def _label(value: str) -> str:
    return value.replace("_", " ").title()


def _scope(stmt, user: User, column):
    visible = accessible_project_ids(user)
    return stmt.where(column.in_(visible)) if visible is not None else stmt


def _issues(stmt, user: User, project_id: int | None):
    stmt = _scope(stmt, user, Issue.project_id)
    if project_id is not None:
        stmt = stmt.where(Issue.project_id == project_id)
    return stmt


def summary(db: Session, user: User, project_id: int | None = None) -> dict:
    row = db.execute(
        _issues(
            select(
                func.count(Issue.id),
                func.sum(case((Issue.status.not_in(DONE_STATUSES), 1), else_=0)),
                func.sum(case((Issue.status.in_(DONE_STATUSES), 1), else_=0)),
                func.sum(
                    case(((Issue.priority == IssuePriority.CRITICAL) & Issue.status.not_in(DONE_STATUSES), 1), else_=0)
                ),
                func.sum(case(((Issue.due_date < date.today()) & Issue.status.not_in(DONE_STATUSES), 1), else_=0)),
                func.sum(case(((Issue.assignee_id == user.id) & Issue.status.not_in(DONE_STATUSES), 1), else_=0)),
            ),
            user,
            project_id,
        )
    ).one()
    projects_stmt = _scope(
        select(func.count(Project.id)).where(Project.status != ProjectStatus.ARCHIVED), user, Project.id
    )
    total, open_, resolved, critical, overdue, mine = (int(v or 0) for v in row)
    return {
        "total_projects": db.scalar(projects_stmt) or 0,
        "total_issues": total,
        "open_issues": open_,
        "resolved_issues": resolved,
        "critical_issues": critical,
        "overdue_issues": overdue,
        "my_assigned_issues": mine,
    }


def _grouped(db: Session, user: User, project_id: int | None, column, enum_cls) -> list[dict]:
    counts = dict(db.execute(_issues(select(column, func.count(Issue.id)).group_by(column), user, project_id)).all())
    return [{"key": m.value, "label": _label(m.value), "count": counts.get(m, 0)} for m in enum_cls]


def _date_key(value) -> date:
    if isinstance(value, date):
        return value
    return date.fromisoformat(str(value)[:10])


def issue_statistics(db: Session, user: User, project_id: int | None = None, days: int = 30) -> dict:
    by_assignee_rows = db.execute(
        _issues(
            select(User.id, User.full_name, func.count(Issue.id))
            .join(User, User.id == Issue.assignee_id)
            .where(Issue.status.not_in(DONE_STATUSES))
            .group_by(User.id, User.full_name)
            .order_by(func.count(Issue.id).desc()),
            user,
            project_id,
        ).limit(10)
    ).all()
    unassigned = (
        db.scalar(
            _issues(
                select(func.count(Issue.id)).where(Issue.assignee_id.is_(None), Issue.status.not_in(DONE_STATUSES)),
                user,
                project_id,
            )
        )
        or 0
    )
    by_assignee = [{"key": str(uid), "label": name, "count": c} for uid, name, c in by_assignee_rows]
    if unassigned:
        by_assignee.append({"key": "unassigned", "label": "Unassigned", "count": unassigned})

    start_day = date.today() - timedelta(days=days - 1)
    start_dt = datetime.combine(start_day, time.min, tzinfo=UTC)
    created_day = func.date(Issue.created_at)
    resolved_day = func.date(Issue.resolved_at)
    created = db.execute(
        _issues(
            select(created_day, func.count(Issue.id)).where(Issue.created_at >= start_dt).group_by(created_day),
            user,
            project_id,
        )
    ).all()
    resolved = db.execute(
        _issues(
            select(resolved_day, func.count(Issue.id))
            .where(Issue.resolved_at.is_not(None), Issue.resolved_at >= start_dt)
            .group_by(resolved_day),
            user,
            project_id,
        )
    ).all()
    created_map = {_date_key(d): c for d, c in created if d is not None}
    resolved_map = {_date_key(d): c for d, c in resolved if d is not None}
    series = []
    for offset in range(days):
        day = start_day + timedelta(days=offset)
        series.append({"date": day, "created": created_map.get(day, 0), "resolved": resolved_map.get(day, 0)})

    return {
        "by_status": _grouped(db, user, project_id, Issue.status, IssueStatus),
        "by_priority": _grouped(db, user, project_id, Issue.priority, IssuePriority),
        "by_type": _grouped(db, user, project_id, Issue.issue_type, IssueType),
        "by_assignee": by_assignee,
        "over_time": series,
        "days": days,
    }


def project_statistics(db: Session, user: User, limit: int = 12) -> dict:
    done = func.sum(case((Issue.status.in_(DONE_STATUSES), 1), else_=0))
    stmt = (
        select(Project.id, Project.name, Project.project_key, Project.status, func.count(Issue.id), done)
        .outerjoin(Issue, Issue.project_id == Project.id)
        .where(Project.status != ProjectStatus.ARCHIVED)
        .group_by(Project.id, Project.name, Project.project_key, Project.status)
        .order_by(func.count(Issue.id).desc(), Project.name)
        .limit(limit)
    )
    rows = db.execute(_scope(stmt, user, Project.id)).all()
    projects = []
    for pid, name, key, status, total, done_count in rows:
        done_count = int(done_count or 0)
        projects.append(
            {
                "id": pid,
                "name": name,
                "project_key": key,
                "status": status.value if hasattr(status, "value") else status,
                "total": total,
                "done": done_count,
                "open": total - done_count,
                "percent_complete": round(done_count * 100 / total, 1) if total else 0.0,
            }
        )
    return {"projects": projects}
