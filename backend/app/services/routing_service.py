from collections import deque
from typing import Any, Dict, List, Optional, Tuple

from app.schemas.journey import JourneyPlanRequest, JourneyStep
from app.services.pmpml_data_service import pmpml_data_service
from app.services.metro_data_service import (
    find_nearest_operational_station,
    get_operational_stations,
    haversine_km,
    resolve_location,
    walking_distance_m,
    walking_minutes,
)

# Maximum realistic walking access radius to board an operational Metro station (1.8 km)
MAX_WALK_ACCESS_KM = 1.8


def _build_gtfs_bus_steps(
    orig_coords: Tuple[float, float],
    dest_coords: Tuple[float, float],
    orig_label: str,
    dest_label: str,
) -> Tuple[List[JourneyStep], bool, Optional[Dict[str, Any]]]:
    """Query the imported PMPML GTFS SQLite database for a real scheduled bus leg."""
    bus = pmpml_data_service.find_direct_bus_connection(orig_coords, dest_coords)
    if not bus:
        return [], False, None

    bus_steps: List[JourneyStep] = []
    board_walk_m = round(bus["board_walk_km"] * 1000)
    if board_walk_m > 50:
        bus_steps.append(
            JourneyStep(
                mode="walking",
                title=f"Walk to {bus['board_stop_name']} Bus Stop",
                instruction=(
                    f"Walk ~{board_walk_m} m ({walking_minutes(board_walk_m)} min est.) "
                    f"from {orig_label} to {bus['board_stop_name']}."
                ),
                cost_inr=0,
                duration_minutes=walking_minutes(board_walk_m),
                source_status="verified",
            )
        )

    headsign = bus["trip_headsign"] or bus["alight_stop_name"]
    route_desc = f" ({bus['route_long_name']})" if bus.get("route_long_name") else ""
    bus_steps.append(
        JourneyStep(
            mode="bus",
            title=f"PMPML Bus {bus['route_short_name']}: {bus['board_stop_name']} → {bus['alight_stop_name']}",
            instruction=(
                f"Board PMPML Route {bus['route_short_name']}{route_desc} at {bus['board_stop_name']} "
                f"(dep. {bus['board_departure_time']}) towards {headsign}, "
                f"travelling {bus['stop_count']} stop(s) to {bus['alight_stop_name']} "
                f"(arr. {bus['alight_arrival_time']}). [Source: COMMUNITY_DATA / BLRTransit GTFS]"
            ),
            cost_inr=None,
            duration_minutes=bus["duration_minutes"],
            source_status="verified",
        )
    )

    alight_walk_m = round(bus["alight_walk_km"] * 1000)
    if alight_walk_m > 50:
        bus_steps.append(
            JourneyStep(
                mode="walking",
                title=f"Walk to {dest_label}",
                instruction=(
                    f"Alight at {bus['alight_stop_name']} and walk ~{alight_walk_m} m "
                    f"({walking_minutes(alight_walk_m)} min est.) to {dest_label}."
                ),
                cost_inr=0,
                duration_minutes=walking_minutes(alight_walk_m),
                source_status="verified",
            )
        )

    return bus_steps, True, bus


def _build_metro_graph() -> Tuple[Dict[str, Dict[str, Any]], Dict[str, List[Tuple[str, str]]]]:
    """
    Build a unified multi-line graph over all OPERATIONAL Pune Metro stations
    (Line 1 Purple, Line 2 Aqua, Line 3 Pink) with interchange edges at shared canonical_ids.
    """
    operational = get_operational_stations()
    by_id: Dict[str, Dict[str, Any]] = {s["station_id"]: s for s in operational}
    adj: Dict[str, List[Tuple[str, str]]] = {s["station_id"]: [] for s in operational}

    # 1. Intra-corridor rail edges ordered by sequence
    by_corridor: Dict[str, List[Dict[str, Any]]] = {}
    for s in operational:
        by_corridor.setdefault(s["corridor_id"], []).append(s)

    corridor_termini: Dict[str, Tuple[str, str]] = {}
    for cid, st_list in by_corridor.items():
        st_list.sort(key=lambda x: int(x["sequence"]))
        corridor_termini[cid] = (st_list[0]["station_name"], st_list[-1]["station_name"])
        for i in range(len(st_list) - 1):
            a, b = st_list[i]["station_id"], st_list[i + 1]["station_id"]
            adj[a].append((b, "METRO"))
            adj[b].append((a, "METRO"))

    # 2. Interchange edges between stations sharing the same canonical_id (e.g. DISTRICT_COURT_PUNE)
    by_canonical: Dict[str, List[str]] = {}
    for s in operational:
        cid = s.get("canonical_id", s["station_id"])
        by_canonical.setdefault(cid, []).append(s["station_id"])

    for _, ids in by_canonical.items():
        if len(ids) > 1:
            for i in range(len(ids)):
                for j in range(i + 1, len(ids)):
                    adj[ids[i]].append((ids[j], "INTERCHANGE"))
                    adj[ids[j]].append((ids[i], "INTERCHANGE"))

    return by_id, adj


