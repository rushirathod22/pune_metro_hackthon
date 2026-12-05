from fastapi import APIRouter

from app.schemas.transit import RidePoolRequest, RidePoolResponse
from app.services.ride_pool_service import match_ride_pool

router = APIRouter(prefix="/ride-pool", tags=["Smart Ride Pooling"])


@router.post("/match", response_model=RidePoolResponse)
def find_ride_pool_matches(request: RidePoolRequest) -> RidePoolResponse:
    return match_ride_pool(request)
