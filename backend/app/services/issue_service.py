from datetime import UTC, date, datetime, time

from sqlalchemy import case, func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.core.exceptions import NotFoundError, PermissionDeniedError, ValidationFailedError
from app.core.permissions import (
    DONE_STATUSES,
    TRANSITIONS,
    accessible_project_ids,
    allowed_transitions,
    can_delete_issue,
    can_edit_issue,
    can_view_project,
    is_project_participant,
)
from app.models import (
    Comment,
    Issue,
    IssuePriority,
    IssueSeverity,
    IssueStatus,
    IssueType,
    NotificationType,
    Project,
    ProjectStatus,
    User,
)
from app.schemas.issue import IssueCreate, IssueUpdate
from app.services import activity_service, notification_service
from app.services.project_service import get_visible_project

PRIORITY_RANK = case(
    {
        IssuePriority.CRITICAL.value: 0,
        IssuePriority.HIGH.value: 1,
        IssuePriority.MEDIUM.value: 2,
        IssuePriority.LOW.value: 3,
    },
    value=Issue.priority,
)
SEVERITY_RANK = case(
    {
        IssueSeverity.BLOCKER.value: 0,
        IssueSeverity.MAJOR.value: 1,
        IssueSeverity.MINOR.value: 2,
        IssueSeverity.TRIVIAL.value: 3,
    },
    value=Issue.severity,
)
SORTABLE = {
    "created_at": Issue.created_at,
    "updated_at": Issue.updated_at,
    "due_date": Issue.due_date,
    "title": Issue.title,
    "status": Issue.status,
    "priority": PRIORITY_RANK,
    "severity": SEVERITY_RANK,
    "key": Issue.id,
}
TRACKED_FIELDS = (
    "title",
    "description",
    "issue_type",
    "priority",
    "severity",
    "environment",
    "steps_to_reproduce",
    "expected_result",
    "actual_result",
    "due_date",
)
LABELS = {s: s.value.replace("_", " ").title() for s in IssueStatus}


def _load_options():
    return (
        selectinload(Issue.project),
        selectinload(Issue.reporter),
        selectinload(Issue.assignee),
    )


def get_issue(db: Session, issue_id: int) -> Issue:
    issue = db.scalar(
        select(Issue)
        .options(*_load_options(), selectinload(Issue.attachments))
        .where(Issue.id == issue_id)
        .execution_options(populate_existing=True)
    )
    if issue is None:
        raise NotFoundError("Issue not found.")
    return issue


def get_visible_issue(db: Session, user: User, issue_id: int) -> Issue:
    issue = get_issue(db, issue_id)
    if not can_view_project(db, user, issue.project):
        raise NotFoundError("Issue not found.")
    return issue


def _ensure_editable(db: Session, user: User, issue: Issue) -> None:
    if not can_edit_issue(db, user, issue):
        raise PermissionDeniedError("You do not have permission to modify this issue.")
    if issue.project.status == ProjectStatus.ARCHIVED:
        raise ValidationFailedError("Issues in archived projects are read-only.")


def _validate_assignee(db: Session, project: Project, assignee_id: int | None) -> User | None:
    if assignee_id is None:
        return None
    assignee = db.get(User, assignee_id)
    if assignee is None or not assignee.is_active:
        raise ValidationFailedError("Assignee does not exist or is inactive.")
    if not is_project_participant(db, project, assignee.id):
        raise ValidationFailedError("Assignee must be a member of the project.")
    return assignee


def _is_overdue(issue: Issue) -> bool:
    return bool(issue.due_date and issue.due_date < date.today() and issue.status not in DONE_STATUSES)


def _comment_counts(db: Session, ids: list[int]) -> dict[int, int]:
    if not ids:
        return {}
    return dict(
        db.execute(
            select(Comment.issue_id, func.count(Comment.id)).where(Comment.issue_id.in_(ids)).group_by(Comment.issue_id)
        ).all()
    )


def serialize(db: Session, issues: list[Issue]) -> list[dict]:
    counts = _comment_counts(db, [i.id for i in issues])
    out = []
    for issue in issues:
        data = {c.key: getattr(issue, c.key) for c in Issue.__table__.columns}
        data.update(
            project=issue.project,
            reporter=issue.reporter,
            assignee=issue.assignee,
            comment_count=counts.get(issue.id, 0),
            is_overdue=_is_overdue(issue),
        )
        out.append(data)
    return out


def serialize_detail(db: Session, user: User, issue: Issue) -> dict:
    data = serialize(db, [issue])[0]
    data["attachments"] = sorted(issue.attachments, key=lambda a: a.created_at, reverse=True)
    editable = issue.project.status != ProjectStatus.ARCHIVED
    data["allowed_transitions"] = allowed_transitions(db, user, issue) if editable else []
    data["can_edit"] = editable and can_edit_issue(db, user, issue)
    data["can_delete"] = can_delete_issue(db, user, issue)
    return data


