import asyncio

from fastapi import (
    APIRouter,
    BackgroundTasks,
    Depends,
    WebSocket,
    WebSocketDisconnect,
    status,
)
from sqlalchemy.orm import Session

from app.database import SessionLocal, get_db
from app.live import rooms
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
    background_tasks: BackgroundTasks,
    buyer: User = Depends(require_role("buyer")),
    db: Session = Depends(get_db),
):
    bid = bid_service.place_bid(db, buyer, auction_id, data.amount_paise)
    # The bid is saved. Tell everyone watching, right after the response is sent.
    background_tasks.add_task(
        rooms.broadcast, auction_id, bid_service.bid_message(db, bid)
    )
    return bid


@router.get("/{auction_id}/bids", response_model=list[BidResponse])
def list_bids(auction_id: int, db: Session = Depends(get_db)):
    return bid_service.list_bids(db, auction_id)


def load_snapshot(auction_id: int) -> dict | None:
    # A short session of its own: we must not hold a database connection
    # for the whole time a browser stays connected.
    with SessionLocal() as db:
        return auction_service.load_snapshot(db, auction_id)


@router.websocket("/{auction_id}/live")
async def watch_auction(websocket: WebSocket, auction_id: int):
    """Live feed for one auction. Anyone may watch; bidding stays on POST."""
    # Join the room first, then read the state, so no bid can slip in between.
    await rooms.join(auction_id, websocket)
    try:
        snapshot = await asyncio.to_thread(load_snapshot, auction_id)
        if snapshot is None:
            await websocket.close(code=4404, reason="Auction not found")
            return
        await websocket.send_json(snapshot)
        # We do not expect messages from the browser. Waiting to receive is
        # how we notice that it has disconnected.
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        pass
    finally:
        rooms.leave(auction_id, websocket)
