from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.property import Property
from app.models.user import User
from app.schemas.property import PropertyCreate


def create_property(db: Session, seller: User, data: PropertyCreate) -> Property:
    new_property = Property(**data.model_dump(), seller_id=seller.id)
    db.add(new_property)
    db.commit()
    db.refresh(new_property)
    return new_property


def list_active_properties(db: Session) -> list[Property]:
    query = (
        select(Property)
        .where(Property.status == "active")
        .order_by(Property.created_at.desc())
        .limit(50)
    )
    return list(db.scalars(query))


def list_seller_properties(db: Session, seller: User) -> list[Property]:
    query = (
        select(Property)
        .where(Property.seller_id == seller.id)
        .order_by(Property.created_at.desc())
    )
    return list(db.scalars(query))


def get_active_property(db: Session, property_id: int) -> Property:
    found = db.get(Property, property_id)
    if found is None or found.status != "active":
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Property not found",
        )
    return found