# ---------------------------------------------------------------- search
def search_issues(
    db: Session,
    user: User,
    *,
    q: str | None = None,
    project_id: int | None = None,
    status: list[IssueStatus] | None = None,
    priority: list[IssuePriority] | None = None,
    severity: list[IssueSeverity] | None = None,
    issue_type: list[IssueType] | None = None,
    assignee_id: int | None = None,
    unassigned: bool = False,
    reporter_id: int | None = None,
    created_from: date | None = None,
    created_to: date | None = None,
    overdue: bool = False,
    sort_by: str = "created_at",
    sort_order: str = "desc",
    page: int = 1,
    page_size: int = 20,
) -> tuple[list[dict], int]:
    stmt = select(Issue)
    visible = accessible_project_ids(user)
    if visible is not None:
        stmt = stmt.where(Issue.project_id.in_(visible))
    if q:
        term = f"%{q.strip().lower()}%"
        stmt = stmt.where(
            or_(
                func.lower(Issue.title).like(term),
                func.lower(Issue.description).like(term),
                func.lower(Issue.issue_key).like(term),
            )
        )
    if project_id is not None:
        stmt = stmt.where(Issue.project_id == project_id)
    if status:
        stmt = stmt.where(Issue.status.in_(status))
    if priority:
        stmt = stmt.where(Issue.priority.in_(priority))
    if severity:
        stmt = stmt.where(Issue.severity.in_(severity))
    if issue_type:
        stmt = stmt.where(Issue.issue_type.in_(issue_type))
    if unassigned:
        stmt = stmt.where(Issue.assignee_id.is_(None))
    elif assignee_id is not None:
        stmt = stmt.where(Issue.assignee_id == assignee_id)
    if reporter_id is not None:
        stmt = stmt.where(Issue.reporter_id == reporter_id)
    if created_from:
        stmt = stmt.where(Issue.created_at >= datetime.combine(created_from, time.min, tzinfo=UTC))
    if created_to:
        stmt = stmt.where(Issue.created_at <= datetime.combine(created_to, time.max, tzinfo=UTC))
    if overdue:
        stmt = stmt.where(Issue.due_date < date.today(), Issue.status.not_in(DONE_STATUSES))

    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    column = SORTABLE.get(sort_by, Issue.created_at)
    order = column.asc() if sort_order == "asc" else column.desc()
    if sort_by == "due_date":  # issues without a due date go last either way
        order = (Issue.due_date.is_(None), order)
    else:
        order = (order,)
    issues = db.scalars(
        stmt.options(*_load_options()).order_by(*order, Issue.id.desc()).offset((page - 1) * page_size).limit(page_size)
    ).all()
    return serialize(db, list(issues)), total


# ---------------------------------------------------------------- commands
def create_issue(db: Session, user: User, data: IssueCreate) -> Issue:
    project = get_visible_project(db, user, data.project_id)
    if project.status == ProjectStatus.ARCHIVED:
        raise ValidationFailedError("Cannot create issues in an archived project.")
    assignee = _validate_assignee(db, project, data.assignee_id)

    # Allocate the next per-project number. FOR UPDATE serialises concurrent
    # creators on PostgreSQL; SQLite serialises writes anyway.
    locked = db.scalar(select(Project).where(Project.id == project.id).with_for_update())
    locked.issue_counter += 1
    number = locked.issue_counter

    issue = Issue(
        **data.model_dump(exclude={"project_id", "assignee_id"}),
        project_id=project.id,
        number=number,
        issue_key=f"{project.project_key}-{number}",
        reporter_id=user.id,
        assignee_id=assignee.id if assignee else None,
        status=IssueStatus.OPEN,
    )
    db.add(issue)
    db.flush()
    activity_service.log(
        db,
        user,
        "issue_created",
        "issue",
        issue.id,
        project_id=project.id,
        new_value=issue.title,
        description=f"Created {issue.issue_key}",
    )
    if assignee:
        activity_service.log(
            db,
            user,
            "assignee_changed",
            "issue",
            issue.id,
            project_id=project.id,
            field="assignee",
            new_value=assignee.full_name,
        )
        _notify_assigned(db, user, issue, assignee)
    db.commit()
    return get_issue(db, issue.id)


def _notify_assigned(db: Session, actor: User, issue: Issue, assignee: User) -> None:
    notification_service.notify(
        db,
        assignee,
        NotificationType.ISSUE_ASSIGNED,
        f"{issue.issue_key} assigned to you",
        f'{actor.full_name} assigned you "{issue.title}".',
        actor=actor,
        link=f"/issues/{issue.id}",
        entity_type="issue",
        entity_id=issue.id,
    )


