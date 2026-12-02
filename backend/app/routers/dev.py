"""Development-only endpoints. Only registered when SEED_DEMO_DATA=true."""
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.db import get_db
from app.seed import DEMO_PROJECTS, DEMO_USERS, seed_demo_data

router = APIRouter(prefix="/api/dev", tags=["dev"])


@router.post("/seed")
def seed(db: Session = Depends(get_db)):
    """Fill an empty database with demo projects and users. Does nothing if data exists."""
    if seed_demo_data(db):
        return {
            "seeded": True,
            "projects": len(DEMO_PROJECTS),
            "users": len(DEMO_USERS),
        }
    return {"seeded": False, "detail": "Database already has data, nothing added"}
