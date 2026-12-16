from datetime import date, datetime

from pydantic import BaseModel, Field

from app.models.enums import IssuePriority, IssueSeverity, IssueStatus, IssueType
from app.schemas.common import ORMModel
from app.schemas.user import UserBrief


class IssueBase(BaseModel):
    title: str = Field(min_length=3, max_length=200)
    description: str | None = Field(default=None, max_length=20000)
    issue_type: IssueType = IssueType.BUG
    priority: IssuePriority = IssuePriority.MEDIUM
    severity: IssueSeverity = IssueSeverity.MINOR
    environment: str | None = Field(default=None, max_length=255)
    steps_to_reproduce: str | None = Field(default=None, max_length=10000)
    expected_result: str | None = Field(default=None, max_length=5000)
    actual_result: str | None = Field(default=None, max_length=5000)
    due_date: date | None = None


class IssueCreate(IssueBase):
    project_id: int
    assignee_id: int | None = None


class IssueUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=3, max_length=200)
    description: str | None = Field(default=None, max_length=20000)
    issue_type: IssueType | None = None
    priority: IssuePriority | None = None
    severity: IssueSeverity | None = None
    environment: str | None = Field(default=None, max_length=255)
    steps_to_reproduce: str | None = Field(default=None, max_length=10000)
    expected_result: str | None = Field(default=None, max_length=5000)
    actual_result: str | None = Field(default=None, max_length=5000)
    due_date: date | None = None
    assignee_id: int | None = None


class StatusChange(BaseModel):
    status: IssueStatus
    resolution: str | None = Field(default=None, max_length=5000)


class AssigneeChange(BaseModel):
    assignee_id: int | None


class ProjectRef(ORMModel):
    id: int
    name: str
    project_key: str


class AttachmentOut(ORMModel):
    id: int
    issue_id: int
    original_filename: str
    content_type: str
    size_bytes: int
    created_at: datetime
    uploaded_by: UserBrief | None = None


class IssueOut(ORMModel):
    id: int
    issue_key: str
    number: int
    title: str
    description: str | None
    project_id: int
    project: ProjectRef
    reporter_id: int
    reporter: UserBrief
    assignee_id: int | None
    assignee: UserBrief | None
    issue_type: IssueType
    priority: IssuePriority
    severity: IssueSeverity
    status: IssueStatus
    environment: str | None
    steps_to_reproduce: str | None
    expected_result: str | None
    actual_result: str | None
    due_date: date | None
    resolution: str | None
    resolved_at: datetime | None
    created_at: datetime
    updated_at: datetime
    comment_count: int = 0
    is_overdue: bool = False


class IssueDetail(IssueOut):
    attachments: list[AttachmentOut] = []
    allowed_transitions: list[IssueStatus] = []
    can_edit: bool = False
    can_delete: bool = False
