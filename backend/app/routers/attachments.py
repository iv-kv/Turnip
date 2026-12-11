"""Photos and voice notes on deviations: upload, download and delete.

The files live in S3 storage (see app/storage.py); the attachments table only
records where each file is. Files are never public: every request checks that
the signed-in user may see the deviation, then streams the file through here.
"""
import io
import logging
import re
import tempfile
import uuid
from typing import BinaryIO

from fastapi import APIRouter, Depends, Header, HTTPException, Response, UploadFile, status
from fastapi.responses import StreamingResponse
from PIL import Image, ImageOps, UnidentifiedImageError
from pillow_heif import register_heif_opener
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app import storage
from app.db import get_db
from app.deps import get_current_user
from app.models import Attachment, AttachmentKind, User
from app.routers.deviations import find_visible_deviation, may_change, may_see
from app.schemas import AttachmentRead

logger = logging.getLogger("uvicorn.error")

router = APIRouter(tags=["attachments"])

MAX_FILE_BYTES = 10 * 1024 * 1024  # 10 MB per file
# Whole upload request: the file plus a little room for the multipart wrapping.
# Checked from the Content-Length header before the body is read (see main.py).
MAX_REQUEST_BYTES = MAX_FILE_BYTES + 64 * 1024
MAX_PER_DEVIATION = {AttachmentKind.PHOTO: 5, AttachmentKind.AUDIO: 1}
# A small file can claim huge dimensions and fill the server's memory when decoded
# (a "decompression bomb"), so bigger photos are refused before decoding.
MAX_PHOTO_PIXELS = 50_000_000  # 50 megapixels; phone cameras take at most 48

register_heif_opener()  # lets Pillow open iPhone HEIC/HEIF photos

# Accepted file types: what kind of attachment they are, and the file extension we store.
ALLOWED_TYPES = {
    "image/jpeg": (AttachmentKind.PHOTO, ".jpg"),
    "image/png": (AttachmentKind.PHOTO, ".png"),
    "image/heic": (AttachmentKind.PHOTO, ".heic"),  # iPhone photos
    "image/heif": (AttachmentKind.PHOTO, ".heif"),
    "audio/webm": (AttachmentKind.AUDIO, ".webm"),  # voice notes: Chrome, Android
    "audio/mp4": (AttachmentKind.AUDIO, ".m4a"),    # voice notes: iPhone Safari
    "audio/ogg": (AttachmentKind.AUDIO, ".ogg"),    # voice notes: Firefox
}
# Other names browsers use for the same types.
TYPE_ALIASES = {"image/jpg": "image/jpeg", "audio/x-m4a": "audio/mp4"}

# Brands in the "ftyp" header that mean an HEIC/HEIF image (other ftyp files are MP4 audio).
HEIF_BRANDS = {b"heic", b"heix", b"hevc", b"hevx", b"heim", b"heis", b"mif1", b"msf1", b"heif"}


def content_matches(content_type: str, head: bytes) -> bool:
    """Check the first bytes of the file, so a file can't just claim to be a photo."""
    is_ftyp = head[4:8] == b"ftyp"
    match content_type:
        case "image/jpeg":
            return head.startswith(b"\xff\xd8\xff")
        case "image/png":
            return head.startswith(b"\x89PNG\r\n\x1a\n")
        case "image/heic" | "image/heif":
            return is_ftyp and head[8:12] in HEIF_BRANDS
        case "audio/mp4":
            return is_ftyp and head[8:12] not in HEIF_BRANDS
        case "audio/webm":
            return head.startswith(b"\x1a\x45\xdf\xa3")
        case "audio/ogg":
            return head.startswith(b"OggS")
    return False


# The format Pillow must find in each accepted photo type.
PHOTO_FORMATS = {"image/jpeg": "JPEG", "image/png": "PNG", "image/heic": "HEIF", "image/heif": "HEIF"}
# What the app shows when a photo is refused (frontend/src/report/photoCheck.ts says the same).
PHOTO_TOO_LARGE = "The image is too large (max 10 MB)"
NOT_AN_IMAGE = "This file is not a real image. Choose a JPEG, PNG or HEIC photo."

