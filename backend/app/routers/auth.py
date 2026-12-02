from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import User
from app.schemas import LoginRequest, UserRead
from app.security import DUMMY_HASH, verify_password

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.post("/login", response_model=UserRead)
def login(data: LoginRequest, db: Session = Depends(get_db)):
    """Check email and password. Returns the user if they match, else 401."""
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
    return user
