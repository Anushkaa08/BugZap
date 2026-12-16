from datetime import UTC, datetime

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.exceptions import NotFoundError, PermissionDeniedError, ValidationFailedError
from app.core.permissions import can_manage_project, can_view_project, is_admin
from app.models import Comment, NotificationType, ProjectStatus, User
from app.services import activity_service, notification_service
from app.services.issue_service import get_visible_issue


def list_comments(db: Session, user: User, issue_id: int) -> list[Comment]:
    issue = get_visible_issue(db, user, issue_id)
    return list(
        db.scalars(
            select(Comment)
            .options(selectinload(Comment.author))
            .where(Comment.issue_id == issue.id)
            .order_by(Comment.created_at.asc(), Comment.id.asc())
        )
    )


def add_comment(db: Session, user: User, issue_id: int, body: str) -> Comment:
    issue = get_visible_issue(db, user, issue_id)
    if issue.project.status == ProjectStatus.ARCHIVED:
        raise ValidationFailedError("Archived projects are read-only.")
    comment = Comment(issue_id=issue.id, author_id=user.id, body=body)
    db.add(comment)
    db.flush()
    activity_service.log(
        db,
        user,
        "comment_added",
        "issue",
        issue.id,
        project_id=issue.project_id,
        field="comment",
        new_value=body[:200],
        description=f"Comment #{comment.id}",
    )
    preview = body if len(body) <= 120 else body[:117] + "..."
    recipients = {u.id: u for u in (issue.reporter, issue.assignee) if u is not None}
    for recipient in recipients.values():
        notification_service.notify(
            db,
            recipient,
            NotificationType.ISSUE_COMMENTED,
            f"New comment on {issue.issue_key}",
            f"{user.full_name}: {preview}",
            actor=user,
            link=f"/issues/{issue.id}#comment-{comment.id}",
            entity_type="issue",
            entity_id=issue.id,
        )
    db.commit()
    db.refresh(comment, attribute_names=["author"])
    return comment


def _get_comment(db: Session, user: User, comment_id: int) -> Comment:
    comment = db.scalar(
        select(Comment)
        .options(selectinload(Comment.author), selectinload(Comment.issue))
        .where(Comment.id == comment_id)
    )
    if comment is None or not can_view_project(db, user, comment.issue.project):
        raise NotFoundError("Comment not found.")
    return comment


def update_comment(db: Session, user: User, comment_id: int, body: str) -> Comment:
    comment = _get_comment(db, user, comment_id)
    if comment.author_id != user.id:
        raise PermissionDeniedError("You can only edit your own comments.")
    if comment.body != body:
        activity_service.log(
            db,
            user,
            "comment_edited",
            "issue",
            comment.issue_id,
            project_id=comment.issue.project_id,
            field="comment",
            old_value=comment.body[:500],
            new_value=body[:500],
            description=f"Comment #{comment.id}",
        )
        comment.body = body
        comment.is_edited = True
        comment.edited_at = datetime.now(UTC)
    db.commit()
    db.refresh(comment, attribute_names=["author"])
    return comment


def delete_comment(db: Session, user: User, comment_id: int) -> None:
    comment = _get_comment(db, user, comment_id)
    if comment.author_id != user.id and not (is_admin(user) or can_manage_project(db, user, comment.issue.project)):
        raise PermissionDeniedError("You can only delete your own comments.")
    activity_service.log(
        db,
        user,
        "comment_deleted",
        "issue",
        comment.issue_id,
        project_id=comment.issue.project_id,
        field="comment",
        old_value=comment.body[:500],
        description=f"Comment #{comment.id}",
    )
    db.delete(comment)
    db.commit()
