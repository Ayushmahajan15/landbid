import asyncio
from contextlib import asynccontextmanager, suppress

from fastapi import Depends, FastAPI
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.database import get_db
from app.jobs import close_auctions_forever
from app.routes import admin, auctions, auth, properties


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Runs once when the server starts: begin the auction-closing job.
    closer = asyncio.create_task(close_auctions_forever())
    yield
    # Runs once when the server stops: stop the job cleanly.
    closer.cancel()
    with suppress(asyncio.CancelledError):
        await closer


app = FastAPI(title="LandBid API", lifespan=lifespan)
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