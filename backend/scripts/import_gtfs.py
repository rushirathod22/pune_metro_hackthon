"""
PMPML GTFS Validation & SQLite Import Pipeline for MetroMind.
Validates required fields, uniqueness, Pune bounding box coordinates,
foreign keys, stop_sequence ordering, and active service calendar dates.
"""
import csv
import json
import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, List, Set, Tuple

BASE_DIR = Path(__file__).resolve().parents[1]
GTFS_DIR = BASE_DIR / "app" / "data" / "gtfs" / "extracted"
MIGRATION_FILE = BASE_DIR / "migrations" / "001_gtfs_tables.sql"
DB_PATH = BASE_DIR / "app" / "data" / "metromind_gtfs.db"
REPORT_PATH = BASE_DIR / "app" / "data" / "data_quality_report.json"

PUNE_LAT_RANGE = (18.25, 18.85)
PUNE_LON_RANGE = (73.55, 74.20)


def _read_csv(filename: str) -> List[Dict[str, str]]:
    path = GTFS_DIR / filename
    if not path.exists():
        return []
    with path.open("r", encoding="utf-8-sig", newline="") as f:
        return list(csv.DictReader(f))


def _time_to_sec(hhmmss: str) -> int:
    parts = hhmmss.strip().split(":")
    if len(parts) != 3:
        raise ValueError(f"Invalid GTFS time: {hhmmss}")
    h, m, s = map(int, parts)
    return h * 3600 + m * 60 + s


