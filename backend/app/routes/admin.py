from fastapi import APIRouter, BackgroundTasks, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.live import rooms
from app.schemas.auction import AuctionResponse
from app.schemas.property import PropertyResponse, PropertyReview
from app.security.permissions import require_role
from app.services import admin_service, auction_service

router = APIRouter(
    prefix="/api/admin",
    tags=["Admin"],
    dependencies=[Depends(require_role("admin"))],
)


@router.get("/properties/pending", response_model=list[PropertyResponse])
def list_pending_properties(db: Session = Depends(get_db)):
    return admin_service.list_pending_properties(db)


@router.patch("/properties/{property_id}/review", response_model=PropertyResponse)
def review_property(
    property_id: int,
    data: PropertyReview,
    db: Session = Depends(get_db),
):
    return admin_service.review_property(db, property_id, data.decision)


@router.post("/auctions/{auction_id}/close", response_model=AuctionResponse)
def close_auction(
    auction_id: int,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
):
    auction = auction_service.close_auction(db, auction_id)
    background_tasks.add_task(
        rooms.broadcast, auction_id, auction_service.closed_message(auction)
    )
    return auction
