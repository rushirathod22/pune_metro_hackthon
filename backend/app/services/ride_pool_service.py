from typing import List

from app.schemas.transit import RidePoolMatch, RidePoolRequest, RidePoolResponse
from app.utils.data_loader import load_json_dataset


def _time_to_minutes(hhmm: str) -> int | None:
    try:
        part = hhmm.strip().split("-")[0].strip()
        h, m = part.split(":")
        return int(h) * 60 + int(m)
    except (ValueError, IndexError):
        return None


def match_ride_pool(req: RidePoolRequest) -> RidePoolResponse:
    commuters = load_json_dataset("commuters.json")
    dest_q = req.destination.strip().lower()
    station_q = req.station.strip().lower()
    req_mins = _time_to_minutes(req.departure_time)

    matches: List[RidePoolMatch] = []
    for c in commuters:
        if req.women_only and not c.get("women_only", False):
            continue
        if req.verified_org_only and not c.get("verified_org"):
            continue

        c_dest = c["destination_area"].lower()
        c_station = c["origin_station"].lower()

        dest_tokens = [tok for tok in dest_q.split() if len(tok) > 2]
        dest_match = dest_q in c_dest or c_dest in dest_q or any(tok in c_dest for tok in dest_tokens)
        if not dest_match:
            continue

        if station_q and station_q not in ("all", "any") and station_q not in c_station and c_station not in station_q:
            continue

        c_mins = _time_to_minutes(c["departure_window"])
        if req_mins is not None and c_mins is not None and abs(req_mins - c_mins) > 60:
            continue

        if int(c.get("seats", 0)) < 1:
            continue

        total_fare = int(c.get("estimated_total_fare_inr", 150))
        solo_fare = int(c.get("estimated_solo_fare_inr", total_fare))
        split_count = 2 + (1 if int(c.get("seats", 1)) > 1 else 0)
        individual_cost = max(20, round(total_fare / split_count))
        savings = max(0, solo_fare - individual_cost)

        matches.append(
            RidePoolMatch(
                commuter_id=c["commuter_id"],
                display_label=c.get("display_label", "Simulated Commuter"),
                origin_station=c["origin_station"],
                destination_area=c["destination_area"],
                departure_window=c["departure_window"],
                seats_available=int(c["seats"]),
                mode=c.get("mode", "Shared Auto / Cab"),
                estimated_individual_cost_inr=individual_cost,
                estimated_solo_cost_inr=solo_fare,
                estimated_savings_inr=savings,
                match_reason=f"Similar destination ({c['destination_area']}) & compatible window ({c['departure_window']}).",
                women_only=bool(c.get("women_only", False)),
                verified_org=c.get("verified_org"),
                pickup_gate=c.get("pickup_gate", "Gate 2 (Covered Pickup Bay)"),
                source="simulated",
            )
        )

    msg = (
        f"Found {len(matches)} simulated commuter match(es) for {req.destination}. No real passenger matching or booking is performed."
        if matches
        else "No matching simulated commuters were found for this destination and time window."
    )

    return RidePoolResponse(
        matches=matches,
        message=msg,
        data_source="Simulated commuters",
        simulation=True,
    )
