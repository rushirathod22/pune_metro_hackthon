"""PMPML GTFS Data Service.

Queries the validated SQLite GTFS database (`metromind_gtfs.db`) imported from
the community-maintained BLRTransit PMPML GTFS feed. Strictly enforces:
  1. Geographic proximity matching (never naive substring matching)
  2. Active service calendar validation for the requested travel date
  3. Directional stop ordering (board stop_sequence < alight stop_sequence)
  4. Transparent source attribution (COMMUNITY_DATA, never official PMPML)
"""
from __future__ import annotations

import json
import math
import sqlite3
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple


DATA_DIR = Path(__file__).resolve().parent.parent / "data"
GTFS_DB_PATH = DATA_DIR / "metromind_gtfs.db"
QUALITY_REPORT_PATH = DATA_DIR / "data_quality_report.json"

WEEKDAY_COLS = [
    "monday",
    "tuesday",
    "wednesday",
    "thursday",
    "friday",
    "saturday",
    "sunday",
]


def _haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


def _parse_gtfs_time_minutes(time_str: Optional[str]) -> Optional[int]:
    if not time_str:
        return None
    parts = time_str.strip().split(":")
    if len(parts) < 2:
        return None
    try:
        hours = int(parts[0])
        minutes = int(parts[1])
        return hours * 60 + minutes
    except ValueError:
        return None


def _format_gtfs_time(time_str: Optional[str]) -> str:
    if not time_str:
        return "Scheduled"
    parts = time_str.strip().split(":")
    if len(parts) >= 2:
        return f"{parts[0].zfill(2)}:{parts[1].zfill(2)}"
    return time_str


