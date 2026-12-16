"""Append-only activity / audit logging."""

from datetime import date, datetime
from enum import Enum

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.permissions import accessible_project_ids
from app.models import ActivityLog, User


def _to_text(value) -> str | None:
    if value is None:
        return None
    if isinstance(value, Enum):
        return value.value
    if isinstance(value, (date, datetime)):
        return value.isoformat()
    return str(value)


def log(
    db: Session,
    actor: User | None,
    action: str,
    entity_type: str,
    entity_id: int,
    *,
    project_id: int | None = None,
    field: str | None = None,
    old_value=None,
    new_value=None,
    description: str | None = None,
) -> ActivityLog:
    entry = ActivityLog(
        actor_id=actor.id if actor else None,
        action=action,
        entity_type=entity_type,
        entity_id=entity_id,
        project_id=project_id,
        field=field,
        old_value=_to_text(old_value),
        new_value=_to_text(new_value),
        description=description,
    )
    db.add(entry)
    return entry


def for_entity(db: Session, entity_type: str, entity_id: int) -> list[ActivityLog]:
    return list(
        db.scalars(
            select(ActivityLog)
            .options(selectinload(ActivityLog.actor))
            .where(ActivityLog.entity_type == entity_type, ActivityLog.entity_id == entity_id)
            .order_by(ActivityLog.created_at.desc(), ActivityLog.id.desc())
        )
    )


def issue_history(db: Session, issue_id: int) -> list[ActivityLog]:
    """All events for an issue (comment events are logged against their issue)."""
    return for_entity(db, "issue", issue_id)


def recent(db: Session, user: User, limit: int = 20, project_id: int | None = None) -> list[ActivityLog]:
    stmt = select(ActivityLog).options(selectinload(ActivityLog.actor))
    visible = accessible_project_ids(user)
    if visible is not None:
        stmt = stmt.where(ActivityLog.project_id.in_(visible))
    if project_id is not None:
        stmt = stmt.where(ActivityLog.project_id == project_id)
    stmt = stmt.order_by(ActivityLog.created_at.desc(), ActivityLog.id.desc()).limit(limit)
    return list(db.scalars(stmt))


def by_actor(db: Session, viewer: User, actor_id: int, limit: int = 15) -> list[ActivityLog]:
    stmt = select(ActivityLog).options(selectinload(ActivityLog.actor)).where(ActivityLog.actor_id == actor_id)
    visible = accessible_project_ids(viewer)
    if visible is not None:
        stmt = stmt.where(ActivityLog.project_id.in_(visible))
    return list(db.scalars(stmt.order_by(ActivityLog.created_at.desc(), ActivityLog.id.desc()).limit(limit)))
