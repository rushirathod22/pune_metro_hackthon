# MetroMind OpenTripPlanner 2 Integration

This directory configures **OpenTripPlanner 2 (OTP2)** to combine:
1. **Pune OpenStreetMap Pedestrian Network** (`pune-latest.osm.pbf` — extract from Geofabrik Maharashtra PBF using `osmium` around Pune bounding box `73.65,18.35,74.10,18.75`).
2. **PMPML Community GTFS Feed** (`../backend/app/data/gtfs/pmpml_gtfs_compat.zip` — BLRTransit `COMMUNITY_DATA`, 346 routes, 7,011 stops, 9,738 trips, active `20261114–20270513`).
3. **Pune Metro Operational Network** (Lines 1 Purple, 2 Aqua, and 3 Pink with canonical `DISTRICT_COURT_PUNE` interchange, exported as `pune-metro-gtfs.zip`).

## Files
- `build-config.json`: Graph build inputs (`osm` + `transitFeeds`).
- `router-config.json`: Pedestrian walking speed (`1.25 m/s` / `4.5 km/h`), transfer penalties, and wheelchair accessibility weights.
- `docker-compose.yml`: Runs OTP 2.5.0 locally on port `8080`.

## Running OTP2 Locally
```bash
# 1. Place pune-latest.osm.pbf (and pune-metro-gtfs.zip if building full graph) in metromind/otp/
# 2. Build & start OTP2
docker compose up
```

When OTP2 is not running locally, the MetroMind FastAPI backend executes deterministic multi-line Metro graph routing + SQLite GTFS schedule lookups (`app/services/pmpml_data_service.py`) without fabricating routes or departure times.
