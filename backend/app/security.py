"""Password hashing with bcrypt. Plain passwords are never stored."""
import bcrypt


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()


def verify_password(password: str, password_hash: str) -> bool:
    return bcrypt.checkpw(password.encode(), password_hash.encode())


# Used when the email doesn't exist, so a failed login takes the same time
# either way (otherwise response time reveals which emails are registered).
DUMMY_HASH = hash_password("not-a-real-password")
