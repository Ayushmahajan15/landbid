from datetime import datetime

from sqlalchemy import BigInteger, CheckConstraint, DateTime, ForeignKey, String, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base
from app.models.property import Property


class Auction(Base):
    __tablename__ = "auctions"
    __table_args__ = (
        CheckConstraint(
            "status IN ('scheduled', 'cancelled', 'completed')",
            name="ck_auctions_status",
        ),
        CheckConstraint("starting_price_paise > 0", name="ck_auctions_start_price"),
        CheckConstraint("min_increment_paise > 0", name="ck_auctions_increment"),
        CheckConstraint("end_time > start_time", name="ck_auctions_times"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    property_id: Mapped[int] = mapped_column(ForeignKey("properties.id"), index=True)
    created_by: Mapped[int] = mapped_column(ForeignKey("users.id"))
    starting_price_paise: Mapped[int] = mapped_column(BigInteger)
    min_increment_paise: Mapped[int] = mapped_column(BigInteger)
    # Filled in by the bidding step: the highest bid so far and who made it.
    current_bid_paise: Mapped[int | None] = mapped_column(BigInteger)
    highest_bidder_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"))
    start_time: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    end_time: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    # Whether an auction is live is worked out from start_time and end_time.
    # status only records decisions: still scheduled, cancelled, or completed.
    status: Mapped[str] = mapped_column(String(20), server_default="scheduled")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )

    # The land being auctioned. Not a column: SQLAlchemy loads it through
    # property_id when we ask for it (we do, for the auction pages).
    listing: Mapped[Property] = relationship()
