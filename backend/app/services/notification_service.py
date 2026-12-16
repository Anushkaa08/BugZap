"""Database-backed in-app notifications."""

from datetime import date, timedelta

from sqlalchemy import func, select, update
from sqlalchemy.orm import Session, selectinload

from app.core.config import settings
from app.core.exceptions import NotFoundError
from app.core.permissions import DONE_STATUSES
from app.models import Issue, Notification, NotificationType, User
from app.services.realtime import queue_push

PREFERENCE_FOR_TYPE = {
    NotificationType.ISSUE_ASSIGNED: "notify_assignments",
    NotificationType.ISSUE_COMMENTED: "notify_comments",
    NotificationType.STATUS_CHANGED: "notify_status_changes",
    NotificationType.DUE_SOON: "notify_due_dates",
    NotificationType.PROJECT_ASSIGNED: "notify_projects",
}


def notify(
    db: Session,
    recipient: User | None,
    ntype: NotificationType,
    title: str,
    message: str,
    *,
    actor: User | None = None,
    link: str | None = None,
    entity_type: str | None = None,
    entity_id: int | None = None,
) -> Notification | None:
    """Create a notification unless the recipient is the actor, inactive, or opted out."""
    if recipient is None or not recipient.is_active:
        return None
    if actor is not None and recipient.id == actor.id:
        return None
    pref = PREFERENCE_FOR_TYPE.get(ntype)
    if pref and not getattr(recipient, pref, True):
        return None
    notification = Notification(
        user_id=recipient.id,
        actor_id=actor.id if actor else None,
        type=ntype,
        title=title[:200],
        message=message[:500],
        link=link,
        entity_type=entity_type,
        entity_id=entity_id,
    )
    db.add(notification)
    queue_push(db, recipient.id)
    return notification


def generate_due_soon(db: Session, user: User) -> int:
    """Create one reminder per open issue assigned to the user that is due within
    DUE_SOON_DAYS (or overdue). Idempotent: never creates duplicates."""
    if not user.notify_due_dates:
        return 0
    horizon = date.today() + timedelta(days=settings.DUE_SOON_DAYS)
    already = select(Notification.entity_id).where(
        Notification.user_id == user.id,
        Notification.type == NotificationType.DUE_SOON,
        Notification.entity_type == "issue",
    )
    issues = db.scalars(
        select(Issue).where(
            Issue.assignee_id == user.id,
            Issue.due_date.is_not(None),
            Issue.due_date <= horizon,
            Issue.status.not_in(DONE_STATUSES),
            Issue.id.not_in(already),
        )
    ).all()
    for issue in issues:
        overdue = issue.due_date < date.today()
        db.add(
            Notification(
                user_id=user.id,
                type=NotificationType.DUE_SOON,
                title=f"{issue.issue_key} is {'overdue' if overdue else 'due soon'}",
                message=f'"{issue.title}" {"was" if overdue else "is"} due on {issue.due_date.isoformat()}.',
                link=f"/issues/{issue.id}",
                entity_type="issue",
                entity_id=issue.id,
            )
        )
    if issues:
        db.commit()
    return len(issues)


def list_for_user(
    db: Session, user: User, *, unread_only: bool = False, page: int = 1, page_size: int = 20
) -> tuple[list[Notification], int]:
    generate_due_soon(db, user)
    base = select(Notification).where(Notification.user_id == user.id)
    if unread_only:
        base = base.where(Notification.is_read.is_(False))
    total = db.scalar(select(func.count()).select_from(base.subquery())) or 0
    items = db.scalars(
        base.options(selectinload(Notification.actor))
        .order_by(Notification.created_at.desc(), Notification.id.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    ).all()
    return list(items), total


def unread_count(db: Session, user: User) -> int:
    generate_due_soon(db, user)
    return (
        db.scalar(
            select(func.count(Notification.id)).where(Notification.user_id == user.id, Notification.is_read.is_(False))
        )
        or 0
    )


def mark_read(db: Session, user: User, notification_id: int) -> Notification:
    notification = db.get(Notification, notification_id)
    # Same 404 for "missing" and "someone else's" so ids cannot be probed.
    if notification is None or notification.user_id != user.id:
        raise NotFoundError("Notification not found.")
    notification.is_read = True
    db.commit()
    db.refresh(notification, attribute_names=["actor"])
    return notification


def mark_all_read(db: Session, user: User) -> int:
    result = db.execute(
        update(Notification)
        .where(Notification.user_id == user.id, Notification.is_read.is_(False))
        .values(is_read=True)
    )
    db.commit()
    return result.rowcount or 0
