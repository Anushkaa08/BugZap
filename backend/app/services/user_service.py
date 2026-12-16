from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core.exceptions import ConflictError, NotFoundError, PermissionDeniedError, ValidationFailedError
from app.core.permissions import DONE_STATUSES, accessible_project_ids, is_admin
from app.core.security import hash_password
from app.models import Issue, Project, ProjectMember, RefreshToken, User, UserRole
from app.schemas.user import AdminUserUpdate, UserCreate, UserSettingsUpdate, UserUpdate
from app.services import activity_service


def get_user(db: Session, user_id: int) -> User:
    user = db.get(User, user_id)
    if user is None:
        raise NotFoundError("User not found.")
    return user


def _ensure_email_free(db: Session, email: str, exclude_id: int | None = None) -> None:
    stmt = select(User.id).where(User.email == email.lower())
    if exclude_id:
        stmt = stmt.where(User.id != exclude_id)
    if db.scalar(stmt) is not None:
        raise ConflictError("An account with this email already exists.", "email_taken")


def create_user(db: Session, data: UserCreate, *, role: UserRole | None = None, actor: User | None) -> User:
    _ensure_email_free(db, data.email)
    user = User(
        full_name=data.full_name,
        email=data.email.lower(),
        hashed_password=hash_password(data.password),
        role=role or data.role,
        job_title=data.job_title,
    )
    db.add(user)
    db.flush()
    activity_service.log(
        db,
        actor or user,
        "user_created",
        "user",
        user.id,
        new_value=user.role,
        description=f"Account created for {user.full_name}",
    )
    db.commit()
    db.refresh(user)
    return user


def list_users(
    db: Session,
    *,
    search: str | None = None,
    role: UserRole | None = None,
    is_active: bool | None = None,
    project_id: int | None = None,
    page: int = 1,
    page_size: int = 20,
) -> tuple[list[User], int]:
    stmt = select(User)
    if search:
        term = f"%{search.strip().lower()}%"
        stmt = stmt.where(or_(func.lower(User.full_name).like(term), func.lower(User.email).like(term)))
    if role:
        stmt = stmt.where(User.role == role)
    if is_active is not None:
        stmt = stmt.where(User.is_active.is_(is_active))
    if project_id is not None:
        members = select(ProjectMember.user_id).where(ProjectMember.project_id == project_id)
        owner = select(Project.owner_id).where(Project.id == project_id)
        stmt = stmt.where(or_(User.id.in_(members), User.id.in_(owner)))
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    users = db.scalars(stmt.order_by(User.full_name).offset((page - 1) * page_size).limit(page_size)).all()
    return list(users), total


def update_user(db: Session, actor: User, user_id: int, data: UserUpdate | AdminUserUpdate) -> User:
    user = get_user(db, user_id)
    if actor.id != user.id and not is_admin(actor):
        raise PermissionDeniedError("You can only edit your own profile.")
    changes = data.model_dump(exclude_unset=True)
    if not is_admin(actor):
        changes.pop("role", None)
        changes.pop("is_active", None)
    if "email" in changes and changes["email"]:
        _ensure_email_free(db, changes["email"], exclude_id=user.id)
    new_role = changes.get("role") or user.role
    new_active = changes.get("is_active", user.is_active)
    if user.role == UserRole.ADMIN and user.is_active and (new_role != UserRole.ADMIN or new_active is False):
        _ensure_not_last_admin(db, user)
    for field, value in changes.items():
        if field in {"full_name", "email", "role", "is_active"} and value is None:
            continue
        old = getattr(user, field)
        if old != value:
            setattr(user, field, value)
            if field in {"role", "is_active"}:
                activity_service.log(
                    db, actor, f"user_{field}_changed", "user", user.id, field=field, old_value=old, new_value=value
                )
    db.commit()
    db.refresh(user)
    return user


def _ensure_not_last_admin(db: Session, user: User) -> None:
    if user.role != UserRole.ADMIN:
        return
    admins = db.scalar(select(func.count(User.id)).where(User.role == UserRole.ADMIN, User.is_active.is_(True)))
    if (admins or 0) <= 1:
        raise ValidationFailedError("The last active administrator cannot be demoted or deactivated.")


def deactivate_user(db: Session, actor: User, user_id: int) -> User:
    """Soft delete. Users own projects/issues/history, so rows are kept for audit integrity."""
    user = get_user(db, user_id)
    if user.id == actor.id:
        raise ValidationFailedError("You cannot deactivate your own account.")
    _ensure_not_last_admin(db, user)
    if user.is_active:
        user.is_active = False
        activity_service.log(
            db, actor, "user_deactivated", "user", user.id, field="is_active", old_value=True, new_value=False
        )
        db.query(RefreshToken).filter(RefreshToken.user_id == user.id).update({"revoked": True})
    db.commit()
    db.refresh(user)
    return user


def update_settings(db: Session, user: User, data: UserSettingsUpdate) -> User:
    for field, value in data.model_dump(exclude_unset=True).items():
        if value is not None:
            setattr(user, field, value)
    db.commit()
    db.refresh(user)
    return user


def user_stats(db: Session, viewer: User, user: User) -> dict:
    visible = accessible_project_ids(viewer)

    def scoped(stmt):
        return stmt.where(Issue.project_id.in_(visible)) if visible is not None else stmt

    count = lambda stmt: db.scalar(scoped(stmt)) or 0  # noqa: E731
    member_projects = select(ProjectMember.project_id).where(ProjectMember.user_id == user.id)
    projects = db.scalar(
        select(func.count(Project.id)).where(or_(Project.owner_id == user.id, Project.id.in_(member_projects)))
    )
    return {
        "assigned_open": count(
            select(func.count(Issue.id)).where(Issue.assignee_id == user.id, Issue.status.not_in(DONE_STATUSES))
        ),
        "reported": count(select(func.count(Issue.id)).where(Issue.reporter_id == user.id)),
        "resolved": count(
            select(func.count(Issue.id)).where(Issue.assignee_id == user.id, Issue.status.in_(DONE_STATUSES))
        ),
        "projects": projects or 0,
    }
