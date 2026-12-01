from fastapi import Depends, FastAPI
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.db import get_db

app = FastAPI(title="Turnip API", version="0.1.0")


@app.get("/api/health")
def health(db: Session = Depends(get_db)):
    """Checks that the API is running and can reach the database."""
    db.execute(text("SELECT 1"))
    return {"status": "ok", "database": "ok"}
