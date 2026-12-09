import enum
import secrets
from datetime import datetime

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    Enum,
    Float,
    ForeignKey,
    Integer,
    String,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base


class Project(Base):
    """A construction project that deviations are reported on."""

    __tablename__ = "projects"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(200), unique=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )

    deviations: Mapped[list["Deviation"]] = relationship(back_populates="project")
    site_spots: Mapped[list["SiteSpot"]] = relationship(
        back_populates="project", order_by="SiteSpot.label"
    )


def new_spot_code() -> str:
    """A URL-safe random token, 22 characters (128 bits): not guessable from other codes."""
    return secrets.token_urlsafe(16)


class SiteSpot(Base):
    """A fixed place on a project site with a QR code on it, e.g. "Block A, 3rd floor".
    Scanning the QR fills in the project and location of a new report."""

    __tablename__ = "site_spots"
    __table_args__ = (
        CheckConstraint("latitude BETWEEN -90 AND 90", name="latitude_range"),
        CheckConstraint("longitude BETWEEN -180 AND 180", name="longitude_range"),
        CheckConstraint("(latitude IS NULL) = (longitude IS NULL)", name="location_complete"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    project_id: Mapped[int] = mapped_column(ForeignKey("projects.id"), index=True)
    # Shown to the engineer and copied into the report's location text.
    label: Mapped[str] = mapped_column(String(200))
    # Random token printed in the QR code. The QR image itself is not stored:
    # it is generated from this code on demand, so it can always be reprinted.
    code: Mapped[str] = mapped_column(String(64), unique=True, default=new_spot_code)
    # Optional GPS point of the spot, copied into the report. Both set or both NULL.
    latitude: Mapped[float | None] = mapped_column(Float)
    longitude: Mapped[float | None] = mapped_column(Float)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )

    project: Mapped[Project] = relationship(back_populates="site_spots")


class UserRole(str, enum.Enum):
    """What a user is allowed to do. Permissions are checked in the API."""

    ENGINEER = "engineer"  # reports deviations from the field
    ADMIN = "admin"        # manages users and projects, handles deviations


class User(Base):
    """Anyone who uses Turnip. The role decides what they can do."""

    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(200))
    email: Mapped[str] = mapped_column(String(320), unique=True)
    # bcrypt hash, never the plain password. NULL = the user cannot log in.
    password_hash: Mapped[str | None] = mapped_column(String(255))
    role: Mapped[UserRole] = mapped_column(
        Enum(
            UserRole,
            name="role",
            native_enum=False,  # stored as VARCHAR: easy to add roles later
            create_constraint=True,
            length=20,
            values_callable=lambda roles: [r.value for r in roles],
        ),
        default=UserRole.ENGINEER,
        server_default=UserRole.ENGINEER.value,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )

    reported_deviations: Mapped[list["Deviation"]] = relationship(
        back_populates="reporter"
    )


class Deviation(Base):
    """A deviation reported from the field, with optional GPS position and attachments."""

    __tablename__ = "deviations"
    __table_args__ = (
        CheckConstraint("latitude BETWEEN -90 AND 90", name="latitude_range"),
        CheckConstraint("longitude BETWEEN -180 AND 180", name="longitude_range"),
        # Location is optional, but latitude and longitude come as a pair.
        CheckConstraint("(latitude IS NULL) = (longitude IS NULL)", name="location_complete"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    title: Mapped[str] = mapped_column(String(200))
    # Optional: what happened, in the reporter's words (or NULL when they sent a voice note).
    description: Mapped[str | None] = mapped_column(String(2000))
    additional_note: Mapped[str | None] = mapped_column(String(2000))
    # Optional: where on site, as text the user typed or picked, e.g. "Building A, 3rd floor".
    # Not the GPS point: that's latitude/longitude below.
    location: Mapped[str | None] = mapped_column(String(200))
    # Optional GPS point in WGS84 decimal degrees (from the browser Geolocation API).
    # Both set or both NULL.
    latitude: Mapped[float | None] = mapped_column(Float)
    longitude: Mapped[float | None] = mapped_column(Float)
    project_id: Mapped[int] = mapped_column(ForeignKey("projects.id"), index=True)
    reporter_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )

    project: Mapped[Project] = relationship(back_populates="deviations")
    reporter: Mapped[User] = relationship(back_populates="reported_deviations")
    # Photos and voice notes, oldest first. Rows are removed with the deviation
    # (ON DELETE CASCADE); the files themselves are deleted via the storage module.
    attachments: Mapped[list["Attachment"]] = relationship(
        back_populates="deviation",
        order_by="Attachment.id",
        passive_deletes=True,
    )


class AttachmentKind(str, enum.Enum):
    """What kind of file an attachment is."""

    PHOTO = "photo"
    AUDIO = "audio"  # a voice note


class Attachment(Base):
    """A photo or voice note on a deviation. The file lives in S3 storage;
    this row only stores where it is and what it is."""

    __tablename__ = "attachments"
    __table_args__ = (
        CheckConstraint("size_bytes > 0", name="size_positive"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    deviation_id: Mapped[int] = mapped_column(
        ForeignKey("deviations.id", ondelete="CASCADE"), index=True
    )
    kind: Mapped[AttachmentKind] = mapped_column(
        Enum(
            AttachmentKind,
            name="kind",
            native_enum=False,  # stored as VARCHAR, like users.role
            create_constraint=True,
            length=10,
            values_callable=lambda kinds: [k.value for k in kinds],
        )
    )
    # Object key in the bucket, e.g. "deviations/12/3f2a...c1.jpg". Never the user's filename.
    storage_key: Mapped[str] = mapped_column(String(500), unique=True)
    content_type: Mapped[str] = mapped_column(String(100))  # e.g. "image/jpeg", "audio/webm"
    size_bytes: Mapped[int] = mapped_column(Integer)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )

    deviation: Mapped[Deviation] = relationship(back_populates="attachments")
