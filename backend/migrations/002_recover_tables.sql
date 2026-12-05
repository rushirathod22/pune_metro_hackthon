-- MetroMind Recover: Lost & Found, Custody, Matching, Claims, Notifications, Audit Schema

CREATE TABLE IF NOT EXISTS recover_users (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    full_name TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('passenger', 'staff', 'admin')),
    station_id TEXT, -- NULL for passengers/admins; required for station-scoped staff
    password_hash TEXT NOT NULL,
    is_demo INTEGER NOT NULL DEFAULT 0,
    notification_consent INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS lost_reports (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    item_category TEXT NOT NULL,
    description TEXT NOT NULL,
    station_id TEXT NOT NULL,
    station_area TEXT NOT NULL,
    last_seen_at TEXT NOT NULL,
    private_evidence_enc TEXT NOT NULL,
    photo_reference TEXT,
    contact_preference TEXT NOT NULL DEFAULT 'in_app',
    status TEXT NOT NULL,
    is_simulated INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES recover_users(id)
);

CREATE TABLE IF NOT EXISTS found_reports (
    id TEXT PRIMARY KEY,
    reporter_id TEXT NOT NULL,
    item_category TEXT NOT NULL,
    description TEXT NOT NULL,
    station_id TEXT NOT NULL,
    station_area TEXT NOT NULL,
    found_at TEXT NOT NULL,
    photo_reference TEXT,
    staff_receipt_status TEXT NOT NULL DEFAULT 'AWAITING_STAFF_CONFIRMATION',
    status TEXT NOT NULL,
    is_simulated INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    FOREIGN KEY (reporter_id) REFERENCES recover_users(id)
);

CREATE TABLE IF NOT EXISTS potential_matches (
    id TEXT PRIMARY KEY,
    lost_report_id TEXT NOT NULL,
    found_report_id TEXT NOT NULL,
    match_score REAL NOT NULL,
    match_reasons TEXT NOT NULL, -- JSON array/object (never exposes private evidence)
    gemini_analysis TEXT, -- JSON object from Gemini description comparison
    status TEXT NOT NULL,
    created_at TEXT NOT NULL,
    UNIQUE (lost_report_id, found_report_id),
    FOREIGN KEY (lost_report_id) REFERENCES lost_reports(id),
    FOREIGN KEY (found_report_id) REFERENCES found_reports(id)
);

CREATE TABLE IF NOT EXISTS ownership_claims (
    id TEXT PRIMARY KEY,
    lost_report_id TEXT NOT NULL,
    found_report_id TEXT NOT NULL,
    claimant_id TEXT NOT NULL,
    evidence_reference TEXT NOT NULL, -- Encrypted JSON payload of ownership proof + optional file ref
    review_status TEXT NOT NULL,
    reviewed_by TEXT,
    reviewed_at TEXT,
    review_notes TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY (lost_report_id) REFERENCES lost_reports(id),
    FOREIGN KEY (found_report_id) REFERENCES found_reports(id),
    FOREIGN KEY (claimant_id) REFERENCES recover_users(id)
);

CREATE TABLE IF NOT EXISTS item_custody (
    id TEXT PRIMARY KEY,
    found_report_id TEXT UNIQUE NOT NULL,
    station_id TEXT NOT NULL,
    staff_id TEXT NOT NULL,
    storage_location TEXT,
    custody_status TEXT NOT NULL,
    received_at TEXT NOT NULL,
    FOREIGN KEY (found_report_id) REFERENCES found_reports(id),
    FOREIGN KEY (staff_id) REFERENCES recover_users(id)
);

CREATE TABLE IF NOT EXISTS item_transfers (
    id TEXT PRIMARY KEY,
    found_report_id TEXT NOT NULL,
    from_station_id TEXT NOT NULL,
    to_station_id TEXT NOT NULL,
    transferred_by TEXT NOT NULL,
    received_by TEXT,
    transfer_notes TEXT,
    transferred_at TEXT NOT NULL,
    FOREIGN KEY (found_report_id) REFERENCES found_reports(id),
    FOREIGN KEY (transferred_by) REFERENCES recover_users(id)
);

CREATE TABLE IF NOT EXISTS handover_records (
    id TEXT PRIMARY KEY,
    found_report_id TEXT UNIQUE NOT NULL,
    claimant_id TEXT NOT NULL,
    verified_by TEXT NOT NULL,
    handover_station_id TEXT NOT NULL,
    collected_at TEXT NOT NULL,
    handover_status TEXT NOT NULL,
    FOREIGN KEY (found_report_id) REFERENCES found_reports(id),
    FOREIGN KEY (claimant_id) REFERENCES recover_users(id),
    FOREIGN KEY (verified_by) REFERENCES recover_users(id)
);

CREATE TABLE IF NOT EXISTS notifications (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    report_id TEXT NOT NULL,
    notification_type TEXT NOT NULL,
    channel TEXT NOT NULL DEFAULT 'in_app',
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    delivery_status TEXT NOT NULL DEFAULT 'DELIVERED',
    is_read INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES recover_users(id)
);

CREATE TABLE IF NOT EXISTS audit_logs (
    id TEXT PRIMARY KEY,
    actor_id TEXT NOT NULL,
    actor_role TEXT NOT NULL,
    action TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    details TEXT,
    timestamp TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_lost_reports_user ON lost_reports(user_id);
CREATE INDEX IF NOT EXISTS idx_lost_reports_station_cat ON lost_reports(station_id, item_category);
CREATE INDEX IF NOT EXISTS idx_found_reports_station_cat ON found_reports(station_id, item_category);
CREATE INDEX IF NOT EXISTS idx_matches_lost ON potential_matches(lost_report_id);
CREATE INDEX IF NOT EXISTS idx_matches_found ON potential_matches(found_report_id);
CREATE INDEX IF NOT EXISTS idx_claims_found ON ownership_claims(found_report_id);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id);
CREATE INDEX IF NOT EXISTS idx_audit_entity ON audit_logs(entity_type, entity_id);
