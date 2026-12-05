from fastapi import APIRouter

from app.schemas.journey import JourneyPlanRequest, JourneyPlanResponse
from app.services.journey_service import plan_journey

router = APIRouter(prefix="/journey", tags=["Journey Planner"])


@router.post("/plan", response_model=JourneyPlanResponse)
def create_journey_plan(request: JourneyPlanRequest) -> JourneyPlanResponse:
    return plan_journey(request)
