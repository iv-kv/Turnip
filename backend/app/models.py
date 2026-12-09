import enum
import secrets
from datetime import date, datetime

from sqlalchemy import (
    CheckConstraint,
    Date,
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
        back_populates="reporter", foreign_keys="Deviation.reporter_id"
    )


def string_enum(enum_class: type[enum.Enum], name: str, length: int) -> Enum:
    """An enum column stored as VARCHAR with a CHECK constraint, like users.role.
    The database stores the enum's values (e.g. "own_observation"), not its names."""
    return Enum(
        enum_class,
        name=name,
        native_enum=False,
        create_constraint=True,
        length=length,
        values_callable=lambda members: [m.value for m in members],
    )


# Choices in the desktop register (voice and image flow). The values are the codes
# the API sends and receives; the frontend shows its own labels for them.


class ReportSource(str, enum.Enum):
    """Where the deviation came from."""

    OWN_OBSERVATION = "own_observation"
    LETTER_OR_EMAIL = "letter_or_email"
    COLLEAGUE = "colleague"
    CLIENT = "client"
    AUDIT = "audit"
    OTHER = "other"


class ReportCategory(str, enum.Enum):
    """What kind of issue it is. Design deviations get discipline and phase; the other
    categories get "involved" instead."""

    DESIGN = "design"
    PROCESS = "process"        # process / communication
    COMMERCIAL = "commercial"
    IT = "it"                  # IT / tools
    HSE = "hse"                # HSE / conduct


class Discipline(str, enum.Enum):
    """The engineering discipline the deviation belongs to (codes from the Turnip intro)."""

    ARK = "ARK"
    RIB = "RIB"
    RIV = "RIV"
    RIE = "RIE"
    RIBR = "RIBr"
    RIAKU = "RIAku"
    RIG = "RIG"
    OTHER = "other"


class DesignPhase(str, enum.Enum):
    CONCEPT = "concept"
    PRELIMINARY_DESIGN = "preliminary_design"
    DETAILED_DESIGN = "detailed_design"
    CONSTRUCTION = "construction"


class CauseCategory(str, enum.Enum):
    """Closed list of root causes, so causes can be compared across projects."""

    COORDINATION = "coordination"  # missing coordination between disciplines
    REGULATION = "regulation"      # regulation misinterpreted
    INPUT_DATA = "input_data"      # wrong or outdated input data
    MODELLING = "modelling"        # modelling or drawing error
    OTHER = "other"                # described in cause_note


class CaseStatus(str, enum.Enum):
    """Where a case is in its lifecycle: reported, sent to someone, fixed, closed."""

    UNRESOLVED = "unresolved"
    ASSIGNED = "assigned"
    FIXED = "fixed"
    CLOSED = "closed"


class ActionStatus(str, enum.Enum):
    NOT_STARTED = "not_started"
    IN_PROGRESS = "in_progress"
    DONE = "done"


class Deviation(Base):
    """A reported deviation. Legacy reports from the phone flow have a GPS position;
    cases from the desktop register have a case number, risk, cause and actions."""

    __tablename__ = "deviations"
    __table_args__ = (
        CheckConstraint("latitude BETWEEN -90 AND 90", name="latitude_range"),
        CheckConstraint("longitude BETWEEN -180 AND 180", name="longitude_range"),
        # Location is optional, but latitude and longitude come as a pair.
        CheckConstraint("(latitude IS NULL) = (longitude IS NULL)", name="location_complete"),
        # Risk matrix: 1 = low, 2 = medium, 3 = high. Both set or both NULL.
        CheckConstraint("probability BETWEEN 1 AND 3", name="probability_range"),
        CheckConstraint("consequence BETWEEN 1 AND 3", name="consequence_range"),
        CheckConstraint("(probability IS NULL) = (consequence IS NULL)", name="risk_complete"),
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

    # --- Desktop register. All optional, so legacy reports stay valid. ---
    # e.g. "AVV-2026-0042": set by the API when the case is created, counts up per year.
    case_number: Mapped[str | None] = mapped_column(String(20), unique=True)
    status: Mapped[CaseStatus] = mapped_column(
        string_enum(CaseStatus, "status", 20),
        default=CaseStatus.UNRESOLVED,
        server_default=CaseStatus.UNRESOLVED.value,
    )
    source: Mapped[ReportSource | None] = mapped_column(string_enum(ReportSource, "source", 20))
    category: Mapped[ReportCategory | None] = mapped_column(
        string_enum(ReportCategory, "category", 20)
    )
    # Who or what is involved, for categories other than design, e.g. "Revit licence server".
    involved: Mapped[str | None] = mapped_column(String(200))
    # When the deviation happened or was found (created_at is when it was reported).
    occurred_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    discipline: Mapped[Discipline | None] = mapped_column(
        string_enum(Discipline, "discipline", 10)
    )
    phase: Mapped[DesignPhase | None] = mapped_column(string_enum(DesignPhase, "phase", 20))
    probability: Mapped[int | None] = mapped_column(Integer)
    consequence: Mapped[int | None] = mapped_column(Integer)
    # Free text, e.g. "TEK17 § 12-2".
    regulation: Mapped[str | None] = mapped_column(String(200))
    # NULL = cause not known yet.
    cause_category: Mapped[CauseCategory | None] = mapped_column(
        string_enum(CauseCategory, "cause_category", 20)
    )
    cause_note: Mapped[str | None] = mapped_column(String(500))  # the cause, when "other"
    solution: Mapped[str | None] = mapped_column(String(500))
    # The person responsible for fixing it. SET NULL keeps the case if the user is deleted.
    case_officer_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), index=True
    )

    project: Mapped[Project] = relationship(back_populates="deviations")
    reporter: Mapped[User] = relationship(
        back_populates="reported_deviations", foreign_keys=[reporter_id]
    )
    case_officer: Mapped[User | None] = relationship(foreign_keys=[case_officer_id])
    # Follow-up actions in the order they were added. Removed with the deviation.
    actions: Mapped[list["DeviationAction"]] = relationship(
        back_populates="deviation",
        order_by="DeviationAction.id",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )
    # Photos and voice notes, oldest first. Rows are removed with the deviation
    # (ON DELETE CASCADE); the files themselves are deleted via the storage module.
    attachments: Mapped[list["Attachment"]] = relationship(
        back_populates="deviation",
        order_by="Attachment.id",
        passive_deletes=True,
    )


class DeviationAction(Base):
    """A follow-up action on a case: what to do, who does it and by when."""

    __tablename__ = "deviation_actions"

    id: Mapped[int] = mapped_column(primary_key=True)
    deviation_id: Mapped[int] = mapped_column(
        ForeignKey("deviations.id", ondelete="CASCADE"), index=True
    )
    description: Mapped[str] = mapped_column(String(500))
    owner_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), index=True
    )
    deadline: Mapped[date | None] = mapped_column(Date)
    status: Mapped[ActionStatus] = mapped_column(
        string_enum(ActionStatus, "status", 20),
        default=ActionStatus.NOT_STARTED,
        server_default=ActionStatus.NOT_STARTED.value,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )

    deviation: Mapped[Deviation] = relationship(back_populates="actions")
    owner: Mapped[User | None] = relationship()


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
