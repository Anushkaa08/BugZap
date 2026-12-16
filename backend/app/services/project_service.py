import re

from sqlalchemy import case, func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.core.exceptions import ConflictError, NotFoundError, PermissionDeniedError, ValidationFailedError
from app.core.permissions import (
    DONE_STATUSES,
    accessible_project_ids,
    can_create_project,
    can_manage_project,
    can_view_project,
    is_project_participant,
    project_role,
)
from app.models import (
    Issue,
    NotificationType,
    Project,
    ProjectMember,
    ProjectMemberRole,
    ProjectStatus,
    User,
)
from app.schemas.project import MemberAdd, ProjectCreate, ProjectUpdate
from app.services import activity_service, notification_service

SORTABLE = {
    "name": Project.name,
    "created_at": Project.created_at,
    "due_date": Project.due_date,
    "status": Project.status,
}


# ---------------------------------------------------------------- key generation
def generate_key(db: Session, name: str) -> str:
    words = re.findall(r"[A-Za-z0-9]+", name.upper())
    if not words:
        base = "PRJ"
    elif len(words) == 1:
        base = words[0][:4]
    else:
        base = "".join(w[0] for w in words)[:6]
    if not base[0].isalpha():
        base = "P" + base
    base = (base + "X")[: max(2, len(base))] if len(base) < 2 else base
    key, n = base, 1
    while db.scalar(select(Project.id).where(Project.project_key == key)) is not None:
        n += 1
        key = f"{base[:8]}{n}"
    return key


# ---------------------------------------------------------------- queries
def get_project(db: Session, project_id: int) -> Project:
    project = db.scalar(
        select(Project)
        .options(selectinload(Project.owner), selectinload(Project.members).selectinload(ProjectMember.user))
        .where(Project.id == project_id)
        .execution_options(populate_existing=True)
    )
    if project is None:
        raise NotFoundError("Project not found.")
    return project


def get_visible_project(db: Session, user: User, project_id: int) -> Project:
    project = get_project(db, project_id)
    if not can_view_project(db, user, project):
        # 404 rather than 403 so private project ids are not disclosed.
        raise NotFoundError("Project not found.")
    return project


def get_managed_project(db: Session, user: User, project_id: int) -> Project:
    project = get_visible_project(db, user, project_id)
    if not can_manage_project(db, user, project):
        raise PermissionDeniedError("Only the project owner, project managers or admins can do this.")
    return project


def progress_for(db: Session, project_ids: list[int]) -> dict[int, dict]:
    if not project_ids:
        return {}
    rows = db.execute(
        select(
            Issue.project_id,
            func.count(Issue.id),
            func.sum(case((Issue.status.in_(DONE_STATUSES), 1), else_=0)),
        )
        .where(Issue.project_id.in_(project_ids))
        .group_by(Issue.project_id)
    ).all()
    result = {}
    for pid, total, done in rows:
        done = int(done or 0)
        result[pid] = {
            "total_issues": total,
            "done_issues": done,
            "open_issues": total - done,
            "percent_complete": round(done * 100 / total, 1) if total else 0.0,
        }
    return result


def member_counts(db: Session, project_ids: list[int]) -> dict[int, int]:
    if not project_ids:
        return {}
    rows = db.execute(
        select(ProjectMember.project_id, func.count(ProjectMember.id))
        .where(ProjectMember.project_id.in_(project_ids))
        .group_by(ProjectMember.project_id)
    ).all()
    return dict(rows)


def serialize(db: Session, user: User, projects: list[Project]) -> list[dict]:
    ids = [p.id for p in projects]
    progress = progress_for(db, ids)
    counts = member_counts(db, ids)
    out = []
    for p in projects:
        data = {
            c: getattr(p, c)
            for c in (
                "id",
                "name",
                "project_key",
                "description",
                "owner_id",
                "owner",
                "status",
                "priority",
                "start_date",
                "due_date",
                "created_at",
                "updated_at",
            )
        }
        data["member_count"] = counts.get(p.id, 0)
        data["progress"] = progress.get(p.id, {})
        data["my_role"] = project_role(db, user, p)
        out.append(data)
    return out


def serialize_detail(db: Session, user: User, project: Project) -> dict:
    data = serialize(db, user, [project])[0]
    data["members"] = sorted(
        project.members, key=lambda m: (m.member_role != ProjectMemberRole.MANAGER, m.user.full_name)
    )
    data["can_manage"] = can_manage_project(db, user, project)
    return data


