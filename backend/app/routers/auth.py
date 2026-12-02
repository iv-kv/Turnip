from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import get_current_user
from app.models import User
from app.schemas import LoginRequest, LoginResponse, UserRead
from app.security import DUMMY_HASH, create_access_token, verify_password

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.post("/login", response_model=LoginResponse)
def login(data: LoginRequest, db: Session = Depends(get_db)):
    """Check email and password. Returns a token and the user, else 401.

    Send the token on later requests as `Authorization: Bearer <token>`
    (in /docs: click "Authorize" and paste it).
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
    return LoginResponse(access_token=create_access_token(user.id), user=user)


@router.get("/me", response_model=UserRead)
def me(user: User = Depends(get_current_user)):
    """The signed-in user. The frontend uses this to restore a session on reload."""
    return user
