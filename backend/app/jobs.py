import asyncio
import logging

from app.database import SessionLocal
from app.services.auction_service import close_ended_auctions

logger = logging.getLogger("landbid.jobs")

CLOSE_CHECK_SECONDS = 30


def close_ended_auctions_once() -> int:
    with SessionLocal() as db:
        return close_ended_auctions(db)


async def close_auctions_forever() -> None:
    """Every 30 seconds, close auctions whose end time has passed."""
    while True:
        try:
            # The database code is not async, so run it in a worker thread
            # to keep the server free to answer other requests meanwhile.
            closed = await asyncio.to_thread(close_ended_auctions_once)
            if closed:
                logger.info("Closed %d ended auction(s)", closed)
        except Exception:
            # One failed run (e.g. database restarting) must not stop the loop.
            logger.exception("Closing ended auctions failed")
        await asyncio.sleep(CLOSE_CHECK_SECONDS)
