import re
from datetime import date, datetime

from pydantic import BaseModel, Field, field_validator, model_validator

from app.models.enums import IssuePriority, ProjectMemberRole, ProjectStatus
from app.schemas.common import ORMModel
from app.schemas.user import UserBrief


def _check_dates(start: date | None, due: date | None) -> None:
    if start and due and due < start:
        raise ValueError("Due date cannot be before the start date.")


class ProjectBase(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    description: str | None = Field(default=None, max_length=5000)
    status: ProjectStatus = ProjectStatus.ACTIVE
    priority: IssuePriority = IssuePriority.MEDIUM
    start_date: date | None = None
    due_date: date | None = None


class ProjectCreate(ProjectBase):
    # Optional: if omitted a unique key is generated from the name (e.g. "Mobile App" -> "MA").
    project_key: str | None = Field(default=None, min_length=2, max_length=10)
    member_ids: list[int] = Field(default_factory=list)

    @field_validator("project_key")
    @classmethod
    def key_format(cls, v):
        if v is None:
            return v
        v = v.upper().strip()
        if not re.fullmatch(r"[A-Z][A-Z0-9]{1,9}", v):
            raise ValueError("Project key must be 2-10 letters/digits and start with a letter.")
        return v

    @model_validator(mode="after")
    def dates(self):
        _check_dates(self.start_date, self.due_date)
        return self


class ProjectUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=120)
    description: str | None = Field(default=None, max_length=5000)
    status: ProjectStatus | None = None
    priority: IssuePriority | None = None
    start_date: date | None = None
    due_date: date | None = None
    owner_id: int | None = None


class MemberAdd(BaseModel):
    user_id: int
    member_role: ProjectMemberRole = ProjectMemberRole.MEMBER


class MemberUpdate(BaseModel):
    member_role: ProjectMemberRole


class MemberOut(ORMModel):
    id: int
    user: UserBrief
    member_role: ProjectMemberRole
    joined_at: datetime


class ProjectProgress(BaseModel):
    total_issues: int = 0
    done_issues: int = 0
    open_issues: int = 0
    percent_complete: float = 0.0


class ProjectOut(ORMModel):
    id: int
    name: str
    project_key: str
    description: str | None
    owner_id: int
    owner: UserBrief
    status: ProjectStatus
    priority: IssuePriority
    start_date: date | None
    due_date: date | None
    created_at: datetime
    updated_at: datetime
    member_count: int = 0
    progress: ProjectProgress = ProjectProgress()
    my_role: str | None = None  # owner | manager | member | admin


class ProjectDetail(ProjectOut):
    members: list[MemberOut] = []
    can_manage: bool = False
