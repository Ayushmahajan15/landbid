from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class PropertyCreate(BaseModel):
    # Remove spaces typed by accident at the start or end of text fields.
    model_config = ConfigDict(str_strip_whitespace=True)

    title: str = Field(min_length=5, max_length=150)
    description: str = Field(min_length=10, max_length=5000)
    property_type: Literal["agricultural", "residential", "commercial", "industrial"]
    area_sqft: int = Field(gt=0, le=10**12)
    asking_price_paise: int = Field(gt=0, le=10**15)
    village: str = Field(min_length=2, max_length=100)
    district: str = Field(min_length=2, max_length=100)
    state: str = Field(min_length=2, max_length=100)
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)


class PropertyResponse(PropertyCreate):
    model_config = ConfigDict(from_attributes=True)

    id: int
    seller_id: int
    status: str
    created_at: datetime


class PropertyReview(BaseModel):
    decision: Literal["approve", "reject"]