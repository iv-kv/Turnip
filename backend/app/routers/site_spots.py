from fastapi import APIRouter, Depends, HTTPException, Request, Response
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.db import get_db
from app.deps import get_current_user, require_admin
from app.models import SiteSpot
from app.qr import qr_svg, scan_url
from app.schemas import SiteSpotRead

router = APIRouter(prefix="/api/site-spots", tags=["site spots"])


def find_spot(code: str, db: Session) -> SiteSpot:
    """The spot with this QR code, or 404."""
    spot = db.scalar(
        select(SiteSpot).options(joinedload(SiteSpot.project)).where(SiteSpot.code == code)
    )
    if spot is None:
        raise HTTPException(status_code=404, detail="Unknown QR code")
    return spot


@router.get(
    "/{code}",
    response_model=SiteSpotRead,
    dependencies=[Depends(get_current_user)],
)
def get_spot(code: str, db: Session = Depends(get_db)):
    """Look up a scanned QR code: its project, label and GPS point."""
    return find_spot(code, db)


@router.get(
    "/{code}/qr.svg",
    response_class=Response,
    responses={200: {"content": {"image/svg+xml": {}}, "description": "The QR code"}},
    dependencies=[Depends(require_admin)],
)
def get_spot_qr(code: str, request: Request, db: Session = Depends(get_db)):
    """The spot's QR code as an SVG image, for printing. Admins only."""
    spot = find_spot(code, db)
    return Response(qr_svg(scan_url(request, spot.code)), media_type="image/svg+xml")
