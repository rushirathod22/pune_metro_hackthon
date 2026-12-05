from typing import List, Literal, Optional
from pydantic import BaseModel, Field, field_validator


SupportedLanguage = Literal["English", "Hindi", "Marathi"]
WalkingPreference = Literal["low", "moderate", "high"]
PreferredMode = Literal["any", "metro", "bus", "auto"]
SourceStatus = Literal["verified", "simulated", "unverified"]


class JourneyPreferences(BaseModel):
    minimize_walking: bool = False
    prefer_fewer_transfers: bool = False
    accessibility: bool = False
    walking_preference: WalkingPreference = "moderate"
    preferred_mode: PreferredMode = "any"


class JourneyPlanRequest(BaseModel):
    origin: str = Field(..., min_length=1, max_length=200)
    destination: str = Field(..., min_length=1, max_length=200)
    budget: Optional[int] = Field(default=None, ge=0, le=50000)
    language: SupportedLanguage = "English"
    preferences: JourneyPreferences = Field(default_factory=JourneyPreferences)

    @field_validator("origin", "destination")
    @classmethod
    def strip_non_empty(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Location cannot be empty.")
        return cleaned


class JourneyStep(BaseModel):
    mode: str
    title: Optional[str] = None
    instruction: str
    cost_inr: Optional[int] = None
    duration_minutes: Optional[int] = None
    source_status: SourceStatus = "unverified"


class RouteOption(BaseModel):
    route_name: str
    steps: List[JourneyStep] = Field(..., min_length=1)
    estimated_cost_inr: Optional[int] = None
    estimated_duration_minutes: Optional[int] = None
    tradeoffs: List[str] = Field(default_factory=list)
    reasoning_summary: str
    confidence_note: str = "Illustrative recommendation; route details require verification."
    coach_guidance: Optional[str] = None
    footpath_warnings: List[str] = Field(default_factory=list)
    co2_saved_kg: float = 2.4
    rupees_saved_vs_cab: int = 140


class JourneyPlanResponse(BaseModel):
    journey_summary: str
    routes: List[RouteOption] = Field(..., min_length=1)
    last_mile_recommendation: str = ""
    disclaimer: str = "Verify live transit schedules and fares before travel."
    data_source: str = "MAHA Metro Official + OpenStreetMap"
    language: SupportedLanguage = "English"
    ai_powered: bool = True
    verification_status: Literal["VERIFIED", "PARTIALLY_VERIFIED", "UNVERIFIED"] = "PARTIALLY_VERIFIED"
    data_status: str = "PMPML_SCHEDULE_DATA_UNAVAILABLE"
    warnings: List[str] = Field(default_factory=list)


class JourneyContext(BaseModel):
    origin: str = Field(..., min_length=1, max_length=200)
    destination: str = Field(..., min_length=1, max_length=200)
    steps: List[JourneyStep] = Field(default_factory=list)
    budget: Optional[int] = None
    language: SupportedLanguage = "English"
    preferences: JourneyPreferences = Field(default_factory=JourneyPreferences)


class DisruptionDetail(BaseModel):
    scenario_id: Optional[str] = None
    type: str = "interchange_unavailable"
    station: str = "Demo Station"
    description: Optional[str] = None
    status: str = "simulated"


class DisruptionRequest(BaseModel):
    journey_context: JourneyContext
    disruption: DisruptionDetail


class DisruptionResponse(BaseModel):
    disruption_summary: str
    impact_on_journey: str
    alternative_routes: List[RouteOption] = Field(default_factory=list)
    reasoning_summary: str
    simulation: bool = True
    disclaimer: str = "Simulated disruption scenario for demonstration purposes only."
    language: SupportedLanguage = "English"
    ai_powered: bool = True
