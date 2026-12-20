import asyncio
import logging

from app.database import SessionLocal
from app.live import rooms
from app.services.auction_service import close_ended_auctions, closed_message

logger = logging.getLogger("landbid.jobs")

CLOSE_CHECK_SECONDS = 30


def close_ended_auctions_once() -> list[dict]:
    with SessionLocal() as db:
        closed = close_ended_auctions(db)
        # Build the messages while the session is still open.
        return [closed_message(auction) for auction in closed]


async def close_auctions_forever() -> None:
    """Every 30 seconds, close auctions whose end time has passed."""
    while True:
        try:
            # The database code is not async, so run it in a worker thread
            # to keep the server free to answer other requests meanwhile.
            messages = await asyncio.to_thread(close_ended_auctions_once)
            for message in messages:
                await rooms.broadcast(message["auction_id"], message)
            if messages:
                logger.info("Closed %d ended auction(s)", len(messages))
        except Exception:
            # One failed run (e.g. database restarting) must not stop the loop.
            logger.exception("Closing ended auctions failed")
        await asyncio.sleep(CLOSE_CHECK_SECONDS)
