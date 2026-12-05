"""SQLite database initialization and connection manager for MetroMind Recover."""
from __future__ import annotations

import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

from app.services.recover_security import hash_password

DATA_DIR = Path(__file__).resolve().parent.parent / "data"
RECOVER_DB_PATH = DATA_DIR / "metromind_recover.db"
MIGRATION_PATH = Path(__file__).resolve().parents[2] / "migrations" / "002_recover_tables.sql"

DEMO_ACCOUNTS = [
    {
        "id": "usr_demo_pass_a",
        "email": "passenger.a@demo.metromind.in",
        "full_name": "Aarav Kulkarni (Demo Passenger A)",
        "role": "passenger",
        "station_id": None,
        "password": "demo-password",
    },
    {
        "id": "usr_demo_pass_b",
        "email": "passenger.b@demo.metromind.in",
        "full_name": "Sneha Deshmukh (Demo Passenger B)",
        "role": "passenger",
        "station_id": None,
        "password": "demo-password",
    },
    {
        "id": "usr_demo_staff_vanaz",
        "email": "staff.vanaz@demo.metromind.in",
        "full_name": "Vanaz Station Officer (Demo Staff)",
        "role": "staff",
        "station_id": "PM_L2_01",
        "password": "demo-staff-password",
    },
    {
        "id": "usr_demo_staff_district",
        "email": "staff.district@demo.metromind.in",
        "full_name": "District Court Officer (Demo Staff)",
        "role": "staff",
        "station_id": "PM_L1_11",
        "password": "demo-staff-password",
    },
    {
        "id": "usr_demo_admin",
        "email": "admin@demo.metromind.in",
        "full_name": "MetroMind Network Admin (Demo)",
        "role": "admin",
        "station_id": None,
        "password": "demo-admin-password",
    },
]


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def get_recover_connection(db_path: Optional[Path] = None) -> sqlite3.Connection:
    target = db_path or RECOVER_DB_PATH
    target.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(target), timeout=10.0)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


def init_recover_db(db_path: Optional[Path] = None) -> None:
    target = db_path or RECOVER_DB_PATH
    sql = MIGRATION_PATH.read_text(encoding="utf-8")
    with get_recover_connection(target) as conn:
        conn.executescript(sql)
        now = utc_now_iso()
        for acc in DEMO_ACCOUNTS:
            existing = conn.execute(
                "SELECT id FROM recover_users WHERE id = ? OR email = ?",
                (acc["id"], acc["email"]),
            ).fetchone()
            if not existing:
                conn.execute(
                    """
                    INSERT OR IGNORE INTO recover_users
                    (id, email, full_name, role, station_id, password_hash, is_demo, notification_consent, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, 1, 1, ?)
                    """,
                    (
                        acc["id"],
                        acc["email"],
                        acc["full_name"],
                        acc["role"],
                        acc["station_id"],
                        hash_password(acc["password"]),
                        now,
                    ),
                )
        conn.commit()
