"""Central authorisation rules. Routes and services call these; nothing is enforced
only in the UI.

Global roles (User.role):
  admin            - full access to everything
  project_manager  - can create projects; manages the projects they own / manage
  developer        - works on issues in projects they belong to
  qa_tester        - like developer, and may resolve / close / reopen issues

Project roles (derived per project): owner | manager | member | None
"""

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.models import Issue, IssueStatus, Project, ProjectMember, ProjectMemberRole, User, UserRole

# Issue lifecycle: which status may follow which.
TRANSITIONS: dict[IssueStatus, set[IssueStatus]] = {
    IssueStatus.OPEN: {IssueStatus.IN_PROGRESS, IssueStatus.CLOSED},
    IssueStatus.IN_PROGRESS: {IssueStatus.OPEN, IssueStatus.IN_REVIEW},
    IssueStatus.IN_REVIEW: {IssueStatus.IN_PROGRESS, IssueStatus.RESOLVED},
    IssueStatus.RESOLVED: {IssueStatus.CLOSED, IssueStatus.REOPENED},
    IssueStatus.CLOSED: {IssueStatus.REOPENED},
    IssueStatus.REOPENED: {IssueStatus.IN_PROGRESS, IssueStatus.CLOSED},
}
# Statuses that need QA / manager sign-off.
VERIFICATION_STATUSES = {IssueStatus.RESOLVED, IssueStatus.CLOSED, IssueStatus.REOPENED}
DONE_STATUSES = (IssueStatus.RESOLVED, IssueStatus.CLOSED)
VERIFIER_ROLES = {UserRole.ADMIN, UserRole.PROJECT_MANAGER, UserRole.QA_TESTER}


def is_admin(user: User) -> bool:
    return user.role == UserRole.ADMIN


def project_role(db: Session, user: User, project: Project) -> str | None:
    if is_admin(user):
        return "admin"
    if project.owner_id == user.id:
        return "owner"
    member = db.scalar(
        select(ProjectMember).where(ProjectMember.project_id == project.id, ProjectMember.user_id == user.id)
    )
    if member is None:
        return None
    return "manager" if member.member_role == ProjectMemberRole.MANAGER else "member"


def can_view_project(db: Session, user: User, project: Project) -> bool:
    return project_role(db, user, project) is not None


def can_manage_project(db: Session, user: User, project: Project) -> bool:
    return project_role(db, user, project) in {"admin", "owner", "manager"}


def can_create_project(user: User) -> bool:
    return user.role in {UserRole.ADMIN, UserRole.PROJECT_MANAGER}


def accessible_project_ids(user: User):
    """A SELECT of project ids visible to the user, or None meaning 'all' (admin)."""
    if is_admin(user):
        return None
    member_ids = select(ProjectMember.project_id).where(ProjectMember.user_id == user.id)
    return select(Project.id).where(or_(Project.owner_id == user.id, Project.id.in_(member_ids)))


def is_project_participant(db: Session, project: Project, user_id: int) -> bool:
    if project.owner_id == user_id:
        return True
    return (
        db.scalar(
            select(ProjectMember.id).where(ProjectMember.project_id == project.id, ProjectMember.user_id == user_id)
        )
        is not None
    )


def can_edit_issue(db: Session, user: User, issue: Issue) -> bool:
    if can_manage_project(db, user, issue.project):
        return True
    if not can_view_project(db, user, issue.project):
        return False
    return user.id in {issue.reporter_id, issue.assignee_id} or user.role in VERIFIER_ROLES


def can_delete_issue(db: Session, user: User, issue: Issue) -> bool:
    return can_manage_project(db, user, issue.project)


def allowed_transitions(db: Session, user: User, issue: Issue) -> list[IssueStatus]:
    if not can_edit_issue(db, user, issue):
        return []
    manager = can_manage_project(db, user, issue.project)
    result = []
    for target in TRANSITIONS.get(issue.status, set()):
        if target in VERIFICATION_STATUSES:
            is_reporter_reopen = target == IssueStatus.REOPENED and user.id == issue.reporter_id
            if not (manager or user.role in VERIFIER_ROLES or is_reporter_reopen):
                continue
        result.append(target)
    order = list(IssueStatus)
    return sorted(result, key=order.index)
