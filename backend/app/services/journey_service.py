import json
from pydantic import BaseModel

from app.schemas.journey import (
    JourneyPlanRequest,
    JourneyPlanResponse,
    RouteOption,
)
from app.services.gemini_service import GeminiService, GeminiUnavailableError
from app.services.route_validation_service import validate_itinerary
from app.services.routing_service import compute_verified_itinerary


class _GeminiExplanation(BaseModel):
    journey_summary: str
    reasoning_summary: str
    last_mile_recommendation: str


def _build_explanation_prompt(req: JourneyPlanRequest, verified: dict) -> str:
    payload = {
        "origin": req.origin,
        "destination": req.destination,
        "language": req.language,
        "verification_status": verified["verification_status"],
        "data_status": verified["data_status"],
        "warnings": verified["warnings"],
        "legs": [
            {
                "mode": s.mode,
                "title": s.title,
                "instruction": s.instruction,
                "cost_inr": s.cost_inr,
                "duration_minutes": s.duration_minutes,
                "source_status": s.source_status,
            }
            for s in verified["steps"]
        ],
    }
    return f"""
You are MetroMind, a Pune public transport journey explanation assistant.
Your task is to explain ONLY the verified/calculated journey information supplied below in {req.language}.

STRICT RULES:
1. Never invent bus numbers — ONLY mention a bus route number if it explicitly appears in the supplied itinerary legs.
2. Never invent metro station names or claim UNDER_CONSTRUCTION stations are operational.
3. Never invent departure or arrival times.
4. Never invent fares where cost_inr is null.
5. If verification_status is PARTIALLY_VERIFIED or UNVERIFIED, explicitly explain which segment is verified and which connecting PMPML bus schedule data is unavailable.
6. Respond in {req.language}.

Supplied Itinerary JSON:
{json.dumps(payload, ensure_ascii=False)}

Return ONLY valid JSON matching this schema:
{{
  "journey_summary": "string",
  "reasoning_summary": "string",
  "last_mile_recommendation": "string"
}}
""".strip()


def plan_journey(req: JourneyPlanRequest) -> JourneyPlanResponse:
    # Step 1: Deterministic routing + validation (never fabricates routes or bus numbers)
    itinerary = validate_itinerary(compute_verified_itinerary(req))
    steps = itinerary["steps"]
    v_status = itinerary["verification_status"]
    warnings = itinerary.get("warnings", [])

    total_mins = sum(s.duration_minutes for s in steps if s.duration_minutes is not None) or None
    known_costs = [s.cost_inr for s in steps if s.cost_inr is not None]
    # Only report verified fare if all legs have known cost; otherwise None (Fare unavailable)
    total_cost = sum(known_costs) if len(known_costs) == len(steps) else None

    if v_status == "VERIFIED" and itinerary.get("data_status") == "METRO_AND_COMMUNITY_GTFS_VERIFIED":
        default_summary = f"Pune Metro + scheduled PMPML bus route from {req.origin} to {req.destination} (Metro official + Community GTFS)."
        default_reasoning = (
            "Metro segments use official Pune Metro / PMRDA network data; "
            "PMPML bus legs use the community-maintained BLRTransit GTFS feed (20261114–20270513)."
        )
        default_last_mile = "Follow the scheduled PMPML bus stop and walking directions; verify live bus arrival on-site."
    elif v_status == "VERIFIED":
        default_summary = f"Verified Pune Metro + walking route from {req.origin} to {req.destination}."
        default_reasoning = "All Metro stations and corridor sequences are verified against MAHA Metro / PMRDA official data."
        default_last_mile = "Walk from the alighting Metro station to your destination."
    elif v_status == "PARTIALLY_VERIFIED":
        default_summary = (
            f"Verified Metro segment ({itinerary.get('board_station')} → {itinerary.get('alight_station')}); "
            "connecting PMPML bus schedule data is unavailable."
        )
        default_reasoning = "Metro segment is officially verified; bus/last-mile segments require local verification because no PMPML GTFS feed is loaded."
        default_last_mile = "Check local PMPML bus availability or verified shared last-mile options at the Metro exit."
    else:
        default_summary = f"Could not verify a complete public transport route from {req.origin} to {req.destination}."
        default_reasoning = "Neither origin nor destination has verified operational Metro/PMPML schedule coverage in the current dataset."
        default_last_mile = "Consider starting from the nearest operational Pune Metro station."

    ai_powered = False
    summary = default_summary
    reasoning = default_reasoning
    last_mile = default_last_mile

    # Step 2: Gemini ONLY explains & translates the validated itinerary
    gemini = GeminiService()
    if gemini.is_configured:
        try:
            exp = gemini.generate_structured(
                _build_explanation_prompt(req, itinerary),
                _GeminiExplanation,
            )
            summary = getattr(exp, "journey_summary", default_summary)
            reasoning = getattr(exp, "reasoning_summary", default_reasoning)
            last_mile = getattr(exp, "last_mile_recommendation", default_last_mile)
            ai_powered = True
        except GeminiUnavailableError:
            pass

    route_option = RouteOption(
        route_name=(
            f"Verified Metro: {itinerary.get('board_station')} → {itinerary.get('alight_station')}"
            if v_status != "UNVERIFIED"
            else "Coverage Unavailable"
        ),
        steps=steps,
        estimated_cost_inr=total_cost,
        estimated_duration_minutes=total_mins,
        tradeoffs=[
            f"Status: {v_status.replace('_', ' ')}",
            "Fare unavailable (official fare feed not loaded)" if total_cost is None else f"Verified cost ₹{total_cost}",
        ],
        reasoning_summary=reasoning,
        confidence_note=(
            "Verified against MAHA Metro official station data."
            if v_status == "VERIFIED"
            else "Partially verified: Metro segment verified; PMPML bus schedule data unavailable."
        ),
        coach_guidance=itinerary.get("coach_guidance"),
        footpath_warnings=itinerary.get("footpath_warnings", []),
        co2_saved_kg=round(max(0.5, itinerary.get("direct_km", 8.0) * 0.12), 1),
        rupees_saved_vs_cab=0,
    )

    return JourneyPlanResponse(
        journey_summary=summary,
        routes=[route_option],
        last_mile_recommendation=last_mile,
        disclaimer="Metro stations verified from MAHA Metro data; PMPML bus schedules are currently unavailable.",
        data_source="MAHA Metro Official + OpenStreetMap",
        language=req.language,
        ai_powered=ai_powered,
        verification_status=v_status,
        data_status=itinerary["data_status"],
        warnings=warnings,
    )
