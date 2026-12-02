from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import get_current_user
from app.models import Project
from app.schemas import ProjectRead

# Every endpoint here needs a signed-in user.
router = APIRouter(
    prefix="/api/projects", tags=["projects"], dependencies=[Depends(get_current_user)]
)


@router.get("", response_model=list[ProjectRead])
def list_projects(db: Session = Depends(get_db)):
    """All projects, sorted by name."""
    return db.scalars(select(Project).order_by(Project.name)).all()


@router.get("/{project_id}", response_model=ProjectRead)
def get_project(project_id: int, db: Session = Depends(get_db)):
    """One project by id, or 404 if it doesn't exist."""
    project = db.get(Project, project_id)
    if project is None:
        raise HTTPException(status_code=404, detail="Project not found")
    return project
