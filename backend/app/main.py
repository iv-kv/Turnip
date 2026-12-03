import logging
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI
from sqlalchemy import text
from sqlalchemy.orm import Session

from app import storage
from app.config import settings
from app.db import SessionLocal, get_db
from app.routers import auth, dev, deviations, projects, users
from app.seed import seed_demo_data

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
    yield


app = FastAPI(title="Turnip API", version="0.1.0", lifespan=lifespan)

app.include_router(auth.router)
app.include_router(projects.router)
app.include_router(users.router)
app.include_router(deviations.router)
if settings.seed_demo_data:
    app.include_router(dev.router)


@app.get("/api/health")
def health(db: Session = Depends(get_db)):
    """Checks that the API is running and can reach the database and file storage."""
    db.execute(text("SELECT 1"))
    storage.check()
    return {"status": "ok", "database": "ok", "storage": "ok"}
