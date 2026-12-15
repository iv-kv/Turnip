"""TEMPORARY PLACEHOLDER for the analysis (AI) of a new case's image or voice note.

Until real analysis exists, it only recognises the demo cases in app/demo/cases.json:
- an image that is exactly one of the sample images in app/demo/files/ (the same file),
- a text (e.g. a voice note transcript) with at least MIN_KEYWORD_HITS of a demo case's
  keywords.
Anything else gets no suggestion (null), so the user fills in the fields themselves.
Replace the inside of these endpoints with the real analysis; the response can stay.
"""
import hashlib
import re
from functools import cache

from fastapi import APIRouter, Depends, HTTPException, UploadFile, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import get_current_user
from app.models import AttachmentKind, Deviation
from app.routers.attachments import ALLOWED_TYPES, MAX_FILE_BYTES, TYPE_ALIASES, content_matches
from app.schemas import SimilarCase, Suggestion, TextAnalysisRequest
from app.seed import DEMO_CASES_FILE, load_demo_cases

router = APIRouter(
    prefix="/api/analysis", tags=["analysis"], dependencies=[Depends(get_current_user)]
)

SAMPLE_IMAGES = DEMO_CASES_FILE.parent / "files"

# A text must mention at least this many keywords of a demo case, so one common word
# (e.g. "slab") doesn't pick a case.
MIN_KEYWORD_HITS = 2


def demo_cases() -> list[dict]:
    return [case for case in load_demo_cases() if case["role"] == "demo"]


@cache
def sample_image_cases() -> dict[str, dict]:
    """SHA-256 of each sample image -> its demo case. Worked out once, at the first request.
    A sample image that is missing is skipped."""
    return {
        hashlib.sha256((SAMPLE_IMAGES / case["image"]).read_bytes()).hexdigest(): case
        for case in demo_cases()
        if case["image"] and (SAMPLE_IMAGES / case["image"]).is_file()
    }


def keyword_hits(case: dict, text: str) -> int:
    """How many of the case's keywords the text mentions, as whole words
    ("void" counts, "avoid" doesn't)."""
    return sum(
        re.search(rf"\b{re.escape(keyword.lower())}\b", text) is not None
        for keyword in case["keywords"]
    )


def similar_cases(db: Session, case: dict) -> list[SimilarCase]:
    """The demo case's similar history cases that are in the database (seeded)."""
    titles = {
        history["source_case"]: history["title"]
        for history in load_demo_cases()
        if history["role"] == "history"
    }
    wanted = [titles[source] for source in case.get("similar_to", []) if source in titles]
    numbers = dict(
        db.execute(
            select(Deviation.title, Deviation.case_number).where(
                Deviation.title.in_(wanted), Deviation.case_number.is_not(None)
            )
        ).all()
    )
    return [
        SimilarCase(case_number=numbers[title], title=title)
        for title in wanted
        if title in numbers
    ]


def to_suggestion(db: Session, case: dict) -> Suggestion:
    return Suggestion(
        title=case["title"],
        category=case["category"],
        source=case["source"],
        discipline=case["discipline"],
        phase=case["phase"],
        probability=case["probability"],
        consequence=case["consequence"],
        regulation=case["regulation"],
        location=case.get("location"),
        cause=case["cause"],
        solution=case["solution"],
        similar_cases=similar_cases(db, case),
    )


@router.post("/image", response_model=Suggestion | None)
def analyse_image(file: UploadFile, db: Session = Depends(get_db)):
    """Suggestions for a new case from its image (multipart form, field name `file`),
    or null when nothing is recognised. JPEG, PNG or HEIC/HEIF, at most 10 MB."""
    declared = (file.content_type or "").split(";")[0].strip().lower()
    content_type = TYPE_ALIASES.get(declared, declared)
    file_type = ALLOWED_TYPES.get(content_type)
    if file_type is None or file_type[0] != AttachmentKind.PHOTO:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE, detail="Unsupported image format"
        )

    image = file.file.read(MAX_FILE_BYTES + 1)
    if not image:
        raise HTTPException(status_code=400, detail="The image is empty")
    if len(image) > MAX_FILE_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="File is larger than 10 MB",
        )
    if not content_matches(content_type, image[:16]):
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE, detail="The file is not a valid image"
        )

    case = sample_image_cases().get(hashlib.sha256(image).hexdigest())
    return to_suggestion(db, case) if case else None


@router.post("/text", response_model=Suggestion | None)
def analyse_text(body: TextAnalysisRequest, db: Session = Depends(get_db)):
    """Suggestions for a new case from what the reporter said (e.g. the voice note
    transcript), or null when nothing is recognised. The case with the most keyword
    hits wins; on a tie, the first in cases.json."""
    text = body.text.lower()
    best, best_hits = None, 0
    for case in demo_cases():
        hits = keyword_hits(case, text)
        if hits > best_hits:
            best, best_hits = case, hits
    return to_suggestion(db, best) if best and best_hits >= MIN_KEYWORD_HITS else None
