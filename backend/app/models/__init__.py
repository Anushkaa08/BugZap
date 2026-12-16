"""Import every model so Base.metadata is complete (used by Alembic)."""

from app.models.collaboration import ActivityLog, Attachment, Comment, Notification
from app.models.enums import (
    IssuePriority,
    IssueSeverity,
    IssueStatus,
    IssueType,
    NotificationType,
    ProjectMemberRole,
    ProjectStatus,
    Theme,
    UserRole,
)
from app.models.issue import Issue
from app.models.project import Project, ProjectMember
from app.models.user import RefreshToken, User

__all__ = [
    "ActivityLog",
    "Attachment",
    "Comment",
    "Issue",
    "IssuePriority",
    "IssueSeverity",
    "IssueStatus",
    "IssueType",
    "Notification",
    "NotificationType",
    "Project",
    "ProjectMember",
    "ProjectMemberRole",
    "ProjectStatus",
    "RefreshToken",
    "Theme",
    "User",
    "UserRole",
]
