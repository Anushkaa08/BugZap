from fastapi import APIRouter, Depends, status
from pydantic import BaseModel

from app.api.deps import CurrentUser, DbSession
from app.middleware.rate_limit import auth_rate_limit
from app.schemas.auth import LoginRequest, RefreshRequest, RegisterRequest, TokenResponse
from app.schemas.common import Message
from app.schemas.user import PasswordChange, UserOut, UserUpdate
from app.services import auth_service, user_service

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


@router.post("/login", response_model=TokenResponse, dependencies=[Depends(auth_rate_limit)])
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
    return {"detail": "Password updated. Other sessions have been signed out."}
