from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import settings
from app.db import get_db
from app.deps import get_current_user
from app.models import User
from app.schemas import LoginRequest, UserRead
from app.security import (
    DUMMY_HASH,
    SESSION_COOKIE,
    create_access_token,
    verify_password,
)

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.post("/login", response_model=UserRead)
def login(data: LoginRequest, response: Response, db: Session = Depends(get_db)):
    """Check email and password. On success, sets the session cookie and returns the user.

    The token lives in an HttpOnly cookie: JavaScript can't read it, the
    browser sends it automatically. In /docs, logging in here is enough.
    """
    user = db.scalar(select(User).where(User.email == data.email.lower()))

    if user is None or user.password_hash is None:
        verify_password(data.password, DUMMY_HASH)  # same timing as a real check
        user = None
    elif not verify_password(data.password, user.password_hash):
        user = None

    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password",
        )

    response.set_cookie(
        key=SESSION_COOKIE,
        value=create_access_token(user.id),
        max_age=settings.jwt_expire_minutes * 60,
        path="/api",
        httponly=True,                 # not readable from JavaScript
        secure=settings.cookie_secure,  # HTTPS only (off for local http dev)
        samesite="lax",                # not sent on cross-site requests (CSRF)
    )
    return user


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(response: Response):
    """Remove the session cookie (JavaScript can't, since it's HttpOnly)."""
    response.delete_cookie(
        key=SESSION_COOKIE,
        path="/api",
        httponly=True,
        secure=settings.cookie_secure,
        samesite="lax",
    )


@router.get("/me", response_model=UserRead)
def me(user: User = Depends(get_current_user)):
    """The signed-in user. The frontend uses this to restore a session on reload."""
    return user