def list_projects(
    db: Session,
    user: User,
    *,
    search: str | None = None,
    status: ProjectStatus | None = None,
    include_archived: bool = False,
    sort_by: str = "created_at",
    sort_order: str = "desc",
    page: int = 1,
    page_size: int = 20,
) -> tuple[list[dict], int]:
    stmt = select(Project).options(selectinload(Project.owner))
    visible = accessible_project_ids(user)
    if visible is not None:
        stmt = stmt.where(Project.id.in_(visible))
    if search:
        term = f"%{search.strip().lower()}%"
        stmt = stmt.where(
            or_(
                func.lower(Project.name).like(term),
                func.lower(Project.project_key).like(term),
                func.lower(Project.description).like(term),
            )
        )
    if status:
        stmt = stmt.where(Project.status == status)
    elif not include_archived:
        stmt = stmt.where(Project.status != ProjectStatus.ARCHIVED)
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    column = SORTABLE.get(sort_by, Project.created_at)
    order = column.asc() if sort_order == "asc" else column.desc()
    projects = db.scalars(stmt.order_by(order, Project.id.desc()).offset((page - 1) * page_size).limit(page_size)).all()
    return serialize(db, user, list(projects)), total


# ---------------------------------------------------------------- commands
def _get_active_user(db: Session, user_id: int) -> User:
    member = db.get(User, user_id)
    if member is None or not member.is_active:
        raise ValidationFailedError(f"User {user_id} does not exist or is inactive.")
    return member


def create_project(db: Session, user: User, data: ProjectCreate) -> Project:
    if not can_create_project(user):
        raise PermissionDeniedError("Only admins and project managers can create projects.")
    if data.project_key:
        if db.scalar(select(Project.id).where(Project.project_key == data.project_key)) is not None:
            raise ConflictError(f"Project key '{data.project_key}' is already in use.", "key_taken")
        key = data.project_key
    else:
        key = generate_key(db, data.name)
    project = Project(
        name=data.name.strip(),
        project_key=key,
        description=data.description,
        owner_id=user.id,
        status=data.status,
        priority=data.priority,
        start_date=data.start_date,
        due_date=data.due_date,
    )
    db.add(project)
    db.flush()
    db.add(ProjectMember(project_id=project.id, user_id=user.id, member_role=ProjectMemberRole.MANAGER))
    activity_service.log(
        db,
        user,
        "project_created",
        "project",
        project.id,
        project_id=project.id,
        new_value=project.name,
        description=f"Created project {project.name} ({key})",
    )
    for member_id in dict.fromkeys(data.member_ids):
        if member_id != user.id:
            _add_member(db, user, project, _get_active_user(db, member_id), ProjectMemberRole.MEMBER)
    db.commit()
    return get_project(db, project.id)


def update_project(db: Session, user: User, project_id: int, data: ProjectUpdate) -> Project:
    project = get_managed_project(db, user, project_id)
    changes = data.model_dump(exclude_unset=True)
    start = changes.get("start_date", project.start_date)
    due = changes.get("due_date", project.due_date)
    if start and due and due < start:
        raise ValidationFailedError("Due date cannot be before the start date.")
    if "owner_id" in changes:
        new_owner_id = changes["owner_id"]
        if new_owner_id is None:
            changes.pop("owner_id")
        elif new_owner_id != project.owner_id:
            if project_role(db, user, project) not in {"admin", "owner"}:
                raise PermissionDeniedError("Only the owner or an admin can transfer ownership.")
            new_owner = _get_active_user(db, new_owner_id)
            if not is_project_participant(db, project, new_owner.id):
                _add_member(db, user, project, new_owner, ProjectMemberRole.MANAGER)
    for field, value in changes.items():
        if field in {"name", "status", "priority"} and value is None:
            continue
        old = getattr(project, field)
        if old != value:
            setattr(project, field, value)
            action = "project_archived" if field == "status" and value == ProjectStatus.ARCHIVED else "project_updated"
            activity_service.log(
                db,
                user,
                action,
                "project",
                project.id,
                project_id=project.id,
                field=field,
                old_value=old,
                new_value=value,
            )
    db.commit()
    return get_project(db, project.id)


def archive_project(db: Session, user: User, project_id: int, archived: bool = True) -> Project:
    status = ProjectStatus.ARCHIVED if archived else ProjectStatus.ACTIVE
    return update_project(db, user, project_id, ProjectUpdate(status=status))


