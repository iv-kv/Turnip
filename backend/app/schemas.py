"""Pydantic schemas: the shape of data the API sends and receives."""
from datetime import date, datetime

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    computed_field,
    field_validator,
    model_validator,
)

from app.models import (
    ActionStatus,
    AttachmentKind,
    CaseStatus,
    CauseCategory,
    DesignPhase,
    Discipline,
    ReportCategory,
    ReportSource,
    UserRole,
)


def strip_or_none(value: str | None) -> str | None:
    """Blank text ("" or only spaces) becomes None; other text is trimmed."""
    if value is None:
        return None
    return value.strip() or None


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


class PersonRead(BaseModel):
    """A colleague to pick as case officer or action owner. No email: anyone signed in sees it."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str


class ActionCreate(BaseModel):
    """A follow-up action sent with a new case."""

    description: str = Field(min_length=1, max_length=500)
    owner_id: int | None = None
    deadline: date | None = None
    status: ActionStatus = ActionStatus.NOT_STARTED

    @field_validator("description")
    @classmethod
    def description_not_blank(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Description must not be blank")
        return value


class ActionRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    description: str
    owner: PersonRead | None
    deadline: date | None
    status: ActionStatus


class DeviationCreate(BaseModel):
    """What the client sends to report a new deviation.

    The legacy phone flow sends title, project and the location fields. The desktop
    register (voice and image flow) also sends the register fields below them.
    """

    title: str = Field(min_length=1, max_length=200)
    # Optional text fields. Blank ("" or only spaces) is stored as null.
    description: str | None = Field(default=None, max_length=2000)
    additional_note: str | None = Field(default=None, max_length=2000)
    location: str | None = Field(default=None, max_length=200)  # e.g. "Building A, 3rd floor"
    # Optional GPS point: send both or neither.
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    project_id: int

    # Desktop register. The case number and status are set by the API.
    source: ReportSource | None = None
    category: ReportCategory | None = None
    involved: str | None = Field(default=None, max_length=200)
    occurred_at: datetime | None = None  # with a timezone, e.g. "2026-12-09T13:05:00Z"
    discipline: Discipline | None = None
    phase: DesignPhase | None = None
    # Risk matrix, 1 = low, 2 = medium, 3 = high: send both or neither.
    probability: int | None = Field(default=None, ge=1, le=3)
    consequence: int | None = Field(default=None, ge=1, le=3)
    regulation: str | None = Field(default=None, max_length=200)
    cause_category: CauseCategory | None = None  # None = not known yet
    cause_note: str | None = Field(default=None, max_length=500)
    solution: str | None = Field(default=None, max_length=500)
    case_officer_id: int | None = None
    actions: list[ActionCreate] = Field(default_factory=list, max_length=20)

    @field_validator("title")
    @classmethod
    def title_not_blank(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Title must not be blank")
        return value

    @field_validator(
        "description",
        "additional_note",
        "location",
        "involved",
        "regulation",
        "cause_note",
        "solution",
    )
    @classmethod
    def blank_to_none(cls, value: str | None) -> str | None:
        return strip_or_none(value)

    @field_validator("occurred_at")
    @classmethod
    def occurred_at_has_timezone(cls, value: datetime | None) -> datetime | None:
        if value is not None and value.tzinfo is None:
            raise ValueError("occurred_at needs a timezone, e.g. a trailing Z")
        return value

    @model_validator(mode="after")
    def location_is_complete(self):
        if (self.latitude is None) != (self.longitude is None):
            raise ValueError("Send both latitude and longitude, or neither")
        return self

    @model_validator(mode="after")
    def risk_is_complete(self):
        if (self.probability is None) != (self.consequence is None):
            raise ValueError("Send both probability and consequence, or neither")
        return self

    @model_validator(mode="after")
    def other_cause_is_described(self):
        if self.cause_category == CauseCategory.OTHER and self.cause_note is None:
            raise ValueError("Describe the cause in cause_note when cause_category is other")
        return self


class DeviationUpdate(BaseModel):
    """What PATCH /api/deviations/{id} may change. Leave a field out to keep it;
    send "" or null as solution to remove it.

    case_officer_id: admins only. null removes the case officer."""

    model_config = ConfigDict(extra="forbid")

    solution: str | None = Field(default=None, max_length=500)
    status: CaseStatus | None = None
    case_officer_id: int | None = None

    @field_validator("solution")
    @classmethod
    def blank_to_none(cls, value: str | None) -> str | None:
        return strip_or_none(value)

    @field_validator("status")
    @classmethod
    def status_not_null(cls, value: CaseStatus | None) -> CaseStatus:
        if value is None:
            raise ValueError("status can't be null; leave it out to keep it")
        return value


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

    # Desktop register. Legacy reports have no case number and None in the rest.
    case_number: str | None
    status: CaseStatus
    source: ReportSource | None
    category: ReportCategory | None
    involved: str | None
    occurred_at: datetime | None
    discipline: Discipline | None
    phase: DesignPhase | None
    probability: int | None
    consequence: int | None
    regulation: str | None
    cause_category: CauseCategory | None
    cause_note: str | None
    solution: str | None
    case_officer: PersonRead | None
    actions: list[ActionRead]


class SimilarCase(BaseModel):
    """A past case from the knowledge bank that looks like the new one."""

    case_number: str
    title: str


class Suggestion(BaseModel):
    """What the analysis of an image or voice note suggests for a new case.
    The user sees each value as "Suggested" and can change it."""

    title: str
    category: ReportCategory
    source: ReportSource | None
    discipline: Discipline | None
    phase: DesignPhase | None
    probability: int | None
    consequence: int | None
    regulation: str | None
    # Where on site, in words, e.g. "Level 4, door opening in ARK wall".
    location: str | None = None
    cause: str | None
    solution: str | None
    similar_cases: list[SimilarCase]


class TextAnalysisRequest(BaseModel):
    """What the reporter said, e.g. the transcript of their voice note."""

    text: str = Field(min_length=1, max_length=10_000)


class LoginRequest(BaseModel):
    email: str = Field(min_length=1, max_length=320)
    password: str = Field(min_length=1, max_length=72)  # bcrypt uses max 72 bytes
