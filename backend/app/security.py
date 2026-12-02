"""Password hashing (bcrypt) and login tokens (JWT)."""
from datetime import datetime, timedelta, timezone

import bcrypt
import jwt

from app.config import settings

JWT_ALGORITHM = "HS256"

# Name of the HttpOnly cookie that carries the login token.
SESSION_COOKIE = "turnip_session"


# --- Passwords: plain passwords are never stored ---

def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()


def verify_password(password: str, password_hash: str) -> bool:
    return bcrypt.checkpw(password.encode(), password_hash.encode())


# Used when the email doesn't exist, so a failed login takes the same time
# either way (otherwise response time reveals which emails are registered).
DUMMY_HASH = hash_password("not-a-real-password")


# --- Tokens ---

def create_access_token(user_id: int) -> str:
    """Signed token that says "this is user <id>" until it expires.

    Only the id is stored: role and other data are read fresh from the DB
    on every request, so changes (or a deleted user) take effect at once.
    """
    now = datetime.now(timezone.utc)
    payload = {
        "sub": str(user_id),
        "iat": now,
        "exp": now + timedelta(minutes=settings.jwt_expire_minutes),
    }
    return jwt.encode(payload, settings.jwt_secret_key, algorithm=JWT_ALGORITHM)


def read_access_token(token: str) -> int | None:
    """Return the user id from a valid token, or None if invalid/expired."""
    try:
        payload = jwt.decode(token, settings.jwt_secret_key, algorithms=[JWT_ALGORITHM])
        return int(payload["sub"])
    except (jwt.InvalidTokenError, KeyError, ValueError):
        return None
