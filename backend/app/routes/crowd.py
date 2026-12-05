from typing import Optional
from fastapi import APIRouter, Query

from app.schemas.transit import (
    CrowdKarmaReportRequest,
    CrowdKarmaReportResponse,
    CrowdListResponse,
)
from app.services.crowd_service import get_crowd_insights, submit_karma_report

router = APIRouter(prefix="/crowd", tags=["Crowd Forecast"])


@router.get("", response_model=CrowdListResponse)
def read_crowd_insights(
    station: Optional[str] = Query(default=None, description="Station name or ID"),
    time: Optional[str] = Query(default=None, description="Time slot such as 09:00 or 18:00"),
) -> CrowdListResponse:
    return get_crowd_insights(station=station, time_slot=time)


@router.post("/report", response_model=CrowdKarmaReportResponse)
def report_commuter_karma(request: CrowdKarmaReportRequest) -> CrowdKarmaReportResponse:
    return submit_karma_report(request)
