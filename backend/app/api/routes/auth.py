
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel

from app.api.deps import CurrentUser, DbSession
from app.middleware.rate_limit import auth_rate_limit
from app.schemas.auth import (
    ForgotPasswordRequest,
    LoginRequest,
    RefreshRequest,
    RegisterRequest,
    ResetPasswordRequest,
    TokenResponse,
)
from app.schemas.common import Message
from app.schemas.user import PasswordChange, UserOut, UserUpdate
from app.services import auth_service, password_reset_service, user_service

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post(
    "/register",
    response_model=TokenResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(auth_rate_limit)],
    summary="Create an account (the first account becomes admin)",
)
def register(data: RegisterRequest, db: DbSession):
    return auth_service.register(db, data)


@router.post(
    "/login",
    response_model=TokenResponse,
    dependencies=[Depends(auth_rate_limit)],
)
def login(data: LoginRequest, db: DbSession):
    return auth_service.login(db, data.email, data.password)


@router.post(
    "/refresh",
    response_model=TokenResponse,
    dependencies=[Depends(auth_rate_limit)],
    summary="Exchange a refresh token for a new token pair (rotation)",
)
def refresh(data: RefreshRequest, db: DbSession):
    return auth_service.refresh(db, data.refresh_token)


class LogoutRequest(BaseModel):
    refresh_token: str | None = None


@router.post("/logout", response_model=Message)
def logout(user: CurrentUser, db: DbSession, data: LogoutRequest | None = None):
    auth_service.logout(db, user, data.refresh_token if data else None)
    return {"detail": "Logged out."}


@router.get("/me", response_model=UserOut)
def me(user: CurrentUser):
    return user


@router.put("/me", response_model=UserOut, summary="Update your own profile")
def update_me(data: UserUpdate, user: CurrentUser, db: DbSession):
    return user_service.update_user(db, user, user.id, data)


@router.post("/change-password", response_model=Message)
def change_password(data: PasswordChange, user: CurrentUser, db: DbSession):
    auth_service.change_password(db, user, data)
    return {
        "detail": "Password updated. Other sessions have been signed out."
    }


@router.post(
    "/forgot-password",
    response_model=Message,
    dependencies=[Depends(auth_rate_limit)],
)
def forgot_password(data: ForgotPasswordRequest, db: DbSession):
    password_reset_service.request_password_reset(db, data.email)
    return {
        "detail": "If an account exists for this email, a reset link will be sent."
    }


@router.post(
    "/reset-password",
    response_model=Message,
    dependencies=[Depends(auth_rate_limit)],
)
def reset_password(data: ResetPasswordRequest, db: DbSession):
    success = password_reset_service.reset_password(
        db,
        data.token,
        data.new_password,
    )

    if not success:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or expired reset link.",
        )

    return {
        "detail": "Password has been reset successfully. Please log in again."
    }
