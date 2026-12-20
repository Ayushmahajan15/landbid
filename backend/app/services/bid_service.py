from datetime import datetime, timezone

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.auction import Auction
from app.models.bid import Bid
from app.models.user import User
from app.services.auction_service import next_minimum_bid


def conflict(detail: str) -> HTTPException:
    return HTTPException(status_code=status.HTTP_409_CONFLICT, detail=detail)


def place_bid(db: Session, buyer: User, auction_id: int, amount_paise: int) -> Bid:
    # SELECT ... FOR UPDATE: lock this auction row until we commit.
    # If another buyer bids at the same moment, their request waits here,
    # then reads the new highest bid we saved and is checked against it.
    auction = db.get(Auction, auction_id, with_for_update=True)
    if auction is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Auction not found",
        )

    now = datetime.now(timezone.utc)
    if auction.status != "scheduled":
        raise conflict("This auction is not open for bidding")
    if now < auction.start_time:
        raise conflict("This auction has not started yet")
    if now >= auction.end_time:
        raise conflict("This auction has ended")
    if auction.highest_bidder_id == buyer.id:
        raise conflict("You are already the highest bidder")

    minimum = next_minimum_bid(auction)
    if amount_paise < minimum:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Bid must be at least {minimum} paise",
        )

    bid = Bid(auction_id=auction.id, bidder_id=buyer.id, amount_paise=amount_paise)
    auction.current_bid_paise = amount_paise
    auction.highest_bidder_id = buyer.id
    db.add(bid)
    # Saving the bid and the new highest bid in one commit means both happen
    # or neither does. Committing also releases the row lock.
    db.commit()
    db.refresh(bid)
    return bid


def list_bids(db: Session, auction_id: int) -> list[Bid]:
    query = (
        select(Bid)
        .where(Bid.auction_id == auction_id)
        .order_by(Bid.amount_paise.desc())
        .limit(50)
    )
    return list(db.scalars(query))


def bid_message(db: Session, bid: Bid) -> dict:
    """What live watchers receive when a new bid is accepted."""
    auction = db.get(Auction, bid.auction_id)
    return {
        "type": "bid",
        "auction_id": bid.auction_id,
        "bid_id": bid.id,
        "bidder_id": bid.bidder_id,
        "amount_paise": bid.amount_paise,
        "min_next_bid_paise": next_minimum_bid(auction),
        "created_at": bid.created_at.isoformat(),
    }
