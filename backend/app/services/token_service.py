import hashlib
import secrets
import uuid
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException, status
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.config import settings
from app.models.refresh_token import RefreshToken
from app.models.user import User
from app.security.jwt import create_access_token


def hash_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode()).hexdigest()


def session_expired() -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Your session has ended. Please log in again.",
    )


def _issue_refresh_token(db: Session, user: User, family_id: str) -> str:
    """Save a new refresh token and return the raw value (shown only once)."""
    raw_token = secrets.token_urlsafe(32)  # 256 random bits
    db.add(
        RefreshToken(
            user_id=user.id,
            token_hash=hash_token(raw_token),
            family_id=family_id,
            expires_at=datetime.now(timezone.utc)
            + timedelta(days=settings.refresh_token_days),
        )
    )
    return raw_token


def _revoke_family(db: Session, family_id: str) -> None:
    db.execute(
        update(RefreshToken)
        .where(RefreshToken.family_id == family_id, RefreshToken.revoked_at.is_(None))
        .values(revoked_at=datetime.now(timezone.utc))
    )


def start_session(db: Session, user: User) -> tuple[str, str]:
    """After a successful login: a new access token and a new token family."""
    refresh_token = _issue_refresh_token(db, user, family_id=str(uuid.uuid4()))
    db.commit()
    return create_access_token(user.id, user.role), refresh_token


def refresh_session(db: Session, raw_token: str | None) -> tuple[str, str]:
    """Swap a refresh token for a new access token AND a new refresh token
    (rotation). The old refresh token stops working immediately."""
    if not raw_token:
        raise session_expired()

    # FOR UPDATE: if two requests send the same token at the same moment,
    # the second waits and then sees that the token is already used.
    found = db.scalar(
        select(RefreshToken)
        .where(RefreshToken.token_hash == hash_token(raw_token))
        .with_for_update()
    )
    if found is None:
        raise session_expired()

    if found.revoked_at is not None:
        # Reuse detection: this token was already swapped or logged out.
        # Either an attacker copied it, or the real user did - we cannot tell,
        # so end the whole login session for both.
        _revoke_family(db, found.family_id)
        db.commit()
        raise session_expired()

    if found.expires_at <= datetime.now(timezone.utc):
        raise session_expired()

    user = db.get(User, found.user_id)
    if user is None or user.status != "active":
        _revoke_family(db, found.family_id)
        db.commit()
        raise session_expired()

    found.revoked_at = datetime.now(timezone.utc)
    new_refresh_token = _issue_refresh_token(db, user, family_id=found.family_id)
    db.commit()
    # The role is read fresh from the database, so a role change takes
    # effect at the next refresh at the latest.
    return create_access_token(user.id, user.role), new_refresh_token


def end_session(db: Session, raw_token: str | None) -> None:
    """Logout: revoke every token of this login session. Safe to call twice."""
    if not raw_token:
        return
    found = db.scalar(
        select(RefreshToken).where(RefreshToken.token_hash == hash_token(raw_token))
    )
    if found is not None:
        _revoke_family(db, found.family_id)
        db.commit()
