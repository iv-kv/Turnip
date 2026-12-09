import logging
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, Request
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.orm import Session

from app import storage
from app.config import settings
from app.db import SessionLocal, get_db
from app.routers import (
    analysis,
    attachments,
    auth,
    dev,
    deviations,
    people,
    projects,
    site_spots,
    transcriptions,
    users,
)
from app.seed import (
    seed_demo_cases,
    seed_demo_data,
    seed_demo_site_spots,
    seed_missing_demo_users,
)

logger = logging.getLogger("uvicorn.error")


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Runs once when the app starts (code before yield)."""
    storage.ensure_bucket()

    if settings.seed_demo_data:
        with SessionLocal() as db:
            if seed_demo_data(db):
                logger.info("Seeded demo data into empty database")
            else:
                logger.info("Database not empty, skipping demo data")
            if spots := seed_demo_site_spots(db):
                logger.info("Seeded %d demo site spots", spots)
            if added := seed_missing_demo_users(db):
                logger.info("Seeded %d new demo users", added)
            if cases := seed_demo_cases(db):
                logger.info("Seeded %d demo history cases", cases)
    yield


app = FastAPI(title="Turnip API", version="0.1.0", lifespan=lifespan)

app.include_router(auth.router)
app.include_router(projects.router)
app.include_router(users.router)
app.include_router(people.router)
app.include_router(deviations.router)
app.include_router(attachments.router)
app.include_router(site_spots.router)
app.include_router(transcriptions.router)
app.include_router(analysis.router)
if settings.seed_demo_data:
    app.include_router(dev.router)


@app.middleware("http")
async def limit_upload_size(request: Request, call_next):
    """Turn away too-big uploads from the Content-Length header, before the
    body is read: otherwise the server would first receive the whole file."""
    if request.method == "POST" and (
        request.url.path.endswith("/attachments")
        or request.url.path in ("/api/transcriptions", "/api/analysis/image")
    ):
        length = request.headers.get("content-length")
        if length is None or not length.isdigit():
            return JSONResponse({"detail": "Content-Length header required"}, status_code=411)
        if int(length) > attachments.MAX_REQUEST_BYTES:
            return JSONResponse({"detail": "File is larger than 10 MB"}, status_code=413)
    return await call_next(request)


@app.get("/api/health")
def health(db: Session = Depends(get_db)):
    """Checks that the API is running and can reach the database and file storage."""
    db.execute(text("SELECT 1"))
    storage.check()
    return {"status": "ok", "database": "ok", "storage": "ok"}