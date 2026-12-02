"""Shared FastAPI dependencies: who is calling, and are they allowed to."""
from fastapi import Depends, HTTPException, status
from fastapi.security import APIKeyCookie
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import User, UserRole
from app.security import SESSION_COOKIE, read_access_token

# Reads the login token from the HttpOnly session cookie (set by /api/auth/login).
# Also shows the endpoints as protected in /docs.
session_cookie = APIKeyCookie(name=SESSION_COOKIE, auto_error=False)


def get_current_user(
    token: str | None = Depends(session_cookie),
    db: Session = Depends(get_db),
) -> User:
    """The signed-in user, or 401 if the cookie is missing, invalid or expired."""
    user_id = read_access_token(token) if token else None
    user = db.get(User, user_id) if user_id is not None else None
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Not signed in or session expired",
        )
    return user


def require_admin(user: User = Depends(get_current_user)) -> User:
    """Like get_current_user, but 403 unless the user is an admin."""
    if user.role != UserRole.ADMIN:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Admins only")
    return user
