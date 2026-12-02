from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import get_current_user
from app.models import Deviation, Project, User, UserRole
from app.schemas import DeviationCreate, DeviationRead

router = APIRouter(prefix="/api/deviations", tags=["deviations"])


@router.post("", response_model=DeviationRead, status_code=status.HTTP_201_CREATED)
def create_deviation(
    data: DeviationCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Report a new deviation as the signed-in user. Photo upload comes later."""
    if db.get(Project, data.project_id) is None:
        raise HTTPException(status_code=404, detail="Project not found")

    deviation = Deviation(**data.model_dump(), reporter_id=user.id)
    db.add(deviation)
    db.commit()
    db.refresh(deviation)  # load id and created_at set by the database
    return deviation


@router.get("", response_model=list[DeviationRead])
def list_deviations(
    project_id: int | None = None,
    reporter_id: int | None = None,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Deviations, newest first. Filter with ?project_id=1 and/or ?reporter_id=2.

    Engineers only ever see their own reports; admins see everyone's.
    """
    if user.role != UserRole.ADMIN:
        reporter_id = user.id

    query = select(Deviation).order_by(Deviation.created_at.desc(), Deviation.id.desc())
    if project_id is not None:
        query = query.where(Deviation.project_id == project_id)
    if reporter_id is not None:
        query = query.where(Deviation.reporter_id == reporter_id)
    return db.scalars(query).all()


@router.get("/{deviation_id}", response_model=DeviationRead)
def get_deviation(
    deviation_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """One deviation by id. 404 if it doesn't exist or isn't yours (engineers)."""
    deviation = db.get(Deviation, deviation_id)
    # Same 404 for "not yours" as for "doesn't exist": don't reveal other users' ids.
    if deviation is None or (
        user.role != UserRole.ADMIN and deviation.reporter_id != user.id
    ):
        raise HTTPException(status_code=404, detail="Deviation not found")
    return deviation
