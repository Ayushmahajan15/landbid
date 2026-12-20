from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.user import User
from app.schemas.property import PropertyCreate, PropertyResponse
from app.security.permissions import require_role
from app.services import property_service

router = APIRouter(prefix="/api/properties", tags=["Properties"])


@router.post("", response_model=PropertyResponse, status_code=status.HTTP_201_CREATED)
def create_property(
    data: PropertyCreate,
    seller: User = Depends(require_role("seller")),
    db: Session = Depends(get_db),
):
    return property_service.create_property(db, seller, data)


@router.get("", response_model=list[PropertyResponse])
def list_properties(db: Session = Depends(get_db)):
    return property_service.list_active_properties(db)


@router.get("/mine", response_model=list[PropertyResponse])
def list_my_properties(
    seller: User = Depends(require_role("seller")),
    db: Session = Depends(get_db),
):
    return property_service.list_seller_properties(db, seller)


@router.get("/{property_id}", response_model=PropertyResponse)
def get_property(property_id: int, db: Session = Depends(get_db)):
    return property_service.get_active_property(db, property_id)