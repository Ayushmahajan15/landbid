from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.user import User
from app.schemas.auction import AuctionCreate, AuctionResponse
from app.schemas.bid import BidCreate, BidResponse
from app.security.permissions import require_role
from app.services import auction_service, bid_service

router = APIRouter(prefix="/api/auctions", tags=["Auctions"])


@router.post("", response_model=AuctionResponse, status_code=status.HTTP_201_CREATED)
def create_auction(
    data: AuctionCreate,
    seller: User = Depends(require_role("seller")),
    db: Session = Depends(get_db),
):
    return auction_service.create_auction(db, seller, data)


@router.get("", response_model=list[AuctionResponse])
def list_auctions(db: Session = Depends(get_db)):
    return auction_service.list_open_auctions(db)


@router.get("/{auction_id}", response_model=AuctionResponse)
def get_auction(auction_id: int, db: Session = Depends(get_db)):
    return auction_service.get_auction(db, auction_id)


@router.post(
    "/{auction_id}/bids",
    response_model=BidResponse,
    status_code=status.HTTP_201_CREATED,
)
def place_bid(
    auction_id: int,
    data: BidCreate,
    buyer: User = Depends(require_role("buyer")),
    db: Session = Depends(get_db),
):
    return bid_service.place_bid(db, buyer, auction_id, data.amount_paise)


@router.get("/{auction_id}/bids", response_model=list[BidResponse])
def list_bids(auction_id: int, db: Session = Depends(get_db)):
    return bid_service.list_bids(db, auction_id)
