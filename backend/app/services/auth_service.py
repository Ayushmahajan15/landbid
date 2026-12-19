from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.user import User
from app.schemas.user import UserLogin, UserRegister
from app.security.jwt import create_access_token
from app.security.password import hash_password, verify_password

DUMMY_HASH = hash_password("not-a-real-password")


def register_user(db: Session, data: UserRegister) -> User:
    user = User(
        name=data.name.strip(),
        email=data.email.lower(),
        password_hash=hash_password(data.password),
        role=data.role,
    )
    db.add(user)

    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists",
        )

    db.refresh(user)
    return user


def login_user(db: Session, data: UserLogin) -> str:
    user = db.scalar(select(User).where(User.email == data.email.lower()))
    password_hash = user.password_hash if user else DUMMY_HASH
    password_is_correct = verify_password(data.password, password_hash)

    if user is None or not password_is_correct:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password",
        )

    if user.status != "active":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This account is suspended",
        )

    return create_access_token(user.id, user.role)