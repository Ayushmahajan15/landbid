from datetime import datetime

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field

from app.schemas.property import PropertyResponse


class AuctionCreate(BaseModel):
    property_id: int
    starting_price_paise: int = Field(gt=0, le=10**15)
    min_increment_paise: int = Field(gt=0, le=10**15)
    # AwareDatetime rejects times without a timezone, e.g. "2026-12-21T10:00:00+05:30"
    start_time: AwareDatetime
    end_time: AwareDatetime


class AuctionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    property_id: int
    created_by: int
    starting_price_paise: int
    min_increment_paise: int
    current_bid_paise: int | None
    highest_bidder_id: int | None
    start_time: datetime
    end_time: datetime
    status: str
    created_at: datetime
    listing: PropertyResponse
