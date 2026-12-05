from typing import Dict, Optional

from app.schemas.transit import (
    CrowdInsightResponse,
    CrowdKarmaReportRequest,
    CrowdKarmaReportResponse,
    CrowdListResponse,
)
from app.utils.data_loader import load_json_dataset

# In-memory session adjustments from Commuter Karma reports (demo ground-truth loop)
_KARMA_SCORE_DELTA: Dict[str, int] = {}


def _score_to_category(score: int) -> str:
    if score <= 30:
        return "Low"
    if score <= 65:
        return "Moderate"
    return "High"


def _build_smart_nudge(station: str, time_slot: str, score: int) -> Optional[str]:
    if score >= 66:
        try:
            h, m = map(int, time_slot.split(":"))
            new_m = m + 20
            new_h = (h + (new_m // 60)) % 24
            later = f"{new_h:02d}:{new_m % 60:02d}"
        except ValueError:
            later = "20 min later"
        dropped = max(32, score - 38)
        return (
            f"Beat the Rush: Leaving 20 min later at {later} drops simulated crowd density "
            f"to ~{dropped}/100 and saves ~₹15 on last-mile surge pricing."
        )
    if score >= 40:
        return f"Moderate flow at {station}. Middle coaches (Coach 2) typically have more space."
    return None


def get_crowd_insights(
    station: Optional[str] = None,
    time_slot: Optional[str] = None,
) -> CrowdListResponse:
    rows = load_json_dataset("crowd.json")
    all_stations = sorted({r["station_name"] for r in rows})
    all_slots = sorted({r["time_slot"] for r in rows})

    filtered = rows
    if station and station.strip().lower() not in ("", "all"):
        q = station.strip().lower()
        filtered = [
            r for r in filtered
            if q in r["station_name"].lower() or q in r["station_id"].lower()
        ]
    if time_slot and time_slot.strip().lower() not in ("", "all"):
        t = time_slot.strip().lower()
        filtered = [r for r in filtered if r["time_slot"].lower() == t]

    insights = []
    for r in filtered:
        base_score = int(r["score"])
        delta = _KARMA_SCORE_DELTA.get(r["station_name"].lower(), 0)
        score = min(100, max(0, base_score + delta))
        insights.append(
            CrowdInsightResponse(
                station_id=r["station_id"],
                station=r["station_name"],
                time_slot=r["time_slot"],
                day_type=r.get("day_type", "weekday"),
                score=score,
                category=_score_to_category(score),
                explanation=r.get("explanation", "Simulated crowd estimate for the selected time window."),
                smart_nudge=_build_smart_nudge(r["station_name"], r["time_slot"], score),
                data_source="Simulated + Commuter Karma" if delta else "Simulated",
                simulation=True,
            )
        )

    return CrowdListResponse(
        stations=all_stations,
        time_slots=all_slots,
        insights=insights,
        simulation=True,
    )


def submit_karma_report(req: CrowdKarmaReportRequest) -> CrowdKarmaReportResponse:
    key = req.station.strip().lower()
    bump = 10 if req.report_type == "platform_crowded" else 6
    _KARMA_SCORE_DELTA[key] = min(25, _KARMA_SCORE_DELTA.get(key, 0) + bump)

    labels = {
        "platform_crowded": "Platform congestion update recorded",
        "lift_out_of_order": "Lift/elevator outage alert logged for step-free routing",
        "gate_closed": "Exit gate closure logged",
    }
    return CrowdKarmaReportResponse(
        station=req.station,
        report_type=req.report_type,
        points_earned=15,
        message=f"+15 Pune Metro Green Points earned! {labels[req.report_type]} at {req.station}.",
        updated_score=min(100, 75 + _KARMA_SCORE_DELTA[key]),
        simulation=True,
    )
