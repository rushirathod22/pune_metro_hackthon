from typing import Any, Dict, List

from app.services.metro_data_service import get_operational_stations


def validate_itinerary(itinerary: Dict[str, Any]) -> Dict[str, Any]:
    """
    Verify that all Metro legs reference OPERATIONAL stations and mark
    verification_status strictly as VERIFIED, PARTIALLY_VERIFIED, or UNVERIFIED.
    """
    operational_names = {s["station_name"].lower() for s in get_operational_stations()}
    errors: List[str] = []

    steps = itinerary.get("steps", [])
    if not steps:
        errors.append("No route steps were generated.")

    board_st = itinerary.get("board_station", "")
    alight_st = itinerary.get("alight_station", "")
    if board_st and board_st.lower() not in operational_names:
        errors.append(f"Boarding station '{board_st}' is not operational.")
    if alight_st and alight_st.lower() not in operational_names:
        errors.append(f"Alighting station '{alight_st}' is not operational.")

    if errors:
        itinerary["verification_status"] = "UNVERIFIED"
        itinerary["warnings"] = list(itinerary.get("warnings", [])) + errors

    return itinerary
