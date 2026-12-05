from fastapi import APIRouter

from app.schemas.journey import DisruptionRequest, DisruptionResponse
from app.services.disruption_service import evaluate_disruption, list_disruption_scenarios

router = APIRouter(prefix="/journey", tags=["Disruption Agent"])


@router.get("/disruptions")
def get_disruption_scenarios() -> dict:
    return {"scenarios": list_disruption_scenarios(), "simulation": True}


@router.post("/disrupt", response_model=DisruptionResponse)
def disrupt_journey(request: DisruptionRequest) -> DisruptionResponse:
    return evaluate_disruption(request)
