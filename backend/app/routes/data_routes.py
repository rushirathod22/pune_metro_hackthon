from typing import Optional
from fastapi import APIRouter, Query

from app.services.metro_data_service import (
    get_all_stations,
    get_data_sources,
    get_operational_stations,
)
from app.services.pmpml_data_service import pmpml_data_service

router = APIRouter(tags=["Transport Data"])


@router.get("/stations")
def list_stations() -> dict:
    all_st = get_all_stations()
    return {
        "total": len(all_st),
        "operational_count": len(get_operational_stations()),
        "stations": all_st,
    }


@router.get("/stops")
def list_bus_stops(
    q: Optional[str] = Query(default=None, description="Optional stop name/ID filter"),
    lat: Optional[float] = Query(default=None, description="Optional latitude for proximity search"),
    lng: Optional[float] = Query(default=None, description="Optional longitude for proximity search"),
    radius_km: float = Query(default=1.2, ge=0.1, le=10.0),
    limit: int = Query(default=50, ge=1, le=200),
) -> dict:
    if lat is not None and lng is not None:
        stops = pmpml_data_service.find_nearest_stops(lat, lng, radius_km=radius_km, limit=limit)
    else:
        stops = pmpml_data_service.search_stops(query=q, limit=limit)
    return {
        "source_type": "COMMUNITY_DATA",
        "publisher": "BLRTransit",
        "count": len(stops),
        "stops": stops,
    }


@router.get("/routes/bus")
def list_bus_routes(
    q: Optional[str] = Query(default=None, description="Optional route short/long name filter"),
    limit: int = Query(default=100, ge=1, le=500),
) -> dict:
    routes = pmpml_data_service.list_bus_routes(query=q, limit=limit)
    return {
        "source_type": "COMMUNITY_DATA",
        "publisher": "BLRTransit",
        "count": len(routes),
        "routes": routes,
    }


@router.get("/data/quality")
def get_data_quality() -> dict:
    report = pmpml_data_service.get_quality_report()
    source = pmpml_data_service.get_source_metadata()
    return {
        "gtfs_db_available": pmpml_data_service.is_available(),
        "source": source,
        "quality_report": report,
    }


@router.get("/data/sources")
def list_data_sources() -> dict:
    sources = get_data_sources()
    return {"sources": sources}


@router.get("/data/coverage")
def get_data_coverage() -> dict:
    gtfs_avail = pmpml_data_service.is_available()
    report = pmpml_data_service.get_quality_report() or {}
    counts = report.get("counts", {})
    return {
        "city": "Pune, Maharashtra, India",
        "modes": {
            "metro": {
                "status": "OFFICIAL_SOURCE",
                "corridors": [
                    "Line 1 (Purple Line: PCMC - Swargate)",
                    "Line 2 (Aqua Line: Vanaz - Ramwadi)",
                    "Line 3 (Pink Line: Maan - District Court, 17 of 23 stations operational since 4 Nov 2026)",
                ],
                "interchange": "District Court / Civil Court (Lines 1, 2, and 3)",
                "schedule_feed": "UNAVAILABLE (static station sequence; timetable & fares not imported)",
            },
            "pmpml_bus": {
                "status": "COMMUNITY_DATA" if gtfs_avail else "UNAVAILABLE",
                "publisher": "BLRTransit" if gtfs_avail else None,
                "feed_window": "20261114–20270513" if gtfs_avail else None,
                "counts": counts if gtfs_avail else {},
                "note": (
                    "Community-maintained PMPML GTFS feed imported and validated in SQLite."
                    if gtfs_avail
                    else "No validated PMPML GTFS feed is imported."
                ),
            },
            "walking": {
                "status": "ESTIMATED",
                "method": "Coordinate-based pedestrian distance estimate (1.3x detour factor)",
            },
        },
    }