class PMPMLDataService:
    """Read-only query service over the imported PMPML GTFS SQLite database."""

    def __init__(self, db_path: Path = GTFS_DB_PATH) -> None:
        self.db_path = db_path

    def is_available(self) -> bool:
        return self.db_path.exists() and self.db_path.is_file()

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(str(self.db_path), timeout=5.0)
        conn.row_factory = sqlite3.Row
        return conn

    def get_source_metadata(self) -> Optional[Dict[str, Any]]:
        if not self.is_available():
            return None
        with self._connect() as conn:
            row = conn.execute(
                "SELECT * FROM data_sources ORDER BY fetched_at DESC LIMIT 1"
            ).fetchone()
            return dict(row) if row else None

    def get_quality_report(self) -> Optional[Dict[str, Any]]:
        if not QUALITY_REPORT_PATH.exists():
            return None
        try:
            with open(QUALITY_REPORT_PATH, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception:
            return None

    def get_active_service_ids(self, target_date: Optional[datetime] = None) -> List[str]:
        """Return GTFS service_ids active on `target_date` (defaults to today)."""
        if not self.is_available():
            return []
        dt = target_date or datetime.now()
        ymd = dt.strftime("%Y%m%d")
        weekday_col = WEEKDAY_COLS[dt.weekday()]

        with self._connect() as conn:
            rows = conn.execute(
                f"""
                SELECT service_id
                FROM service_calendars
                WHERE start_date <= ? AND end_date >= ? AND {weekday_col} = 1
                """,
                (ymd, ymd),
            ).fetchall()
            active = {r["service_id"] for r in rows}

            # Apply calendar_dates exceptions if any exist
            exc_rows = conn.execute(
                "SELECT service_id, exception_type FROM calendar_dates WHERE date = ?",
                (ymd,),
            ).fetchall()
            for r in exc_rows:
                if r["exception_type"] == 1:
                    active.add(r["service_id"])
                elif r["exception_type"] == 2:
                    active.discard(r["service_id"])

            return sorted(active)

    def find_nearest_stops(
        self,
        lat: float,
        lng: float,
        radius_km: float = 1.2,
        limit: int = 12,
    ) -> List[Dict[str, Any]]:
        """Find bus stops within `radius_km` of (lat, lng), ordered by distance."""
        if not self.is_available():
            return []

        lat_delta = radius_km / 111.0
        cos_lat = max(0.2, math.cos(math.radians(lat)))
        lng_delta = radius_km / (111.0 * cos_lat)

        with self._connect() as conn:
            rows = conn.execute(
                """
                SELECT gtfs_stop_id, stop_name, latitude, longitude, source_id
                FROM bus_stops
                WHERE latitude BETWEEN ? AND ?
                  AND longitude BETWEEN ? AND ?
                """,
                (lat - lat_delta, lat + lat_delta, lng - lng_delta, lng + lng_delta),
            ).fetchall()

        results: List[Dict[str, Any]] = []
        for r in rows:
            dist = _haversine_km(lat, lng, r["latitude"], r["longitude"])
            if dist <= radius_km:
                item = dict(r)
                item["distance_km"] = round(dist, 3)
                results.append(item)

        results.sort(key=lambda x: x["distance_km"])
        return results[:limit]

    def search_stops(self, query: Optional[str] = None, limit: int = 50) -> List[Dict[str, Any]]:
        if not self.is_available():
            return []
        with self._connect() as conn:
            if query and query.strip():
                pattern = f"%{query.strip()}%"
                rows = conn.execute(
                    """
                    SELECT gtfs_stop_id, stop_name, latitude, longitude, source_id
                    FROM bus_stops
                    WHERE stop_name LIKE ? OR gtfs_stop_id LIKE ?
                    ORDER BY stop_name
                    LIMIT ?
                    """,
                    (pattern, pattern, limit),
                ).fetchall()
            else:
                rows = conn.execute(
                    """
                    SELECT gtfs_stop_id, stop_name, latitude, longitude, source_id
                    FROM bus_stops
                    ORDER BY stop_name
                    LIMIT ?
                    """,
                    (limit,),
                ).fetchall()
        return [dict(r) for r in rows]

    def list_bus_routes(self, query: Optional[str] = None, limit: int = 100) -> List[Dict[str, Any]]:
        if not self.is_available():
            return []
        with self._connect() as conn:
            if query and query.strip():
                pattern = f"%{query.strip()}%"
                rows = conn.execute(
                    """
                    SELECT r.gtfs_route_id, r.agency_id, r.route_short_name,
                           r.route_long_name, r.route_type, r.source_id,
                           COUNT(t.gtfs_trip_id) AS trip_count
                    FROM bus_routes r
                    LEFT JOIN bus_trips t ON t.route_id = r.gtfs_route_id
                    WHERE r.route_short_name LIKE ? OR r.route_long_name LIKE ?
                    GROUP BY r.gtfs_route_id
                    ORDER BY r.route_short_name
                    LIMIT ?
                    """,
                    (pattern, pattern, limit),
                ).fetchall()
            else:
                rows = conn.execute(
                    """
                    SELECT r.gtfs_route_id, r.agency_id, r.route_short_name,
                           r.route_long_name, r.route_type, r.source_id,
                           COUNT(t.gtfs_trip_id) AS trip_count
                    FROM bus_routes r
                    LEFT JOIN bus_trips t ON t.route_id = r.gtfs_route_id
                    GROUP BY r.gtfs_route_id
                    ORDER BY r.route_short_name
                    LIMIT ?
                    """,
                    (limit,),
                ).fetchall()
        return [dict(r) for r in rows]

    def find_direct_bus_connection(
        self,
        orig_coords: Tuple[float, float],
        dest_coords: Tuple[float, float],
        target_date: Optional[datetime] = None,
        radius_km: float = 1.2,
    ) -> Optional[Dict[str, Any]]:
        """Find a verified direct GTFS bus connection between two coordinates.

        Selects the best active trip where a boarding stop near `orig_coords`
        precedes an alighting stop near `dest_coords` (`stop_sequence` strictly
        increasing), minimizing total walk + ride time.
        """
        if not self.is_available():
            return None

        active_services = self.get_active_service_ids(target_date)
        if not active_services:
            return None

        board_stops = self.find_nearest_stops(orig_coords[0], orig_coords[1], radius_km=radius_km, limit=12)
        alight_stops = self.find_nearest_stops(dest_coords[0], dest_coords[1], radius_km=radius_km, limit=12)
        if not board_stops or not alight_stops:
            return None

        board_map = {s["gtfs_stop_id"]: s for s in board_stops}
        alight_map = {s["gtfs_stop_id"]: s for s in alight_stops}
        board_ids = list(board_map.keys())
        alight_ids = list(alight_map.keys())

        board_ph = ",".join("?" for _ in board_ids)
        alight_ph = ",".join("?" for _ in alight_ids)
        svc_ph = ",".join("?" for _ in active_services)

        sql = f"""
            SELECT
                r.gtfs_route_id,
                r.route_short_name,
                r.route_long_name,
                t.gtfs_trip_id,
                t.service_id,
                t.trip_headsign,
                b.stop_id AS board_stop_id,
                b.stop_sequence AS board_seq,
                b.departure_time AS board_departure,
                a.stop_id AS alight_stop_id,
                a.stop_sequence AS alight_seq,
                a.arrival_time AS alight_arrival
            FROM stop_times b
            JOIN stop_times a
              ON b.trip_id = a.trip_id
             AND b.stop_sequence < a.stop_sequence
            JOIN bus_trips t ON t.gtfs_trip_id = b.trip_id
            JOIN bus_routes r ON r.gtfs_route_id = t.route_id
            WHERE b.stop_id IN ({board_ph})
              AND a.stop_id IN ({alight_ph})
              AND t.service_id IN ({svc_ph})
            LIMIT 2000
        """
        params = board_ids + alight_ids + active_services

        with self._connect() as conn:
            rows = conn.execute(sql, params).fetchall()

        if not rows:
            return None

        # Score candidates: prefer shorter walk distance + reasonable ride duration
        dt = target_date or datetime.now()
        now_mins = dt.hour * 60 + dt.minute

        best_candidate: Optional[Dict[str, Any]] = None
        best_score = float("inf")

        for row in rows:
            b_stop = board_map[row["board_stop_id"]]
            a_stop = alight_map[row["alight_stop_id"]]
            walk_km = b_stop["distance_km"] + a_stop["distance_km"]

            dep_min = _parse_gtfs_time_minutes(row["board_departure"])
            arr_min = _parse_gtfs_time_minutes(row["alight_arrival"])
            if dep_min is not None and arr_min is not None and arr_min >= dep_min:
                ride_min = max(5, arr_min - dep_min)
            else:
                direct_km = _haversine_km(
                    b_stop["latitude"], b_stop["longitude"],
                    a_stop["latitude"], a_stop["longitude"],
                )
                ride_min = max(8, round(direct_km * 3.5))

            # Prefer trips departing soon after current time (if scheduled), else any
            wait_penalty = 0.0
            if dep_min is not None:
                delta = dep_min - now_mins
                if 0 <= delta <= 120:
                    wait_penalty = delta * 0.15
                elif delta < 0:
                    wait_penalty = 25.0
                else:
                    wait_penalty = 15.0 + delta * 0.05

            score = walk_km * 12.0 + ride_min + wait_penalty
            if score < best_score:
                best_score = score
                best_candidate = {
                    "route_id": row["gtfs_route_id"],
                    "route_short_name": row["route_short_name"] or row["gtfs_route_id"],
                    "route_long_name": row["route_long_name"] or "",
                    "trip_id": row["gtfs_trip_id"],
                    "service_id": row["service_id"],
                    "trip_headsign": row["trip_headsign"] or "",
                    "board_stop_id": b_stop["gtfs_stop_id"],
                    "board_stop_name": b_stop["stop_name"],
                    "board_walk_km": b_stop["distance_km"],
                    "board_departure_time": _format_gtfs_time(row["board_departure"]),
                    "alight_stop_id": a_stop["gtfs_stop_id"],
                    "alight_stop_name": a_stop["stop_name"],
                    "alight_walk_km": a_stop["distance_km"],
                    "alight_arrival_time": _format_gtfs_time(row["alight_arrival"]),
                    "stop_count": int(row["alight_seq"]) - int(row["board_seq"]),
                    "duration_minutes": ride_min,
                    "source_type": "COMMUNITY_DATA",
                    "publisher": "BLRTransit",
                }

        return best_candidate


pmpml_data_service = PMPMLDataService()