# Every accepted photo type needs its format here, or uploads of it would crash.
if PHOTO_FORMATS.keys() != {t for t, (kind, _) in ALLOWED_TYPES.items() if kind == AttachmentKind.PHOTO}:
    raise RuntimeError("PHOTO_FORMATS must list exactly the photo types in ALLOWED_TYPES")


def clean_photo(data: BinaryIO, content_type: str) -> tuple[io.BytesIO, str, str]:
    """A fresh copy of the photo, made from its pixels only: no GPS position, camera,
    date, comments or colour profile, and nothing hidden after the image data. The photo
    is turned upright first, because its rotation is metadata too. HEIC becomes JPEG,
    which every browser can show. Returns the new file, its content type and extension.
    """
    try:
        with Image.open(data, formats=[PHOTO_FORMATS[content_type]]) as opened:
            if opened.width * opened.height > MAX_PHOTO_PIXELS:
                raise Image.DecompressionBombError  # same answer as Pillow's own, lower limit
            image = ImageOps.exif_transpose(opened)  # decodes the whole image
        if content_type != "image/png" and image.mode not in ("RGB", "L"):
            image = image.convert("RGB")  # JPEG has no transparency
        # Keep only which colour is see-through (PNG). Everything else goes: EXIF with GPS,
        # XMP, comments, and the colour profile, a free-form block that could hide data.
        image.info = {key: image.info[key] for key in ("transparency",) if key in image.info}
        cleaned = io.BytesIO()
        if content_type == "image/png":
            image.save(cleaned, "PNG")
            new_type, extension = "image/png", ".png"
        else:
            image.save(cleaned, "JPEG", quality=90)
            new_type, extension = "image/jpeg", ".jpg"
    except Image.DecompressionBombError:  # ours above, or Pillow's own for giant images
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="Image is larger than 50 megapixels",
        ) from None
    except (UnidentifiedImageError, OSError, ValueError, SyntaxError):
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE, detail=NOT_AN_IMAGE
        ) from None
    cleaned.seek(0)
    return cleaned, new_type, extension


# A single byte range, e.g. "bytes=0-", "bytes=100-199" or "bytes=-500" (last 500 bytes).
SINGLE_RANGE = re.compile(r"bytes=(\d+-\d*|-\d+)")


