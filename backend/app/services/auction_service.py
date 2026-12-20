from datetime import datetime, timedelta, timezone

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.auction import Auction
from app.models.property import Property
from app.models.user import User
from app.schemas.auction import AuctionCreate

MIN_DURATION = timedelta(minutes=5)
MAX_DURATION = timedelta(days=30)
# Small allowance so a start time of "right now" is not rejected by clock drift.
START_GRACE = timedelta(minutes=1)


def bad_request(detail: str) -> HTTPException:
    return HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=detail)


def create_auction(db: Session, seller: User, data: AuctionCreate) -> Auction:
    now = datetime.now(timezone.utc)
    if data.start_time < now - START_GRACE:
        raise bad_request("Start time cannot be in the past")
    duration = data.end_time - data.start_time
    if duration < MIN_DURATION:
        raise bad_request("Auction must last at least 5 minutes")
    if duration > MAX_DURATION:
        raise bad_request("Auction cannot last more than 30 days")

    # Lock the property row so two requests cannot both start an auction for it.
    found = db.get(Property, data.property_id, with_for_update=True)
    if found is None or found.seller_id != seller.id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Property not found",
        )
    if found.status != "active":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Only approved properties that are not already in an auction "
            "can be auctioned",
        )

    auction = Auction(**data.model_dump(), created_by=seller.id)
    found.status = "under_auction"
    db.add(auction)
    db.commit()
    db.refresh(auction)
    return auction


def list_open_auctions(db: Session) -> list[Auction]:
    query = (
        select(Auction)
        .where(
            Auction.status == "scheduled",
            Auction.end_time > datetime.now(timezone.utc),
        )
        .order_by(Auction.end_time)
        .limit(50)
    )
    return list(db.scalars(query))


def get_auction(db: Session, auction_id: int) -> Auction:
    found = db.get(Auction, auction_id)
    if found is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Auction not found",
        )
    return found
