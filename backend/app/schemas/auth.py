
from pydantic import BaseModel, EmailStr, Field, field_validator

from app.models.enums import UserRole
from app.schemas.user import (
    UserCreate,
    UserOut,
    validate_password_strength,
)

# Roles a person may pick when self-registering.
SELF_REGISTRATION_ROLES = {
    UserRole.DEVELOPER,
    UserRole.QA_TESTER,
    UserRole.PROJECT_MANAGER,
}


class RegisterRequest(UserCreate):
    @field_validator("role")
    @classmethod
    def no_self_admin(cls, v: UserRole) -> UserRole:
        if v not in SELF_REGISTRATION_ROLES:
            raise ValueError(
                "This role cannot be chosen during registration."
            )
        return v


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class RefreshRequest(BaseModel):
    refresh_token: str = Field(min_length=10)


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    expires_in: int
    user: UserOut


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ResetPasswordRequest(BaseModel):
    token: str = Field(min_length=20, max_length=200)
    new_password: str = Field(max_length=128)

    _pw = field_validator("new_password")(
        validate_password_strength
    )
