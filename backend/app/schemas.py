"""Pydantic schemas: the shape of data the API sends and receives."""
from datetime import datetime

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    computed_field,
    field_validator,
    model_validator,
)

from app.models import AttachmentKind, UserRole


class ProjectRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)  # build from ORM objects

    id: int
    name: str
    created_at: datetime


class SiteSpotRead(BaseModel):
    """A QR spot on site: what a scan fills into a new report."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    label: str
    latitude: float | None
    longitude: float | None
    project: ProjectRead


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
    # Optional text fields. Blank ("" or only spaces) is stored as null.
    description: str | None = Field(default=None, max_length=2000)
    additional_note: str | None = Field(default=None, max_length=2000)
    location: str | None = Field(default=None, max_length=200)  # e.g. "Building A, 3rd floor"
    # Optional GPS point: send both or neither.
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    project_id: int

    @field_validator("title")
    @classmethod
    def title_not_blank(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Title must not be blank")
        return value

    @field_validator("description", "additional_note", "location")
    @classmethod
    def blank_to_none(cls, value: str | None) -> str | None:
        if value is None:
            return None
        return value.strip() or None

    @model_validator(mode="after")
    def location_is_complete(self):
        if (self.latitude is None) != (self.longitude is None):
            raise ValueError("Send both latitude and longitude, or neither")
        return self


class AttachmentRead(BaseModel):
    """A photo or voice note. Fetch the file itself from `url`."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    deviation_id: int
    kind: AttachmentKind
    content_type: str
    size_bytes: int
    created_at: datetime

    @computed_field
    @property
    def url(self) -> str:
        return f"/api/attachments/{self.id}/file"


class DeviationRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    description: str | None
    additional_note: str | None = None
    location: str | None
    latitude: float | None
    longitude: float | None
    project_id: int
    reporter_id: int
    created_at: datetime
    attachments: list[AttachmentRead]


class LoginRequest(BaseModel):
    email: str = Field(min_length=1, max_length=320)
    password: str = Field(min_length=1, max_length=72)  # bcrypt uses max 72 bytes
