from datetime import datetime

from sqlalchemy import (
    BigInteger,
    CheckConstraint,
    DateTime,
    Float,
    ForeignKey,
    String,
    Text,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class Property(Base):
    __tablename__ = "properties"
    __table_args__ = (
        CheckConstraint(
            "property_type IN ('agricultural', 'residential', 'commercial', 'industrial')",
            name="ck_properties_type",
        ),
        CheckConstraint(
            "status IN ('draft', 'pending_review', 'active', 'under_auction', "
            "'sold', 'inactive', 'rejected')",
            name="ck_properties_status",
        ),
        CheckConstraint("area_sqft > 0", name="ck_properties_area"),
        CheckConstraint("asking_price_paise > 0", name="ck_properties_price"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    seller_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    title: Mapped[str] = mapped_column(String(150))
    description: Mapped[str] = mapped_column(Text)
    property_type: Mapped[str] = mapped_column(String(20))
    area_sqft: Mapped[int] = mapped_column(BigInteger)
    asking_price_paise: Mapped[int] = mapped_column(BigInteger)
    village: Mapped[str] = mapped_column(String(100))
    district: Mapped[str] = mapped_column(String(100))
    state: Mapped[str] = mapped_column(String(100))
    latitude: Mapped[float] = mapped_column(Float)
    longitude: Mapped[float] = mapped_column(Float)
    status: Mapped[str] = mapped_column(
        String(20), server_default="pending_review", index=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )