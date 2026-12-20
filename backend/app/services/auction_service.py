from datetime import datetime, timedelta, timezone

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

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
        # Load all their land details in one extra query, not one per auction.
        .options(selectinload(Auction.listing))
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


def _finish_auction(db: Session, auction: Auction) -> None:
    """Close an ended auction. The caller must hold the auction row lock."""
    found = db.get(Property, auction.property_id, with_for_update=True)
    auction.status = "completed"
    if auction.highest_bidder_id is None:
        # Nobody bid, so the seller can put the land up for auction again.
        found.status = "active"
    else:
        # The winner is the highest bidder, already saved by the bidding step.
        found.status = "sold"


def close_auction(db: Session, auction_id: int) -> Auction:
    """Close one ended auction straight away (used by the admin endpoint)."""
    auction = db.get(Auction, auction_id, with_for_update=True)
    if auction is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Auction not found",
        )
    if auction.status != "scheduled":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This auction is already closed",
        )
    if datetime.now(timezone.utc) < auction.end_time:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This auction has not ended yet",
        )

    _finish_auction(db, auction)
    db.commit()
    db.refresh(auction)
    return auction


def close_ended_auctions(db: Session) -> list[Auction]:
    """Close every auction whose end time has passed. Returns the ones closed."""
    query = (
        select(Auction)
        .where(
            Auction.status == "scheduled",
            Auction.end_time <= datetime.now(timezone.utc),
        )
        .order_by(Auction.end_time)
        .limit(100)
        # Lock the rows we close. SKIP LOCKED: if another worker or a bid is
        # already holding a row, skip it now instead of waiting; the next run
        # will pick it up.
        .with_for_update(skip_locked=True)
    )
    auctions = list(db.scalars(query))
    for auction in auctions:
        _finish_auction(db, auction)
    db.commit()
    return auctions


# ---- Messages sent to live watchers over WebSocket ----


def next_minimum_bid(auction: Auction) -> int:
    if auction.current_bid_paise is None:
        return auction.starting_price_paise
    return auction.current_bid_paise + auction.min_increment_paise


def snapshot_message(auction: Auction) -> dict:
    """The full current state, sent once when a watcher connects."""
    return {
        "type": "snapshot",
        "auction_id": auction.id,
        "status": auction.status,
        "current_bid_paise": auction.current_bid_paise,
        "highest_bidder_id": auction.highest_bidder_id,
        "min_next_bid_paise": next_minimum_bid(auction),
        "start_time": auction.start_time.isoformat(),
        "end_time": auction.end_time.isoformat(),
    }


def closed_message(auction: Auction) -> dict:
    return {
        "type": "closed",
        "auction_id": auction.id,
        "winner_id": auction.highest_bidder_id,
        "final_bid_paise": auction.current_bid_paise,
    }


def load_snapshot(db: Session, auction_id: int) -> dict | None:
    auction = db.get(Auction, auction_id)
    return None if auction is None else snapshot_message(auction)
