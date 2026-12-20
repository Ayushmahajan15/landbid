from fastapi import Depends, FastAPI
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.database import get_db
from app.routes import admin, auctions, auth, properties

app = FastAPI(title="LandBid API")
app.include_router(auth.router)
app.include_router(properties.router)
app.include_router(auctions.router)
app.include_router(admin.router)


@app.get("/api/health")
def health_check():
    return {"status": "ok", "app": "LandBid"}


@app.get("/api/health/db")
def database_health_check(db: Session = Depends(get_db)):
    database_name = db.execute(text("SELECT current_database()")).scalar()
    return {"status": "ok", "database": database_name}