from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import Integer, cast, func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.db import get_db
from app.deps import get_current_user
from app.models import Deviation, DeviationAction, Project, User, UserRole
from app.schemas import DeviationCreate, DeviationRead, DeviationUpdate

router = APIRouter(prefix="/api/deviations", tags=["deviations"])

# Loads everything DeviationRead shows in a few extra queries, not one per deviation.
FULL_DEVIATION = (
    selectinload(Deviation.attachments),
    selectinload(Deviation.case_officer),
    selectinload(Deviation.actions).selectinload(DeviationAction.owner),
)

# Any fixed number: the key of the Postgres lock that hands out case numbers.
CASE_NUMBER_LOCK = 20261207


def next_case_number(db: Session) -> str:
    """The next free case number for this year: AVV-2026-0001, AVV-2026-0002, ...

    Holds a lock until the transaction ends, so two cases created at the same
    time can't get the same number.
    """
    db.execute(select(func.pg_advisory_xact_lock(CASE_NUMBER_LOCK)))
    prefix = f"AVV-{datetime.now(timezone.utc).year}-"
    # Compare as numbers, so AVV-2026-10000 comes after AVV-2026-9999.
    last = db.scalar(
        select(func.max(cast(func.substr(Deviation.case_number, len(prefix) + 1), Integer)))
        .where(Deviation.case_number.startswith(prefix))
    )
    return f"{prefix}{(last or 0) + 1:04d}"


@router.post("", response_model=DeviationRead, status_code=status.HTTP_201_CREATED)
def create_deviation(
    data: DeviationCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Report a new deviation as the signed-in user. It gets a case number and
    starts as unresolved.

    Add photos and a voice note afterwards with POST /api/deviations/{id}/attachments.
    """
    if db.get(Project, data.project_id) is None:
        raise HTTPException(status_code=404, detail="Project not found")

    # The case officer and action owners must be existing users.
    people_ids = {data.case_officer_id, *(action.owner_id for action in data.actions)}
    people_ids.discard(None)
    if people_ids:
        found = set(db.scalars(select(User.id).where(User.id.in_(people_ids))))
        if found != people_ids:
            raise HTTPException(status_code=404, detail="User not found")

    deviation = Deviation(
        **data.model_dump(exclude={"actions"}),
        reporter_id=user.id,
        case_number=next_case_number(db),
        actions=[DeviationAction(**action.model_dump()) for action in data.actions],
    )
    db.add(deviation)
    db.commit()
    return load_deviation(db, deviation.id)


def load_deviation(db: Session, deviation_id: int) -> Deviation | None:
    """One deviation with everything DeviationRead shows, or None."""
    return db.scalars(
        select(Deviation).options(*FULL_DEVIATION).where(Deviation.id == deviation_id)
    ).first()


@router.get("", response_model=list[DeviationRead])
def list_deviations(
    project_id: int | None = None,
    reporter_id: int | None = None,
    case_officer_id: int | None = None,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Deviations, newest first. Filter with ?project_id=1, ?reporter_id=2 and/or
    ?case_officer_id=3.

    Engineers only see cases they reported or are case officer for; admins see all.
    """
    query = (
        select(Deviation)
        .options(*FULL_DEVIATION)
        .order_by(Deviation.created_at.desc(), Deviation.id.desc())
    )
    if user.role != UserRole.ADMIN:
        query = query.where(
            or_(Deviation.reporter_id == user.id, Deviation.case_officer_id == user.id)
        )
    if project_id is not None:
        query = query.where(Deviation.project_id == project_id)
    if reporter_id is not None:
        query = query.where(Deviation.reporter_id == reporter_id)
    if case_officer_id is not None:
        query = query.where(Deviation.case_officer_id == case_officer_id)
    return db.scalars(query).all()


@router.get("/{deviation_id}", response_model=DeviationRead)
def get_deviation(
    deviation_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """One deviation by id. 404 if it doesn't exist or the user may not see it."""
    return find_visible_deviation(db, user, deviation_id)


@router.patch("/{deviation_id}", response_model=DeviationRead)
def update_deviation(
    deviation_id: int,
    data: DeviationUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Change the solution, status and/or case officer of a case. Only the fields sent
    are changed.

    Allowed for the reporter, the case officer and admins; 404 for anyone else.
    Only admins may change the case officer (403 for others); 404 if that user doesn't exist.
    """
    deviation = find_visible_deviation(db, user, deviation_id, lock=True)
    changes = data.model_dump(exclude_unset=True)
    if "case_officer_id" in changes:
        if user.role != UserRole.ADMIN:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only admins can change the case officer",
            )
        officer_id = changes["case_officer_id"]
        if officer_id is not None and db.get(User, officer_id) is None:
            raise HTTPException(status_code=404, detail="User not found")
    for field, value in changes.items():
        setattr(deviation, field, value)
    db.commit()
    return load_deviation(db, deviation.id)


def may_see(user: User, deviation: Deviation) -> bool:
    """Admins see every case; engineers the ones they reported or are case officer for."""
    return user.role == UserRole.ADMIN or user.id in (
        deviation.reporter_id,
        deviation.case_officer_id,
    )


def may_change(user: User, deviation: Deviation) -> bool:
    """Only the reporter (or an admin) adds or removes attachments."""
    return user.role == UserRole.ADMIN or deviation.reporter_id == user.id


def find_visible_deviation(
    db: Session, user: User, deviation_id: int, *, lock: bool = False, change: bool = False
) -> Deviation:
    """The deviation if this user may see it (change=True: may change it), else 404.
    Also used by the attachments endpoints.

    lock=True holds a row lock until commit, so two uploads at the same time
    can't both slip past the per-deviation attachment limits.
    """
    query = select(Deviation).where(Deviation.id == deviation_id)
    if lock:
        query = query.with_for_update()
    deviation = db.scalars(query).first()
    # Same 404 for "not yours" as for "doesn't exist": don't reveal other users' ids.
    allowed = may_change if change else may_see
    if deviation is None or not allowed(user, deviation):
        raise HTTPException(status_code=404, detail="Deviation not found")
    return deviation
