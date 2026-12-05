from typing import List, Literal, Optional
from pydantic import BaseModel, Field

from app.schemas.journey import SupportedLanguage


class TransitDisruptionSignal(BaseModel):
    has_disruption: bool = False
    disruption_type: str = "none"
    station: str = "Civil Court Interchange"
    description: str = ""


class TransitLensResponse(BaseModel):
    summary: str
    visible_information: List[str] = Field(default_factory=list)
    translation: Optional[str] = None
    travel_guidance: str
    uncertainty: str = "Some text or signage details may be unclear or partially visible."
    language: SupportedLanguage = "English"
    ai_powered: bool = True
    detected_disruption: Optional[TransitDisruptionSignal] = None


class CrowdInsightResponse(BaseModel):
    station_id: str
    station: str
    time_slot: str
    day_type: str = "weekday"
    score: int = Field(..., ge=0, le=100)
    category: Literal["Low", "Moderate", "High"]
    explanation: str
    smart_nudge: Optional[str] = None
    data_source: str = "Simulated"
    simulation: bool = True


class CrowdListResponse(BaseModel):
    stations: List[str]
    time_slots: List[str]
    insights: List[CrowdInsightResponse]
    simulation: bool = True


class CrowdKarmaReportRequest(BaseModel):
    station: str = Field(..., min_length=1, max_length=150)
    report_type: Literal["platform_crowded", "lift_out_of_order", "gate_closed"]
    note: Optional[str] = Field(default=None, max_length=300)


class CrowdKarmaReportResponse(BaseModel):
    station: str
    report_type: str
    points_earned: int = 15
    message: str
    updated_score: Optional[int] = None
    simulation: bool = True


class RidePoolRequest(BaseModel):
    destination: str = Field(..., min_length=1, max_length=200)
    departure_time: str = Field(default="18:00", max_length=40)
    station: str = Field(default="", max_length=200)
    women_only: bool = False
    verified_org_only: bool = False


class RidePoolMatch(BaseModel):
    commuter_id: str
    display_label: str
    origin_station: str
    destination_area: str
    departure_window: str
    seats_available: int
    mode: str
    estimated_individual_cost_inr: int
    estimated_solo_cost_inr: int
    estimated_savings_inr: int
    match_reason: str
    women_only: bool = False
    verified_org: Optional[str] = None
    pickup_gate: str = "Gate 2 (Covered Auto/Cab Stand)"
    source: str = "simulated"


class RidePoolResponse(BaseModel):
    matches: List[RidePoolMatch] = Field(default_factory=list)
    message: str
    data_source: str = "Simulated commuters"
    simulation: bool = True


class AssistantChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=1000)
    language: SupportedLanguage = "English"
    context: Optional[str] = Field(default=None, max_length=3000)


class AssistantChatResponse(BaseModel):
    reply: str
    language: SupportedLanguage = "English"
    ai_powered: bool = True
    disclaimer: str = "AI-assisted mobility guidance. Verify live transit operations before travel."
