from fastapi import APIRouter, Cookie, Depends, HTTPException, Response, status
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.models.user import User
from app.schemas.user import TokenResponse, UserLogin, UserRegister, UserResponse
from app.security.permissions import get_current_user
from app.services import token_service
from app.services.auth_service import login_user, register_user

router = APIRouter(prefix="/api/auth", tags=["Authentication"])

REFRESH_COOKIE = "landbid_refresh"
# The browser sends the cookie only to /api/auth/... (refresh and logout),
# never with ordinary API calls.
REFRESH_COOKIE_PATH = "/api/auth"


def set_refresh_cookie(response: Response, refresh_token: str) -> None:
    response.set_cookie(
        key=REFRESH_COOKIE,
        value=refresh_token,
        max_age=settings.refresh_token_days * 24 * 60 * 60,
        path=REFRESH_COOKIE_PATH,
        httponly=True,  # JavaScript cannot read it, so XSS cannot steal it
        secure=settings.cookie_secure,  # HTTPS only (in production)
        samesite="strict",  # not sent when another website makes the request
    )


def clear_refresh_cookie(response: Response) -> None:
    response.delete_cookie(
        key=REFRESH_COOKIE,
        path=REFRESH_COOKIE_PATH,
        httponly=True,
        secure=settings.cookie_secure,
        samesite="strict",
    )


@router.post(
    "/register",
    response_model=UserResponse,
    status_code=status.HTTP_201_CREATED,
)
def register(data: UserRegister, db: Session = Depends(get_db)):
    return register_user(db, data)


@router.post("/login", response_model=TokenResponse)
def login(data: UserLogin, response: Response, db: Session = Depends(get_db)):
    user = login_user(db, data)
    access_token, refresh_token = token_service.start_session(db, user)
    set_refresh_cookie(response, refresh_token)
    return TokenResponse(access_token=access_token)


@router.post("/refresh", response_model=TokenResponse)
def refresh(
    response: Response,
    db: Session = Depends(get_db),
    refresh_token: str | None = Cookie(default=None, alias=REFRESH_COOKIE),
):
    try:
        access_token, new_refresh_token = token_service.refresh_session(
            db, refresh_token
        )
    except HTTPException as error:
        # Tell the browser to forget a cookie that no longer works.
        error.headers = {
            "set-cookie": response_cookie_clearing_header(),
        }
        raise error
    set_refresh_cookie(response, new_refresh_token)
    return TokenResponse(access_token=access_token)


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(
    response: Response,
    db: Session = Depends(get_db),
    refresh_token: str | None = Cookie(default=None, alias=REFRESH_COOKIE),
):
    token_service.end_session(db, refresh_token)
    clear_refresh_cookie(response)


@router.get("/me", response_model=UserResponse)
def me(current_user: User = Depends(get_current_user)):
    return current_user


def response_cookie_clearing_header() -> str:
    # Headers set on `response` are lost when we raise an HTTPException,
    # so build the "delete cookie" header by hand for error replies.
    scratch = Response()
    clear_refresh_cookie(scratch)
    return scratch.headers["set-cookie"]
