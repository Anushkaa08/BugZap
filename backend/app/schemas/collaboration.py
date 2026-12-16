from datetime import date, datetime

from pydantic import BaseModel, Field, field_validator

from app.models.enums import NotificationType
from app.schemas.common import ORMModel
from app.schemas.user import UserBrief


class CommentCreate(BaseModel):
    body: str = Field(min_length=1, max_length=10000)

    @field_validator("body")
    @classmethod
    def not_blank(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("Comment cannot be empty.")
        return v.strip()


class CommentUpdate(CommentCreate):
    pass


class CommentOut(ORMModel):
    id: int
    issue_id: int
    author: UserBrief
    body: str
    is_edited: bool
    edited_at: datetime | None
    created_at: datetime
    updated_at: datetime


class ActivityOut(ORMModel):
    id: int
    actor: UserBrief | None
    action: str
    entity_type: str
    entity_id: int
    project_id: int | None
    field: str | None
    old_value: str | None
    new_value: str | None
    description: str | None
    created_at: datetime


class NotificationOut(ORMModel):
    id: int
    type: NotificationType
    title: str
    message: str
    link: str | None
    entity_type: str | None
    entity_id: int | None
    is_read: bool
    created_at: datetime
    actor: UserBrief | None


class UnreadCount(BaseModel):
    unread: int


class CountItem(BaseModel):
    key: str
    label: str
    count: int


class TimePoint(BaseModel):
    date: date
    created: int
    resolved: int


class DashboardSummary(BaseModel):
    total_projects: int
    total_issues: int
    open_issues: int
    resolved_issues: int
    critical_issues: int
    overdue_issues: int
    my_assigned_issues: int


class IssueStatistics(BaseModel):
    by_status: list[CountItem]
    by_priority: list[CountItem]
    by_type: list[CountItem]
    by_assignee: list[CountItem]
    over_time: list[TimePoint]
    days: int


class ProjectStat(BaseModel):
    id: int
    name: str
    project_key: str
    status: str
    total: int
    done: int
    open: int
    percent_complete: float


class ProjectStatistics(BaseModel):
    projects: list[ProjectStat]
