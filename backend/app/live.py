import logging
from collections import defaultdict

from fastapi import WebSocket

logger = logging.getLogger("landbid.live")


class AuctionRooms:
    """Keeps track of which browsers are watching which auction.

    Each auction has a "room": the set of WebSocket connections watching it.
    When something happens in an auction we send a message to its room.

    This lives in the server's memory, so it only works with ONE server
    process. With several processes, each would only know its own watchers;
    you would then pass messages between them with Redis pub/sub or
    PostgreSQL LISTEN/NOTIFY.
    """

    def __init__(self) -> None:
        self.rooms: dict[int, set[WebSocket]] = defaultdict(set)

    async def join(self, auction_id: int, websocket: WebSocket) -> None:
        await websocket.accept()
        self.rooms[auction_id].add(websocket)

    def leave(self, auction_id: int, websocket: WebSocket) -> None:
        room = self.rooms.get(auction_id)
        if room is None:
            return
        room.discard(websocket)
        if not room:
            del self.rooms[auction_id]

    async def broadcast(self, auction_id: int, message: dict) -> None:
        # Copy the set: watchers may leave while we are sending.
        for websocket in list(self.rooms.get(auction_id, ())):
            try:
                await websocket.send_json(message)
            except Exception:
                # The browser went away without saying goodbye.
                logger.info("Dropping a dead connection from auction %d", auction_id)
                self.leave(auction_id, websocket)


rooms = AuctionRooms()
