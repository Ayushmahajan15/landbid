from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.property import Property


def list_pending_properties(db: Session) -> list[Property]:
    query = (
        select(Property)
        .where(Property.status == "pending_review")
        .order_by(Property.created_at)
    )
    return list(db.scalars(query))


def review_property(db: Session, property_id: int, decision: str) -> Property:
    # Lock the row so two admins cannot review the same listing at once.
    found = db.get(Property, property_id, with_for_update=True)
    if found is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Property not found",
        )

    if found.status != "pending_review":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This property has already been reviewed",
        )

    found.status = "active" if decision == "approve" else "rejected"
    db.commit()
    db.refresh(found)
    return found