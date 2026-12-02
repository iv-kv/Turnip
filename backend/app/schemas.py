"""Pydantic schemas: the shape of data the API sends and receives."""
from datetime import datetime

from pydantic import BaseModel, ConfigDict

from app.models import UserRole


class ProjectRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)  # build from ORM objects

    id: int
    name: str
    created_at: datetime


class UserRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    email: str
    role: UserRole
    created_at: datetime
