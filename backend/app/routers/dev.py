"""Development-only endpoints. Only registered when SEED_DEMO_DATA=true."""
from html import escape

from fastapi import APIRouter, Depends, Request
from fastapi.responses import HTMLResponse
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.db import get_db
from app.models import Project, SiteSpot
from app.qr import qr_svg, scan_url
from app.seed import (
    DEMO_DEVIATIONS,
    DEMO_PROJECTS,
    DEMO_USERS,
    seed_demo_data,
    seed_demo_site_spots,
)

router = APIRouter(prefix="/api/dev", tags=["dev"])


@router.post("/seed")
def seed(db: Session = Depends(get_db)):
    """Fill an empty database with demo data. Also adds demo QR spots if there are none."""
    if seed_demo_data(db):
        return {
            "seeded": True,
            "projects": len(DEMO_PROJECTS),
            "users": len(DEMO_USERS),
            "deviations": len(DEMO_DEVIATIONS),
            "site_spots": seed_demo_site_spots(db),
        }
    if spots := seed_demo_site_spots(db):
        return {"seeded": True, "site_spots": spots}
    return {"seeded": False, "detail": "Database already has data, nothing added"}


@router.get("/qr-codes", response_class=HTMLResponse)
def qr_codes(request: Request, db: Session = Depends(get_db)):
    """A page with every spot's QR code, to print or to show on a phone and
    scan with the laptop camera. No sign-in, so it's dev-only."""
    spots = db.scalars(
        select(SiteSpot)
        .join(SiteSpot.project)
        .options(joinedload(SiteSpot.project))
        .order_by(Project.name, SiteSpot.label)
    ).all()

    def card(spot: SiteSpot) -> str:
        url = scan_url(request, spot.code)
        return f"""<figure>
  {qr_svg(url, fixed_size=False)}
  <figcaption><strong>{escape(spot.project.name)}</strong>{escape(spot.label)}
    <a class="link" href="{escape(url)}">{escape(url)}</a></figcaption>
</figure>"""

    cards = "".join(card(spot) for spot in spots)
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Turnip QR codes (dev)</title>
<style>
  body {{ font-family: system-ui, sans-serif; margin: 1.5rem; color: #1f2a24; }}
  main {{ display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 340px), 1fr)); gap: 1.5rem; }}
  figure {{ margin: 0; padding: 1rem; border: 1px solid #ccd5cf; border-radius: 12px;
           text-align: center; break-inside: avoid; }}
  /* Big codes: a laptop webcam needs about 4 pixels per QR square to read them. */
  svg {{ display: block; width: 100%; max-width: 360px; margin: 0 auto; }}
  figcaption strong {{ display: block; }}
  /* The link the code holds: to check it, or to tap it on the phone itself. */
  .link {{ display: block; margin-top: .5rem; font-size: .75rem; color: #4e5b53;
          overflow-wrap: anywhere; }}
</style>
</head>
<body>
<h1>Turnip QR codes</h1>
<p>Development only. Scan one with “Scan QR code” in the app, or with the phone’s camera app.</p>
<main>{cards or "<p>No site spots yet.</p>"}</main>
</body>
</html>"""