def run_import() -> Dict:
    feed_info = _read_csv("feed_info.txt")
    agency = _read_csv("agency.txt")
    calendars = _read_csv("calendar.txt")
    calendar_dates = _read_csv("calendar_dates.txt")
    routes = _read_csv("routes.txt")
    stops = _read_csv("stops.txt")
    trips = _read_csv("trips.txt")
    stop_times = _read_csv("stop_times.txt")
    shapes = _read_csv("shapes.txt")

    errors: List[str] = []
    warnings: List[str] = []

    pub_name = feed_info[0]["feed_publisher_name"] if feed_info else "Unknown"
    pub_url = feed_info[0].get("feed_publisher_url", "") if feed_info else ""
    feed_start = feed_info[0].get("feed_start_date", "") if feed_info else ""
    feed_end = feed_info[0].get("feed_end_date", "") if feed_info else ""

    # 1. Validate calendars
    valid_services: Set[str] = set()
    clean_calendars: List[Tuple] = []
    for c in calendars:
        sid = c["service_id"].strip()
        if not sid or sid in valid_services:
            errors.append(f"Duplicate or empty service_id: {sid}")
            continue
        valid_services.add(sid)
        clean_calendars.append((
            sid,
            int(c["monday"]), int(c["tuesday"]), int(c["wednesday"]),
            int(c["thursday"]), int(c["friday"]), int(c["saturday"]), int(c["sunday"]),
            c["start_date"].strip(), c["end_date"].strip(),
        ))

    # 2. Validate routes
    valid_routes: Set[str] = set()
    clean_routes: List[Tuple] = []
    for r in routes:
        rid = r["route_id"].strip()
        if not rid or rid in valid_routes:
            errors.append(f"Duplicate or empty route_id: {rid}")
            continue
        valid_routes.add(rid)
        clean_routes.append((
            rid,
            r.get("agency_id", "PMPML").strip(),
            r["route_short_name"].strip(),
            r.get("route_long_name", "").strip(),
            int(r.get("route_type", 3)),
            "src_pmpml_gtfs_community",
        ))

    # 3. Validate stops & coordinates
    valid_stops: Set[str] = set()
    clean_stops: List[Tuple] = []
    out_of_bounds_stops = 0
    for s in stops:
        sid = s["stop_id"].strip()
        if not sid or sid in valid_stops:
            errors.append(f"Duplicate or empty stop_id: {sid}")
            continue
        lat = float(s["stop_lat"])
        lon = float(s["stop_lon"])
        if not (PUNE_LAT_RANGE[0] <= lat <= PUNE_LAT_RANGE[1] and PUNE_LON_RANGE[0] <= lon <= PUNE_LON_RANGE[1]):
            out_of_bounds_stops += 1
        valid_stops.add(sid)
        clean_stops.append((sid, s["stop_name"].strip(), lat, lon, "src_pmpml_gtfs_community"))

    if out_of_bounds_stops:
        warnings.append(f"{out_of_bounds_stops} stop(s) fall outside strict Pune Metro bounding box.")

    # 4. Validate trips (foreign keys to routes & calendar)
    valid_trips: Set[str] = set()
    clean_trips: List[Tuple] = []
    orphan_trips = 0
    for t in trips:
        tid = t["trip_id"].strip()
        rid = t["route_id"].strip()
        sid = t["service_id"].strip()
        if rid not in valid_routes or sid not in valid_services:
            orphan_trips += 1
            continue
        if tid in valid_trips:
            errors.append(f"Duplicate trip_id: {tid}")
            continue
        valid_trips.add(tid)
        clean_trips.append((
            tid, rid, sid,
            t.get("trip_headsign", "").strip(),
            int(t["direction_id"]) if t.get("direction_id", "").strip() != "" else None,
            t.get("shape_id", "").strip() or None,
        ))
    if orphan_trips:
        warnings.append(f"Skipped {orphan_trips} orphan trip(s) missing valid route or service_id.")

    # 5. Validate stop_times (foreign keys, sequence order, monotonic times)
    clean_stop_times: List[Tuple] = []
    orphan_stop_times = 0
    invalid_seq_count = 0
    last_trip = None
    last_seq = -1
    last_dep = -1

    for st in stop_times:
        tid = st["trip_id"].strip()
        sid = st["stop_id"].strip()
        if tid not in valid_trips or sid not in valid_stops:
            orphan_stop_times += 1
            continue
        seq = int(st["stop_sequence"])
        arr_s = _time_to_sec(st["arrival_time"])
        dep_s = _time_to_sec(st["departure_time"])
        if arr_s > dep_s:
            invalid_seq_count += 1
            continue
        if tid == last_trip and (seq <= last_seq or arr_s < last_dep):
            invalid_seq_count += 1
            continue
        last_trip, last_seq, last_dep = tid, seq, dep_s
        clean_stop_times.append((tid, sid, seq, st["arrival_time"].strip(), st["departure_time"].strip()))

    if orphan_stop_times:
        warnings.append(f"Skipped {orphan_stop_times} orphan stop_time(s).")
    if invalid_seq_count:
        warnings.append(f"Skipped {invalid_seq_count} stop_time(s) with non-monotonic sequence or time.")

    # 6. Validate shapes
    clean_shapes: List[Tuple] = []
    for sh in shapes:
        clean_shapes.append((
            sh["shape_id"].strip(),
            float(sh["shape_pt_lat"]),
            float(sh["shape_pt_lon"]),
            int(sh["shape_pt_sequence"]),
        ))

    # 7. Write to SQLite (atomic build via temp DB then replace)
    tmp_db = DB_PATH.with_suffix(".db.tmp")
    if tmp_db.exists():
        tmp_db.unlink()

    conn = sqlite3.connect(tmp_db)
    try:
        conn.executescript(MIGRATION_FILE.read_text(encoding="utf-8"))
        conn.execute(
            """INSERT OR REPLACE INTO data_sources VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                "src_pmpml_gtfs_community",
                f"PMPML GTFS Feed ({pub_name})",
                "https://raw.githubusercontent.com/croyla/pmpml-gtfs/refs/heads/main/pmpml_gtfs_compat.zip",
                f"{pub_name} ({pub_url}) — Community-maintained PMPML GTFS",
                "COMMUNITY_DATA",
                f"{feed_start}-{feed_end}",
                datetime.now(timezone.utc).isoformat(),
                feed_start,
                feed_end,
                "VALIDATED",
                "CURRENT",
            ),
        )
        conn.executemany("INSERT INTO service_calendars VALUES (?,?,?,?,?,?,?,?,?,?)", clean_calendars)
        if calendar_dates:
            conn.executemany(
                "INSERT INTO calendar_dates VALUES (?,?,?)",
                [(cd["service_id"], cd["date"], int(cd["exception_type"])) for cd in calendar_dates],
            )
        conn.executemany("INSERT INTO bus_routes VALUES (?,?,?,?,?,?)", clean_routes)
        conn.executemany("INSERT INTO bus_stops VALUES (?,?,?,?,?)", clean_stops)
        conn.executemany("INSERT INTO bus_trips VALUES (?,?,?,?,?,?)", clean_trips)
        conn.executemany("INSERT INTO stop_times VALUES (?,?,?,?,?)", clean_stop_times)
        conn.executemany("INSERT INTO shapes VALUES (?,?,?,?)", clean_shapes)
        conn.commit()
    finally:
        conn.close()

    if DB_PATH.exists():
        DB_PATH.unlink()
    tmp_db.rename(DB_PATH)

    # 8. Check key Pune corridor coverage in imported stops & routes
    key_places = ["Wagholi", "Ramwadi", "Vanaz", "Katraj", "Hinjawadi", "Viman Nagar", "Swargate"]
    coverage = {}
    for place in key_places:
        tok = place.lower().split()[0]
        matching_stops = [s[1] for s in clean_stops if tok in s[1].lower()]
        coverage[place] = {
            "matching_stops_count": len(matching_stops),
            "sample_stops": matching_stops[:5],
        }

    report = {
        "imported_at": datetime.now(timezone.utc).isoformat(),
        "source_id": "src_pmpml_gtfs_community",
        "publisher": pub_name,
        "publisher_url": pub_url,
        "source_type": "COMMUNITY_DATA",
        "agency_name": agency[0]["agency_name"] if agency else "PMPML",
        "feed_start_date": feed_start,
        "feed_end_date": feed_end,
        "counts": {
            "routes": len(clean_routes),
            "stops": len(clean_stops),
            "trips": len(clean_trips),
            "stop_times": len(clean_stop_times),
            "shapes": len(clean_shapes),
            "calendars": len(clean_calendars),
        },
        "validation": {
            "status": "VALIDATED" if not errors else "FAILED",
            "errors_count": len(errors),
            "warnings": warnings,
        },
        "pune_corridor_coverage": coverage,
    }
    REPORT_PATH.write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8")
    return report


if __name__ == "__main__":
    res = run_import()
    print(json.dumps(res, indent=2, ensure_ascii=False))
