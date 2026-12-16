import re
from datetime import datetime

from pydantic import BaseModel, EmailStr, Field, field_validator

from app.models.enums import Theme, UserRole
from app.schemas.common import ORMModel

PASSWORD_RULES = "at least 8 characters, including a letter and a number"


def validate_password_strength(value: str) -> str:
    if len(value) < 8 or not re.search(r"[A-Za-z]", value) or not re.search(r"\d", value):
        raise ValueError(f"Password must be {PASSWORD_RULES}.")
    if len(value.encode("utf-8")) > 72:
        raise ValueError("Password must be at most 72 bytes.")
    return value


def clean_name(value: str) -> str:
    value = " ".join(value.split())
    if len(value) < 2:
        raise ValueError("Name must be at least 2 characters.")
    return value


class UserBrief(ORMModel):
    id: int
    full_name: str
    email: EmailStr
    role: UserRole
    profile_image: str | None = None
    job_title: str | None = None


class UserOut(UserBrief):
    is_active: bool
    created_at: datetime
    updated_at: datetime
    last_login_at: datetime | None = None


class UserCreate(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(max_length=128)
    role: UserRole = UserRole.DEVELOPER
    job_title: str | None = Field(default=None, max_length=120)

    _name = field_validator("full_name")(clean_name)
    _pw = field_validator("password")(validate_password_strength)

    @field_validator("email")
    @classmethod
    def lower_email(cls, v: str) -> str:
        return v.lower()


class UserUpdate(BaseModel):
    """Fields a user may change on their own profile."""

    full_name: str | None = Field(default=None, min_length=2, max_length=120)
    email: EmailStr | None = None
    job_title: str | None = Field(default=None, max_length=120)
    profile_image: str | None = Field(default=None, max_length=500)

    @field_validator("full_name")
    @classmethod
    def _name(cls, v):
        return clean_name(v) if v is not None else v

    @field_validator("email")
    @classmethod
    def lower_email(cls, v):
        return v.lower() if v else v

    @field_validator("profile_image")
    @classmethod
    def safe_image_url(cls, v):
        if v and not re.match(r"^https?://", v):
            raise ValueError("Profile image must be an http(s) URL.")
        return v or None


class AdminUserUpdate(UserUpdate):
    """Admins may additionally change role and active state."""

    role: UserRole | None = None
    is_active: bool | None = None


class PasswordChange(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(max_length=128)

    _pw = field_validator("new_password")(validate_password_strength)


class UserSettings(ORMModel):
    theme: Theme
    notify_assignments: bool
    notify_comments: bool
    notify_status_changes: bool
    notify_due_dates: bool
    notify_projects: bool


class UserSettingsUpdate(BaseModel):
    theme: Theme | None = None
    notify_assignments: bool | None = None
    notify_comments: bool | None = None
    notify_status_changes: bool | None = None
    notify_due_dates: bool | None = None
    notify_projects: bool | None = None


class UserStats(BaseModel):
    assigned_open: int
    reported: int
    resolved: int
    projects: int


class UserProfile(UserOut):
    stats: UserStats