@router.post(
    "/api/deviations/{deviation_id}/attachments",
    response_model=AttachmentRead,
    status_code=status.HTTP_201_CREATED,
)
def upload_attachment(
    deviation_id: int,
    file: UploadFile,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Add a photo or voice note to a deviation (multipart form, field name `file`).

    Photos: JPEG, PNG or HEIC/HEIF, at most 5 per deviation. Each photo is stored as a
    fresh copy without metadata (no GPS position); HEIC is stored as JPEG.
    Voice note: WebM, MP4/M4A or Ogg audio, at most 1 per deviation.
    Each file at most 10 MB.
    """
    # "audio/webm;codecs=opus" -> "audio/webm"
    declared = (file.content_type or "").split(";")[0].strip().lower()
    content_type = TYPE_ALIASES.get(declared, declared)
    if content_type not in ALLOWED_TYPES:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail=f"File type not allowed: {declared or 'unknown'}",
        )
    kind, extension = ALLOWED_TYPES[content_type]

    # Copy the upload into a temp file (in memory up to 1 MB), counting the size as we go.
    with tempfile.SpooledTemporaryFile(max_size=1024 * 1024) as data:
        size = 0
        while chunk := file.file.read(1024 * 1024):
            size += len(chunk)
            if size > MAX_FILE_BYTES:
                raise HTTPException(
                    status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                    detail=PHOTO_TOO_LARGE if kind == AttachmentKind.PHOTO else "File is larger than 10 MB",
                )
            data.write(chunk)
        if size == 0:
            raise HTTPException(status_code=400, detail="File is empty")

        data.seek(0)
        if not content_matches(content_type, data.read(16)):
            raise HTTPException(
                status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
                detail=NOT_AN_IMAGE if kind == AttachmentKind.PHOTO else f"File content is not valid {content_type}",
            )
        data.seek(0)

        # Lock the deviation row until commit, so parallel uploads can't exceed the limits.
        deviation = find_visible_deviation(db, user, deviation_id, lock=True, change=True)
        existing = db.scalar(
            select(func.count())
            .select_from(Attachment)
            .where(Attachment.deviation_id == deviation.id, Attachment.kind == kind)
        )
        if existing >= MAX_PER_DEVIATION[kind]:
            limit = MAX_PER_DEVIATION[kind]
            what = "photos" if kind == AttachmentKind.PHOTO else "voice note"
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"This deviation already has the maximum of {limit} {what}",
            )

        # Decoded only now, so people who may not add files can't make the server work.
        upload: BinaryIO = data
        if kind == AttachmentKind.PHOTO:
            upload, content_type, extension = clean_photo(data, content_type)
            size = upload.getbuffer().nbytes

        # Random key: never use the user's filename in storage.
        key = f"deviations/{deviation.id}/{uuid.uuid4().hex}{extension}"
        storage.put_file(key, upload, content_type)

    attachment = Attachment(
        deviation_id=deviation.id,
        kind=kind,
        storage_key=key,
        content_type=content_type,
        size_bytes=size,
    )
    try:
        db.add(attachment)
        db.commit()
    except Exception:
        # Don't leave a file in storage that no row points to.
        db.rollback()
        storage.delete_file(key)
        raise
    db.refresh(attachment)
    return attachment


def find_visible_attachment(
    db: Session, user: User, attachment_id: int, *, change: bool = False
) -> Attachment:
    """The attachment if this user may see its deviation (change=True: may change it),
    else 404."""
    attachment = db.get(Attachment, attachment_id)
    allowed = may_change if change else may_see
    if attachment is None or not allowed(user, attachment.deviation):
        raise HTTPException(status_code=404, detail="Attachment not found")
    return attachment


@router.get(
    "/api/attachments/{attachment_id}/file",
    response_class=StreamingResponse,
    responses={200: {"description": "The file"}, 206: {"description": "Part of the file"}},
)
def download_attachment(
    attachment_id: int,
    range_header: str | None = Header(default=None, alias="Range"),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """The file itself, for <img> and <audio> tags. Supports byte ranges for audio seeking."""
    attachment = find_visible_attachment(db, user, attachment_id)

    byte_range = range_header.strip() if range_header else None
    if byte_range and not SINGLE_RANGE.fullmatch(byte_range):
        byte_range = None  # unsupported (e.g. multiple ranges): send the whole file

    try:
        stored = storage.get_file(attachment.storage_key, byte_range)
    except storage.FileNotFound:
        logger.error("Attachment %s: file missing in storage", attachment.id)
        raise HTTPException(status_code=404, detail="Attachment file not found")
    except storage.InvalidRange:
        raise HTTPException(
            status_code=416,  # Range Not Satisfiable
            detail="Requested range is outside the file",
            headers={"Content-Range": f"bytes */{attachment.size_bytes}"},
        )

    headers = {
        "Content-Length": str(stored.content_length),
        "Accept-Ranges": "bytes",
        "Content-Disposition": "inline",
        "X-Content-Type-Options": "nosniff",   # browser must trust our content type
        "Cache-Control": "private, max-age=86400",  # files never change (new upload = new id)
    }
    if stored.content_range:
        headers["Content-Range"] = stored.content_range

    return StreamingResponse(
        stored.chunks,
        status_code=206 if stored.content_range else 200,
        media_type=attachment.content_type,
        headers=headers,
    )


@router.delete("/api/attachments/{attachment_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_attachment(
    attachment_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Remove a photo or voice note from a deviation (the reporter, or an admin)."""
    attachment = find_visible_attachment(db, user, attachment_id, change=True)
    key = attachment.storage_key

    # Row first: if deleting the file then fails, we only leave an unused file
    # behind, never a row pointing to a missing file.
    db.delete(attachment)
    db.commit()
    try:
        storage.delete_file(key)
    except Exception:
        logger.warning("Attachment %s deleted, but its file %s could not be removed", attachment_id, key)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
