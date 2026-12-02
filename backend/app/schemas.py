"""Pydantic schemas: the shape of data the API sends and receives."""
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator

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


class DeviationCreate(BaseModel):
    """What the client sends to report a new deviation."""

    title: str = Field(min_length=1, max_length=200)
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    project_id: int

    @field_validator("title")
    @classmethod
    def title_not_blank(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Title must not be blank")
        return value


class DeviationRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    photo_path: str | None
    latitude: float
    longitude: float
    project_id: int
    reporter_id: int
    created_at: datetime


class LoginRequest(BaseModel):
    email: str = Field(min_length=1, max_length=320)
    password: str = Field(min_length=1, max_length=72)  # bcrypt uses max 72 bytes


class LoginResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserRead
