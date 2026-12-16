from datetime import UTC, datetime

import jwt
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.exceptions import AuthenticationError, ValidationFailedError
from app.core.security import (
    REFRESH_TOKEN_TYPE,
    create_access_token,
    create_refresh_token,
    decode_token,
    hash_password,
    verify_password,
)
from app.models import RefreshToken, User, UserRole
from app.schemas.auth import RegisterRequest
from app.schemas.user import PasswordChange
from app.services import user_service


def _as_aware(value: datetime) -> datetime:
    return value if value.tzinfo else value.replace(tzinfo=UTC)


def issue_tokens(db: Session, user: User) -> dict:
    access = create_access_token(user.id, user.role.value)
    refresh, jti, expires_at = create_refresh_token(user.id)
    db.add(RefreshToken(user_id=user.id, jti=jti, expires_at=expires_at, created_at=datetime.now(UTC)))
    db.commit()
    return {
        "access_token": access,
        "refresh_token": refresh,
        "token_type": "bearer",
        "expires_in": settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        "user": user,
    }


def register(db: Session, data: RegisterRequest) -> dict:
    is_first_user = (db.scalar(select(func.count(User.id))) or 0) == 0
    role = UserRole.ADMIN if is_first_user else data.role
    user = user_service.create_user(db, data, role=role, actor=None)
    return issue_tokens(db, user)


def authenticate(db: Session, email: str, password: str) -> User:
    user = db.scalar(select(User).where(User.email == email.lower()))
    # Same message whether the email exists or not (prevents account enumeration).
    if user is None or not verify_password(password, user.hashed_password):
        raise AuthenticationError("Incorrect email or password.", "invalid_credentials")
    if not user.is_active:
        raise AuthenticationError("This account has been deactivated.", "inactive_account")
    user.last_login_at = datetime.now(UTC)
    db.commit()
    return user


def login(db: Session, email: str, password: str) -> dict:
    return issue_tokens(db, authenticate(db, email, password))


def refresh(db: Session, token: str) -> dict:
    """Rotate: the presented refresh token is revoked and a new pair is issued."""
    try:
        payload = decode_token(token, REFRESH_TOKEN_TYPE)
    except jwt.PyJWTError as exc:
        raise AuthenticationError("Invalid or expired refresh token.", "invalid_refresh_token") from exc
    record = db.scalar(select(RefreshToken).where(RefreshToken.jti == payload.get("jti")))
    if record is None or record.revoked or _as_aware(record.expires_at) < datetime.now(UTC):
        raise AuthenticationError("Invalid or expired refresh token.", "invalid_refresh_token")
    user = db.get(User, record.user_id)
    if user is None or not user.is_active:
        raise AuthenticationError("User account is inactive.", "inactive_account")
    record.revoked = True
    return issue_tokens(db, user)


def logout(db: Session, user: User, token: str | None) -> None:
    """Revoke the given refresh token, or all of the user's tokens if none is given."""
    stmt = update(RefreshToken).where(RefreshToken.user_id == user.id, RefreshToken.revoked.is_(False))
    if token:
        try:
            payload = decode_token(token, REFRESH_TOKEN_TYPE)
            stmt = stmt.where(RefreshToken.jti == payload.get("jti"))
        except jwt.PyJWTError:
            return
    db.execute(stmt.values(revoked=True))
    db.commit()


def change_password(db: Session, user: User, data: PasswordChange) -> None:
    if not verify_password(data.current_password, user.hashed_password):
        raise ValidationFailedError("Current password is incorrect.", "invalid_password")
    if data.current_password == data.new_password:
        raise ValidationFailedError("New password must be different from the current password.")
    user.hashed_password = hash_password(data.new_password)
    # Sign out other sessions.
    db.execute(update(RefreshToken).where(RefreshToken.user_id == user.id).values(revoked=True))
    db.commit()
