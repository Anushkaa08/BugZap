"""Domain enumerations. Stored as strings (VARCHAR + CHECK) for portability."""

from enum import Enum, StrEnum

from sqlalchemy import Enum as SAEnum


class UserRole(StrEnum):
    ADMIN = "admin"
    PROJECT_MANAGER = "project_manager"
    DEVELOPER = "developer"
    QA_TESTER = "qa_tester"


class ProjectStatus(StrEnum):
    PLANNING = "planning"
    ACTIVE = "active"
    ON_HOLD = "on_hold"
    COMPLETED = "completed"
    ARCHIVED = "archived"


class ProjectMemberRole(StrEnum):
    MANAGER = "manager"
    MEMBER = "member"


class IssueType(StrEnum):
    BUG = "bug"
    FEATURE = "feature"
    TASK = "task"
    IMPROVEMENT = "improvement"
    DOCUMENTATION = "documentation"


class IssuePriority(StrEnum):
    CRITICAL = "critical"
    HIGH = "high"
    MEDIUM = "medium"
    LOW = "low"


class IssueSeverity(StrEnum):
    BLOCKER = "blocker"
    MAJOR = "major"
    MINOR = "minor"
    TRIVIAL = "trivial"


class IssueStatus(StrEnum):
    OPEN = "open"
    IN_PROGRESS = "in_progress"
    IN_REVIEW = "in_review"
    RESOLVED = "resolved"
    CLOSED = "closed"
    REOPENED = "reopened"


class Theme(StrEnum):
    LIGHT = "light"
    DARK = "dark"
    SYSTEM = "system"


class NotificationType(StrEnum):
    ISSUE_ASSIGNED = "issue_assigned"
    ISSUE_COMMENTED = "issue_commented"
    STATUS_CHANGED = "status_changed"
    PROJECT_ASSIGNED = "project_assigned"
    DUE_SOON = "due_soon"


def db_enum(enum_cls: type[Enum], name: str) -> SAEnum:
    """VARCHAR column with a CHECK constraint holding the enum *values*."""
    return SAEnum(
        enum_cls,
        name=name,
        native_enum=False,
        create_constraint=True,
        length=32,
        values_callable=lambda e: [m.value for m in e],
        validate_strings=True,
    )
