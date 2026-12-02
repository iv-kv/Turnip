import enum
from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, Enum, Float, ForeignKey, String, func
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
    """A deviation reported from the field, with a photo and GPS position."""

    __tablename__ = "deviations"
    __table_args__ = (
        CheckConstraint("latitude BETWEEN -90 AND 90", name="latitude_range"),
        CheckConstraint("longitude BETWEEN -180 AND 180", name="longitude_range"),
        # Location is optional, but latitude and longitude come as a pair.
        CheckConstraint("(latitude IS NULL) = (longitude IS NULL)", name="location_complete"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    title: Mapped[str] = mapped_column(String(200))
    # Path/key of the stored image file. Nullable until photo upload is built.
    photo_path: Mapped[str | None] = mapped_column(String(500))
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