def _shortest_metro_path(
    start_ids: List[str],
    goal_canonical_id: str,
    by_id: Dict[str, Dict[str, Any]],
    adj: Dict[str, List[Tuple[str, str]]],
) -> Optional[List[Tuple[str, Optional[str]]]]:
    """
    Find the shortest path (minimizing transfers first, then stops) across all 3 Metro lines.
    Returns a list of (station_id, edge_type_used_to_reach_it).
    """
    # Use 0-1 BFS / Dijkstra-like queue prioritizing fewer transfers, then fewer hops
    queue = deque()
    best: Dict[str, Tuple[int, int]] = {}
    parent: Dict[str, Tuple[Optional[str], Optional[str]]] = {}

    for sid in start_ids:
        best[sid] = (0, 0)
        parent[sid] = (None, None)
        queue.append((0, 0, sid))

    goal_sid: Optional[str] = None
    while queue:
        transfers, hops, curr = queue.popleft()
        if (transfers, hops) > best.get(curr, (999, 999)):
            continue
        if by_id[curr].get("canonical_id") == goal_canonical_id:
            goal_sid = curr
            break

        for nxt, edge_type in adj.get(curr, []):
            nt = transfers + (1 if edge_type == "INTERCHANGE" else 0)
            nh = hops + 1
            if (nt, nh) < best.get(nxt, (999, 999)):
                best[nxt] = (nt, nh)
                parent[nxt] = (curr, edge_type)
                if edge_type == "INTERCHANGE":
                    queue.append((nt, nh, nxt))
                else:
                    queue.appendleft((nt, nh, nxt))

    if not goal_sid:
        return None

    path: List[Tuple[str, Optional[str]]] = []
    curr: Optional[str] = goal_sid
    while curr is not None:
        prev, etype = parent[curr]
        path.append((curr, etype))
        curr = prev
    path.reverse()
    return path


def _compress_path_to_legs(
    path: List[Tuple[str, Optional[str]]],
    by_id: Dict[str, Dict[str, Any]],
    accessibility: bool = False,
) -> List[JourneyStep]:
    """Convert raw station-by-station path into clean Metro & Interchange JourneySteps."""
    # Group consecutive METRO hops on the same corridor; emit INTERCHANGE hops separately
    corridor_termini: Dict[str, Tuple[str, str]] = {}
    by_corridor: Dict[str, List[Dict[str, Any]]] = {}
    for s in by_id.values():
        by_corridor.setdefault(s["corridor_id"], []).append(s)
    for cid, st_list in by_corridor.items():
        st_list.sort(key=lambda x: int(x["sequence"]))
        corridor_termini[cid] = (st_list[0]["station_name"], st_list[-1]["station_name"])

    steps: List[JourneyStep] = []
    i = 0
    while i < len(path) - 1:
        curr_sid = path[i][0]
        next_sid, edge_type = path[i + 1]

        if edge_type == "INTERCHANGE":
            from_st = by_id[curr_sid]
            to_st = by_id[next_sid]
            steps.append(
                JourneyStep(
                    mode="walking",
                    title=f"Interchange at {from_st['station_name']}",
                    instruction=(
                        f"Walk inside {from_st['station_name']} interchange from "
                        f"{from_st['corridor_name']} platform to {to_st['corridor_name']} platform."
                    ),
                    cost_inr=0,
                    duration_minutes=None,  # Do not invent exact transfer schedule
                    source_status="verified",
                )
            )
            i += 1
            continue

        # Accumulate consecutive METRO hops on same corridor
        board_st = by_id[curr_sid]
        j = i + 1
        while j < len(path) and path[j][1] == "METRO" and by_id[path[j][0]]["corridor_id"] == board_st["corridor_id"]:
            j += 1
        alight_st = by_id[path[j - 1][0]]
        stops = abs(int(alight_st["sequence"]) - int(board_st["sequence"]))
        t_start, t_end = corridor_termini[board_st["corridor_id"]]
        direction = t_end if int(alight_st["sequence"]) > int(board_st["sequence"]) else t_start
        coach_hint = (
            f" Prefer middle coach (Coach 2) for step-free lift access at {alight_st['station_name']}."
            if accessibility
            else ""
        )
        steps.append(
            JourneyStep(
                mode="metro",
                title=f"{board_st['corridor_name']}: {board_st['station_name']} → {alight_st['station_name']}",
                instruction=(
                    f"Board {board_st['corridor_name']} at {board_st['station_name']} towards {direction}, "
                    f"travelling {stops} stop(s) to {alight_st['station_name']} (schedule unavailable).{coach_hint}"
                ),
                cost_inr=None,
                duration_minutes=None,
                source_status="verified",
            )
        )
        i = j - 1

    return steps


