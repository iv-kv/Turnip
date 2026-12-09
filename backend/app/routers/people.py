from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import get_current_user
from app.models import User
from app.schemas import PersonRead

# Names only, for picking a case officer or action owner. Unlike /api/users
# (admins only, with emails), any signed-in user may call it.
router = APIRouter(
    prefix="/api/people", tags=["people"], dependencies=[Depends(get_current_user)]
)


@router.get("", response_model=list[PersonRead])
def list_people(db: Session = Depends(get_db)):
    """Everyone who can be given a case or an action, sorted by name."""
    return db.scalars(select(User).order_by(User.name)).all()
