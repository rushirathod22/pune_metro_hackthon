import math
from typing import Any, Dict, List, Optional, Tuple

from app.utils.data_loader import load_json_dataset

# Known Pune localities outside immediate Metro station footprints
PUNE_LOCALITIES: Dict[str, Tuple[float, float]] = {
    "katraj": (18.4529, 73.8652),
    "hinjawadi phase 1": (18.5913, 73.7389),
    "hinjawadi": (18.5913, 73.7389),
    "hinjewadi": (18.5913, 73.7389),
    "wagholi": (18.5808, 73.9787),
    "viman nagar": (18.5679, 73.9143),
    "kharadi": (18.5515, 73.9348),
    "hadapsar": (18.5089, 73.9259),
    "magarpatta": (18.5158, 73.9272),
    "baner": (18.5590, 73.7868),
    "balewadi": (18.5742, 73.7796),
    "wakad": (18.5987, 73.7615),
    "aundh": (18.5580, 73.8075),
    "kothrud": (18.5074, 73.8077),
}


def haversine_km(c1: Tuple[float, float], c2: Tuple[float, float]) -> float:
    r = 6371.0
    lat1, lon1 = map(math.radians, c1)
    lat2, lon2 = map(math.radians, c2)
    dlat = lat2 - lat1
    dlon = lon2 - lon1
    a = math.sin(dlat / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin(dlon / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


def walking_distance_m(c1: Tuple[float, float], c2: Tuple[float, float]) -> int:
    # 1.3x pedestrian street detour factor
    return round(haversine_km(c1, c2) * 1000 * 1.3)


def walking_minutes(distance_m: int) -> int:
    # Average 4.5 km/h (~75 m/min)
    return max(1, round(distance_m / 75.0))


def get_data_sources() -> List[Dict[str, Any]]:
    return load_json_dataset("data_sources.json")


def get_all_stations() -> List[Dict[str, Any]]:
    return load_json_dataset("metro_stations.json")


def get_operational_stations() -> List[Dict[str, Any]]:
    return [s for s in get_all_stations() if s.get("operational_status") == "OPERATIONAL"]


def resolve_location(query: str) -> Dict[str, Any]:
    """Resolve a user-entered location to an operational Metro station or known Pune locality."""
    cleaned = query.lower().replace(", pune", "").replace("pune", "").strip()
    stations = get_all_stations()

    # Check exact match first (prefer OPERATIONAL stations over proposed/under-construction)
    ordered = sorted(stations, key=lambda s: 0 if s.get("operational_status") == "OPERATIONAL" else 1)
    for st in ordered:
        names = [st["station_name"].lower()] + [a.lower() for a in st.get("alt_names", [])]
        if any(cleaned == n for n in names):
            return {
                "query": query,
                "name": st["station_name"],
                "coords": (st["lat"], st["lng"]),
                "matched_station": st,
                "is_metro_station": True,
                "operational_status": st["operational_status"],
            }

    # Check substring match against stations (avoid matching "katraj" to "Katraj Metro (Proposed)")
    for st in ordered:
        if st.get("operational_status") != "OPERATIONAL" and "proposed" not in cleaned and "metro" not in cleaned:
            continue
        names = [st["station_name"].lower()] + [a.lower() for a in st.get("alt_names", [])]
        if any(len(cleaned) >= 4 and (cleaned in n or n in cleaned) for n in names):
            return {
                "query": query,
                "name": st["station_name"],
                "coords": (st["lat"], st["lng"]),
                "matched_station": st,
                "is_metro_station": True,
                "operational_status": st["operational_status"],
            }

    # Check known Pune localities
    for loc_key, coords in PUNE_LOCALITIES.items():
        if loc_key in cleaned or (len(cleaned) >= 4 and cleaned in loc_key):
            return {
                "query": query,
                "name": query.strip(),
                "coords": coords,
                "matched_station": None,
                "is_metro_station": False,
                "operational_status": "LOCALITY",
            }

    return {
        "query": query,
        "name": query.strip(),
        "coords": None,
        "matched_station": None,
        "is_metro_station": False,
        "operational_status": "UNKNOWN",
    }


def find_nearest_operational_station(coords: Tuple[float, float], corridor_id: Optional[str] = None) -> Tuple[Dict[str, Any], float]:
    candidates = get_operational_stations()
    if corridor_id:
        candidates = [s for s in candidates if s["corridor_id"] == corridor_id]
    best = min(candidates, key=lambda s: haversine_km(coords, (s["lat"], s["lng"])))
    dist_km = haversine_km(coords, (best["lat"], best["lng"]))
    return best, dist_km