def delete_project(db: Session, user: User, project_id: int, confirm_key: str | None) -> None:
    project = get_visible_project(db, user, project_id)
    if project_role(db, user, project) not in {"admin", "owner"}:
        raise PermissionDeniedError("Only the project owner or an admin can delete a project.")
    # Safeguards: must be archived first, and the caller must echo the project key.
    if project.status != ProjectStatus.ARCHIVED:
        raise ConflictError("Archive the project before deleting it.", "not_archived")
    if (confirm_key or "").upper() != project.project_key:
        raise ValidationFailedError("Type the project key to confirm deletion.", "confirmation_required")
    activity_service.log(
        db,
        user,
        "project_deleted",
        "project",
        project.id,
        old_value=project.name,
        description=f"Deleted project {project.name} ({project.project_key})",
    )
    db.delete(project)
    db.commit()


def _add_member(db: Session, actor: User, project: Project, member: User, role: ProjectMemberRole) -> ProjectMember:
    record = ProjectMember(project_id=project.id, user_id=member.id, member_role=role)
    db.add(record)
    db.flush()
    activity_service.log(
        db,
        actor,
        "member_added",
        "project",
        project.id,
        project_id=project.id,
        field="member",
        new_value=member.full_name,
        description=f"Added {member.full_name} as {role.value}",
    )
    notification_service.notify(
        db,
        member,
        NotificationType.PROJECT_ASSIGNED,
        f"Added to {project.name}",
        f"{actor.full_name} added you to project {project.name} ({project.project_key}) as {role.value}.",
        actor=actor,
        link=f"/projects/{project.id}",
        entity_type="project",
        entity_id=project.id,
    )
    return record


def add_member(db: Session, actor: User, project_id: int, data: MemberAdd) -> ProjectMember:
    project = get_managed_project(db, actor, project_id)
    if project.status == ProjectStatus.ARCHIVED:
        raise ValidationFailedError("Archived projects cannot be modified.")
    member = _get_active_user(db, data.user_id)
    existing = db.scalar(
        select(ProjectMember).where(ProjectMember.project_id == project.id, ProjectMember.user_id == member.id)
    )
    if existing is not None:
        raise ConflictError(f"{member.full_name} is already a member of this project.", "already_member")
    record = _add_member(db, actor, project, member, data.member_role)
    db.commit()
    db.refresh(record)
    return record


def update_member(db: Session, actor: User, project_id: int, user_id: int, role: ProjectMemberRole) -> ProjectMember:
    project = get_managed_project(db, actor, project_id)
    record = db.scalar(
        select(ProjectMember).where(ProjectMember.project_id == project.id, ProjectMember.user_id == user_id)
    )
    if record is None:
        raise NotFoundError("Member not found.")
    if user_id == project.owner_id and role != ProjectMemberRole.MANAGER:
        raise ValidationFailedError("The project owner is always a manager.")
    if record.member_role != role:
        activity_service.log(
            db,
            actor,
            "member_role_changed",
            "project",
            project.id,
            project_id=project.id,
            field="member_role",
            old_value=record.member_role,
            new_value=role,
            description=f"Changed {record.user.full_name}'s role to {role.value}",
        )
        record.member_role = role
    db.commit()
    db.refresh(record)
    return record


def remove_member(db: Session, actor: User, project_id: int, user_id: int) -> None:
    project = get_managed_project(db, actor, project_id)
    if user_id == project.owner_id:
        raise ValidationFailedError("The project owner cannot be removed. Transfer ownership first.")
    record = db.scalar(
        select(ProjectMember).where(ProjectMember.project_id == project.id, ProjectMember.user_id == user_id)
    )
    if record is None:
        raise NotFoundError("Member not found.")
    name = record.user.full_name
    # Unassign the member's open issues in this project so nothing is orphaned.
    for issue in db.scalars(
        select(Issue).where(
            Issue.project_id == project.id, Issue.assignee_id == user_id, Issue.status.not_in(DONE_STATUSES)
        )
    ):
        issue.assignee_id = None
        activity_service.log(
            db,
            actor,
            "assignee_changed",
            "issue",
            issue.id,
            project_id=project.id,
            field="assignee",
            old_value=name,
            new_value=None,
            description="Unassigned because the member left the project",
        )
    db.delete(record)
    activity_service.log(
        db,
        actor,
        "member_removed",
        "project",
        project.id,
        project_id=project.id,
        field="member",
        old_value=name,
        description=f"Removed {name} from the project",
    )
    db.commit()