def compute_verified_itinerary(req: JourneyPlanRequest) -> Dict[str, Any]:
    """
    Unified 3-line Pune Metro graph router (Line 1 Purple, Line 2 Aqua, Line 3 Pink).
    Never invents bus numbers, schedules, durations, or fares.
    """
    orig = resolve_location(req.origin)
    dest = resolve_location(req.destination)
    is_acc = req.preferences.accessibility or req.preferences.minimize_walking

    warnings: List[str] = []
    steps: List[JourneyStep] = []

    if orig["coords"] is None or dest["coords"] is None:
        return {
            "verification_status": "UNVERIFIED",
            "data_status": "LOCATION_UNRESOLVED",
            "warnings": [
                "One or both locations could not be resolved to verified Pune Metro stations or known localities."
            ],
            "steps": [
                JourneyStep(
                    mode="walking",
                    title="Location Verification Required",
                    instruction=f"Could not verify transit coverage between {req.origin} and {req.destination}.",
                    source_status="unverified",
                )
            ],
            "coach_guidance": None,
            "footpath_warnings": [],
        }

    # Explicitly reject proposed / under-construction stations as operational destinations
    non_op_errors = []
    if orig.get("operational_status") in ("UNDER_CONSTRUCTION", "PROPOSED"):
        non_op_errors.append(
            f"{orig['name']} is currently {orig['operational_status']} and cannot be used as an operational metro station."
        )
    if dest.get("operational_status") in ("UNDER_CONSTRUCTION", "PROPOSED"):
        non_op_errors.append(
            f"{dest['name']} is currently {dest['operational_status']} and cannot be used as an operational metro station."
        )
    if non_op_errors:
        return {
            "verification_status": "UNVERIFIED",
            "data_status": "NON_OPERATIONAL_STATION",
            "warnings": non_op_errors,
            "steps": [
                JourneyStep(
                    mode="walking",
                    title="Non-Operational Station Selected",
                    instruction=" ".join(non_op_errors),
                    source_status="unverified",
                )
            ],
            "coach_guidance": None,
            "footpath_warnings": [],
        }

    by_id, adj = _build_metro_graph()

    # Resolve boarding & alighting operational Metro stations
    if orig.get("matched_station") and orig["matched_station"].get("operational_status") == "OPERATIONAL":
        board_st = orig["matched_station"]
        board_dist_km = 0.0
    else:
        board_st, board_dist_km = find_nearest_operational_station(orig["coords"])

    if dest.get("matched_station") and dest["matched_station"].get("operational_status") == "OPERATIONAL":
        alight_st = dest["matched_station"]
        alight_dist_km = 0.0
    else:
        alight_st, alight_dist_km = find_nearest_operational_station(dest["coords"])

    # Access leg
    has_unverified_gap = False
    has_community_gtfs_bus = False
    if board_dist_km <= MAX_WALK_ACCESS_KM:
        walk_m = walking_distance_m(orig["coords"], (board_st["lat"], board_st["lng"]))
        if walk_m > 50:
            steps.append(
                JourneyStep(
                    mode="walking",
                    title=f"Walk to {board_st['station_name']} Metro",
                    instruction=f"Walk ~{walk_m} m ({walking_minutes(walk_m)} min est.) from {orig['name']} to {board_st['station_name']}.",
                    cost_inr=0,
                    duration_minutes=walking_minutes(walk_m),
                    source_status="verified",
                )
            )
    else:
        bus_steps, found_bus, bus_info = _build_gtfs_bus_steps(
            orig["coords"],
            (board_st["lat"], board_st["lng"]),
            orig["name"],
            f"{board_st['station_name']} Metro",
        )
        if found_bus and bus_info:
            has_community_gtfs_bus = True
            steps.extend(bus_steps)
            warnings.append(
                f"Feeder bus Route {bus_info['route_short_name']} uses community-maintained GTFS data "
                "(COMMUNITY_DATA / BLRTransit, 20261114–20270513); verify live PMPML departure on-site."
            )
        else:
            has_unverified_gap = True
            warnings.append(
                f"{orig['name']} is ~{round(board_dist_km, 1)} km from the nearest operational Metro station ({board_st['station_name']}). "
                "No active PMPML GTFS bus trip was found for this feeder leg."
            )
            steps.append(
                JourneyStep(
                    mode="bus",
                    title=f"Feeder Connection Needed: {orig['name']} → {board_st['station_name']}",
                    instruction=(
                        f"Travel ~{round(board_dist_km, 1)} km from {orig['name']} to {board_st['station_name']} Metro. "
                        "No matching PMPML GTFS bus trip/schedule was found for this leg."
                    ),
                    cost_inr=None,
                    duration_minutes=None,
                    source_status="unverified",
                )
            )

    # Multi-line Metro graph search (supports all 3 operational lines!)
    has_verified_metro = False
    board_canonical = board_st.get("canonical_id", board_st["station_id"])
    alight_canonical = alight_st.get("canonical_id", alight_st["station_id"])

    if board_canonical != alight_canonical:
        start_ids = [s["station_id"] for s in by_id.values() if s.get("canonical_id") == board_canonical]
        path = _shortest_metro_path(start_ids, alight_canonical, by_id, adj)
        if path:
            metro_steps = _compress_path_to_legs(path, by_id, accessibility=is_acc)
            if metro_steps:
                has_verified_metro = True
                steps.extend(metro_steps)
                # Update board/alight to exact stations used by optimal graph path
                board_st = by_id[path[0][0]]
                alight_st = by_id[path[-1][0]]

    # Egress leg
    if alight_dist_km <= MAX_WALK_ACCESS_KM:
        walk_m = walking_distance_m((alight_st["lat"], alight_st["lng"]), dest["coords"])
        if walk_m > 50:
            steps.append(
                JourneyStep(
                    mode="walking",
                    title=f"Walk to {dest['name']}",
                    instruction=f"Exit {alight_st['station_name']} Metro and walk ~{walk_m} m ({walking_minutes(walk_m)} min est.) to {dest['name']}.",
                    cost_inr=0,
                    duration_minutes=walking_minutes(walk_m),
                    source_status="verified",
                )
            )
    else:
        bus_steps, found_bus, bus_info = _build_gtfs_bus_steps(
            (alight_st["lat"], alight_st["lng"]),
            dest["coords"],
            f"{alight_st['station_name']} Metro",
            dest["name"],
        )
        if found_bus and bus_info:
            has_community_gtfs_bus = True
            steps.extend(bus_steps)
            warnings.append(
                f"Last-mile bus Route {bus_info['route_short_name']} uses community-maintained GTFS data "
                "(COMMUNITY_DATA / BLRTransit, 20261114–20270513); verify live PMPML departure on-site."
            )
        else:
            has_unverified_gap = True
            warnings.append(
                f"We verified the available metro segment to {alight_st['station_name']}, but could not verify a connecting PMPML bus service "
                f"to {dest['name']} (~{round(alight_dist_km, 1)} km away) in the loaded GTFS dataset."
            )
            steps.append(
                JourneyStep(
                    mode="bus",
                    title=f"Unverified Last-Mile Segment: {alight_st['station_name']} → {dest['name']}",
                    instruction=(
                        f"{dest['name']} is ~{round(alight_dist_km, 1)} km from {alight_st['station_name']} Metro. "
                        "No matching PMPML GTFS bus trip was found; check local PMPML/shared last-mile options."
                    ),
                    cost_inr=None,
                    duration_minutes=None,
                    source_status="unverified",
                )
            )

    if (has_verified_metro or has_community_gtfs_bus) and not has_unverified_gap:
        verification_status = "VERIFIED"
        data_status = (
            "METRO_AND_COMMUNITY_GTFS_VERIFIED"
            if has_community_gtfs_bus
            else "NETWORK_VERIFIED_SCHEDULE_UNAVAILABLE"
        )
    elif (has_verified_metro or has_community_gtfs_bus) and has_unverified_gap:
        verification_status = "PARTIALLY_VERIFIED"
        data_status = "PMPML_SCHEDULE_DATA_UNAVAILABLE"
    else:
        verification_status = "UNVERIFIED"
        data_status = "SCHEDULE_DATA_UNAVAILABLE"

    direct_km = round(haversine_km(orig["coords"], dest["coords"]), 1)
    coach_guidance = (
        f"Prefer middle coach (Coach 2) for step-free lift access at {alight_st['station_name']}."
        if is_acc and has_verified_metro
        else None
    )

    return {
        "verification_status": verification_status,
        "data_status": data_status,
        "warnings": warnings,
        "steps": steps,
        "board_station": board_st["station_name"],
        "alight_station": alight_st["station_name"],
        "direct_km": direct_km,
        "coach_guidance": coach_guidance,
        "footpath_warnings": (
            [f"Verify elevator/footpath conditions near {alight_st['station_name']} exit."]
            if is_acc
            else []
        ),
    }
