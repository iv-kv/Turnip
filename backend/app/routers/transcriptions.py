import logging
from functools import lru_cache
from io import BytesIO

from faster_whisper import WhisperModel
from fastapi import APIRouter, Depends, HTTPException, UploadFile

from app.deps import get_current_user
from app.models import AttachmentKind
from app.routers.attachments import (
    ALLOWED_TYPES,
    MAX_FILE_BYTES,
    TYPE_ALIASES,
    content_matches,
)

router = APIRouter(tags=["transcriptions"])
logger = logging.getLogger(__name__)


@lru_cache(maxsize=1)
def get_transcription_model() -> WhisperModel:
    return WhisperModel("small", device="cpu", compute_type="int8")


@router.post("/api/transcriptions", dependencies=[Depends(get_current_user)])
def transcribe_voice_note(file: UploadFile):
    declared = (file.content_type or "").split(";")[0].strip().lower()
    content_type = TYPE_ALIASES.get(declared, declared)
    audio_format = ALLOWED_TYPES.get(content_type)

    if audio_format is None or audio_format[0] != AttachmentKind.AUDIO:
        raise HTTPException(status_code=415, detail="Unsupported audio format")

    audio = file.file.read(MAX_FILE_BYTES + 1)
    if not audio:
        raise HTTPException(status_code=400, detail="The recording is empty")
    if len(audio) > MAX_FILE_BYTES:
        raise HTTPException(status_code=413, detail="File is larger than 10 MB")
    if not content_matches(content_type, audio[:16]):
        raise HTTPException(status_code=415, detail="The file is not valid audio")

    try:
        model = get_transcription_model()
        segments, _ = model.transcribe(
            BytesIO(audio),
            beam_size=1,
            vad_filter=True,
        )
        text = " ".join(segment.text.strip() for segment in segments).strip()
    except Exception as exc:
        logger.exception("Voice note transcription failed")
        raise HTTPException(
            status_code=503,
            detail="Could not transcribe the recording. Try again.",
        ) from exc

    if not text:
        raise HTTPException(
            status_code=422,
            detail="No speech was detected in the recording.",
        )

    return {"text": text}