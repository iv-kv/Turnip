from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import Deviation, Project, User
from app.schemas import DeviationCreate, DeviationRead

router = APIRouter(prefix="/api/deviations", tags=["deviations"])


@router.post("", response_model=DeviationRead, status_code=status.HTTP_201_CREATED)
def create_deviation(data: DeviationCreate, db: Session = Depends(get_db)):
    """Report a new deviation. Photo upload comes later."""
    if db.get(Project, data.project_id) is None:
        raise HTTPException(status_code=404, detail="Project not found")
    if db.get(User, data.reporter_id) is None:
        raise HTTPException(status_code=404, detail="Reporter not found")

    deviation = Deviation(**data.model_dump())
    db.add(deviation)
    db.commit()
    db.refresh(deviation)  # load id and created_at set by the database
    return deviation


@router.get("", response_model=list[DeviationRead])
def list_deviations(
    project_id: int | None = None,
    reporter_id: int | None = None,
    db: Session = Depends(get_db),
):
    """All deviations, newest first. Filter with ?project_id=1 and/or ?reporter_id=2."""
    query = select(Deviation).order_by(Deviation.created_at.desc(), Deviation.id.desc())
    if project_id is not None:
        query = query.where(Deviation.project_id == project_id)
    if reporter_id is not None:
        query = query.where(Deviation.reporter_id == reporter_id)
    return db.scalars(query).all()


@router.get("/{deviation_id}", response_model=DeviationRead)
def get_deviation(deviation_id: int, db: Session = Depends(get_db)):
    """One deviation by id, or 404 if it doesn't exist."""
    deviation = db.get(Deviation, deviation_id)
    if deviation is None:
        raise HTTPException(status_code=404, detail="Deviation not found")
    return deviation
