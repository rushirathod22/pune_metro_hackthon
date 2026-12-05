-- Migration 001: PMPML GTFS & Source Provenance Tables

CREATE TABLE IF NOT EXISTS data_sources (
    source_id TEXT PRIMARY KEY,
    source_name TEXT NOT NULL,
    source_url TEXT,
    publisher TEXT NOT NULL,
    source_type TEXT NOT NULL,
    dataset_version TEXT,
    fetched_at TEXT,
    feed_start_date TEXT,
    feed_end_date TEXT,
    validation_status TEXT NOT NULL,
    freshness_status TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS service_calendars (
    service_id TEXT PRIMARY KEY,
    monday INTEGER NOT NULL,
    tuesday INTEGER NOT NULL,
    wednesday INTEGER NOT NULL,
    thursday INTEGER NOT NULL,
    friday INTEGER NOT NULL,
    saturday INTEGER NOT NULL,
    sunday INTEGER NOT NULL,
    start_date TEXT NOT NULL,
    end_date TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS calendar_dates (
    service_id TEXT NOT NULL,
    date TEXT NOT NULL,
    exception_type INTEGER NOT NULL,
    PRIMARY KEY (service_id, date)
);

CREATE TABLE IF NOT EXISTS bus_routes (
    gtfs_route_id TEXT PRIMARY KEY,
    agency_id TEXT,
    route_short_name TEXT NOT NULL,
    route_long_name TEXT,
    route_type INTEGER NOT NULL,
    source_id TEXT NOT NULL REFERENCES data_sources(source_id)
);

CREATE TABLE IF NOT EXISTS bus_stops (
    gtfs_stop_id TEXT PRIMARY KEY,
    stop_name TEXT NOT NULL,
    latitude REAL NOT NULL,
    longitude REAL NOT NULL,
    source_id TEXT NOT NULL REFERENCES data_sources(source_id)
);

CREATE TABLE IF NOT EXISTS bus_trips (
    gtfs_trip_id TEXT PRIMARY KEY,
    route_id TEXT NOT NULL REFERENCES bus_routes(gtfs_route_id),
    service_id TEXT NOT NULL REFERENCES service_calendars(service_id),
    trip_headsign TEXT,
    direction_id INTEGER,
    shape_id TEXT
);

CREATE TABLE IF NOT EXISTS stop_times (
    trip_id TEXT NOT NULL REFERENCES bus_trips(gtfs_trip_id),
    stop_id TEXT NOT NULL REFERENCES bus_stops(gtfs_stop_id),
    stop_sequence INTEGER NOT NULL,
    arrival_time TEXT NOT NULL,
    departure_time TEXT NOT NULL,
    PRIMARY KEY (trip_id, stop_sequence)
);

CREATE TABLE IF NOT EXISTS shapes (
    shape_id TEXT NOT NULL,
    shape_pt_lat REAL NOT NULL,
    shape_pt_lon REAL NOT NULL,
    shape_pt_sequence INTEGER NOT NULL,
    PRIMARY KEY (shape_id, shape_pt_sequence)
);

CREATE INDEX IF NOT EXISTS idx_bus_stops_coords ON bus_stops(latitude, longitude);
CREATE INDEX IF NOT EXISTS idx_stop_times_stop ON stop_times(stop_id);
CREATE INDEX IF NOT EXISTS idx_stop_times_trip ON stop_times(trip_id);
CREATE INDEX IF NOT EXISTS idx_bus_trips_route ON bus_trips(route_id);