def update_issue(db: Session, user: User, issue_id: int, data: IssueUpdate) -> Issue:
    issue = get_visible_issue(db, user, issue_id)
    _ensure_editable(db, user, issue)
    changes = data.model_dump(exclude_unset=True)
    for field in TRACKED_FIELDS:
        if field not in changes:
            continue
        value = changes[field]
        if field in {"title", "issue_type", "priority", "severity"} and value is None:
            continue
        old = getattr(issue, field)
        if old == value:
            continue
        setattr(issue, field, value)
        action = "priority_changed" if field == "priority" else "issue_updated"
        long_text = field in {"description", "steps_to_reproduce", "expected_result", "actual_result"}
        activity_service.log(
            db,
            user,
            action,
            "issue",
            issue.id,
            project_id=issue.project_id,
            field=field,
            old_value=None if long_text else old,
            new_value=None if long_text else value,
        )
    if "assignee_id" in changes:
        _apply_assignee(db, user, issue, changes["assignee_id"])
    db.commit()
    return get_issue(db, issue.id)


def _apply_assignee(db: Session, user: User, issue: Issue, assignee_id: int | None) -> None:
    if assignee_id == issue.assignee_id:
        return
    new = _validate_assignee(db, issue.project, assignee_id)
    old_name = issue.assignee.full_name if issue.assignee else None
    issue.assignee_id = new.id if new else None
    issue.assignee = new
    activity_service.log(
        db,
        user,
        "assignee_changed",
        "issue",
        issue.id,
        project_id=issue.project_id,
        field="assignee",
        old_value=old_name,
        new_value=new.full_name if new else None,
    )
    if new:
        _notify_assigned(db, user, issue, new)


def change_assignee(db: Session, user: User, issue_id: int, assignee_id: int | None) -> Issue:
    issue = get_visible_issue(db, user, issue_id)
    _ensure_editable(db, user, issue)
    _apply_assignee(db, user, issue, assignee_id)
    db.commit()
    return get_issue(db, issue.id)


def change_status(
    db: Session, user: User, issue_id: int, new_status: IssueStatus, resolution: str | None = None
) -> Issue:
    issue = get_visible_issue(db, user, issue_id)
    _ensure_editable(db, user, issue)
    old_status = issue.status
    if new_status == old_status:
        return issue
    if new_status not in TRANSITIONS.get(old_status, set()):
        raise ValidationFailedError(
            f"Cannot move an issue from {LABELS[old_status]} to {LABELS[new_status]}.", "invalid_transition"
        )
    if new_status not in allowed_transitions(db, user, issue):
        raise PermissionDeniedError(
            f"Only QA testers, project managers or admins can mark issues as {LABELS[new_status]}."
        )
    issue.status = new_status
    if new_status == IssueStatus.RESOLVED:
        issue.resolved_at = datetime.now(UTC)
        if resolution:
            issue.resolution = resolution
    elif new_status == IssueStatus.CLOSED:
        issue.resolved_at = issue.resolved_at or datetime.now(UTC)
        if resolution:
            issue.resolution = resolution
    elif new_status == IssueStatus.REOPENED:
        issue.resolved_at = None
    activity_service.log(
        db,
        user,
        "status_changed",
        "issue",
        issue.id,
        project_id=issue.project_id,
        field="status",
        old_value=old_status,
        new_value=new_status,
        description=resolution,
    )
    message = f'{user.full_name} moved "{issue.title}" from {LABELS[old_status]} to {LABELS[new_status]}.'
    recipients = {u.id: u for u in (issue.reporter, issue.assignee) if u is not None}
    for recipient in recipients.values():
        notification_service.notify(
            db,
            recipient,
            NotificationType.STATUS_CHANGED,
            f"{issue.issue_key} is now {LABELS[new_status]}",
            message,
            actor=user,
            link=f"/issues/{issue.id}",
            entity_type="issue",
            entity_id=issue.id,
        )
    db.commit()
    return get_issue(db, issue.id)


def delete_issue(db: Session, user: User, issue_id: int) -> None:
    issue = get_visible_issue(db, user, issue_id)
    if not can_delete_issue(db, user, issue):
        raise PermissionDeniedError("Only project managers or admins can delete issues.")
    activity_service.log(
        db,
        user,
        "issue_deleted",
        "issue",
        issue.id,
        project_id=issue.project_id,
        old_value=issue.title,
        description=f"Deleted {issue.issue_key}",
    )
    attachment_files = [a.stored_filename for a in issue.attachments]
    db.delete(issue)
    db.commit()
    from app.services.attachment_service import remove_files

    remove_files(attachment_files)
