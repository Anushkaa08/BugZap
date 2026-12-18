
import hashlib
import secrets
from datetime import UTC, datetime, timedelta

import resend
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.exceptions import ValidationFailedError
from app.core.security import hash_password
from app.models import RefreshToken, User


RESET_TOKEN_EXPIRE_MINUTES = 30


def _as_aware(value: datetime) -> datetime:
    return value if value.tzinfo else value.replace(tzinfo=UTC)


def request_password_reset(db: Session, email: str) -> None:
    user = db.scalar(
        select(User).where(User.email == email.lower())
    )

    # Same public response for existing and non-existing accounts.
    if user is None or not user.is_active:
        return

    raw_token = secrets.token_urlsafe(32)
    token_hash = hashlib.sha256(raw_token.encode()).hexdigest()

    user.password_reset_token_hash = token_hash
    user.password_reset_expires_at = (
        datetime.now(UTC)
        + timedelta(minutes=RESET_TOKEN_EXPIRE_MINUTES)
    )
    db.commit()

    reset_url = (
        f"{settings.FRONTEND_URL}/reset-password"
        f"?token={raw_token}"
    )

    try:
        resend.api_key = settings.RESEND_API_KEY

        resend.Emails.send({
            "from": settings.RESEND_FROM_EMAIL,
            "to": [user.email],
            "subject": "Reset your BugZap password",
            "html": f"""
                <h2>Reset your BugZap password</h2>
                <p>Click below to choose a new password.</p>
                <p>
                    <a href="{reset_url}">
                        Reset Password
                    </a>
                </p>
                <p>This link expires in 30 minutes.</p>
                <p>If you did not request this, ignore this email.</p>
            """,
        })
    except Exception:
        # Invalidate the token if email delivery fails.
        user.password_reset_token_hash = None
        user.password_reset_expires_at = None
        db.commit()
        raise ValidationFailedError(
            "Unable to send password reset email. Please try again."
        )


def reset_password(
    db: Session,
    token: str,
    new_password: str,
) -> bool:
    token_hash = hashlib.sha256(token.encode()).hexdigest()

    user = db.scalar(
        select(User).where(
            User.password_reset_token_hash == token_hash
        )
    )

    if (
        user is None
        or user.password_reset_expires_at is None
        or _as_aware(user.password_reset_expires_at) < datetime.now(UTC)
        or not user.is_active
    ):
        return False

    user.hashed_password = hash_password(new_password)
    user.password_reset_token_hash = None
    user.password_reset_expires_at = None

    db.execute(
        update(RefreshToken)
        .where(RefreshToken.user_id == user.id)
        .values(revoked=True)
    )

    db.commit()
    return True
