"""Authentication & Role-Based Access Control (RBAC) for MetroMind Recover."""
from __future__ import annotations

import secrets
from pathlib import Path
from typing import Any, Dict, List, Optional

from fastapi import Depends, Header, HTTPException

from app.services.recover_db import (
    DEMO_ACCOUNTS,
    RECOVER_DB_PATH,
    get_recover_connection,
    init_recover_db,
    utc_now_iso,
)
from app.services.recover_security import (
    create_access_token,
    decode_access_token,
    hash_password,
    verify_password,
)


def _public_user(row: Any) -> Dict[str, Any]:
    return {
        "id": row["id"],
        "email": row["email"],
        "full_name": row["full_name"],
        "role": row["role"],
        "station_id": row["station_id"],
        "is_demo": bool(row["is_demo"]),
        "notification_consent": bool(row["notification_consent"]),
    }


def register_passenger(
    email: str,
    full_name: str,
    password: str,
    notification_consent: bool = True,
    db_path: Optional[Path] = None,
) -> Dict[str, Any]:
    init_recover_db(db_path)
    norm_email = email.strip().lower()
    if not norm_email or "@" not in norm_email:
        raise HTTPException(status_code=400, detail="Valid email address is required.")
    if len(password) < 6:
        raise HTTPException(status_code=400, detail="Password must be at least 6 characters.")

    with get_recover_connection(db_path) as conn:
        existing = conn.execute("SELECT id FROM recover_users WHERE email = ?", (norm_email,)).fetchone()
        if existing:
            raise HTTPException(status_code=409, detail="An account with this email already exists.")
        user_id = f"usr_{secrets.token_hex(8)}"
        conn.execute(
            """
            INSERT INTO recover_users
            (id, email, full_name, role, station_id, password_hash, is_demo, notification_consent, created_at)
            VALUES (?, ?, ?, 'passenger', NULL, ?, 0, ?, ?)
            """,
            (user_id, norm_email, full_name.strip(), hash_password(password), 1 if notification_consent else 0, utc_now_iso()),
        )
        conn.commit()
        row = conn.execute("SELECT * FROM recover_users WHERE id = ?", (user_id,)).fetchone()

    user = _public_user(row)
    token = create_access_token({"sub": user["id"], "role": user["role"], "station_id": user["station_id"]})
    return {"access_token": token, "token_type": "bearer", "user": user}


def login_user(email: str, password: str, db_path: Optional[Path] = None) -> Dict[str, Any]:
    init_recover_db(db_path)
    norm_email = email.strip().lower()
    with get_recover_connection(db_path) as conn:
        row = conn.execute("SELECT * FROM recover_users WHERE email = ?", (norm_email,)).fetchone()
    if not row or not verify_password(password, row["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid email or password.")

    user = _public_user(row)
    token = create_access_token({"sub": user["id"], "role": user["role"], "station_id": user["station_id"]})
    return {"access_token": token, "token_type": "bearer", "user": user}


def login_demo_account(demo_user_id: str, db_path: Optional[Path] = None) -> Dict[str, Any]:
    init_recover_db(db_path)
    with get_recover_connection(db_path) as conn:
        row = conn.execute(
            "SELECT * FROM recover_users WHERE id = ? AND is_demo = 1",
            (demo_user_id,),
        ).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Demo account not found.")
    user = _public_user(row)
    token = create_access_token({"sub": user["id"], "role": user["role"], "station_id": user["station_id"]})
    return {"access_token": token, "token_type": "bearer", "user": user}


def list_demo_accounts() -> List[Dict[str, Any]]:
    return [
        {
            "id": acc["id"],
            "email": acc["email"],
            "full_name": acc["full_name"],
            "role": acc["role"],
            "station_id": acc["station_id"],
            "is_demo": True,
        }
        for acc in DEMO_ACCOUNTS
    ]


def provision_staff_account(
    admin_user: Dict[str, Any],
    email: str,
    full_name: str,
    password: str,
    station_id: str,
    role: str = "staff",
    db_path: Optional[Path] = None,
) -> Dict[str, Any]:
    if admin_user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Only administrators can provision staff accounts.")
    if role not in ("staff", "admin"):
        raise HTTPException(status_code=400, detail="Role must be 'staff' or 'admin'.")
    init_recover_db(db_path)
    norm_email = email.strip().lower()
    with get_recover_connection(db_path) as conn:
        existing = conn.execute("SELECT id FROM recover_users WHERE email = ?", (norm_email,)).fetchone()
        if existing:
            raise HTTPException(status_code=409, detail="Account email already exists.")
        user_id = f"usr_{secrets.token_hex(8)}"
        conn.execute(
            """
            INSERT INTO recover_users
            (id, email, full_name, role, station_id, password_hash, is_demo, notification_consent, created_at)
            VALUES (?, ?, ?, ?, ?, ?, 0, 1, ?)
            """,
            (user_id, norm_email, full_name.strip(), role, station_id if role == "staff" else None, hash_password(password), utc_now_iso()),
        )
        conn.commit()
        row = conn.execute("SELECT * FROM recover_users WHERE id = ?", (user_id,)).fetchone()
    return _public_user(row)


def get_current_user(
    authorization: Optional[str] = Header(default=None),
    db_path: Path = RECOVER_DB_PATH,
) -> Dict[str, Any]:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Authentication required. Provide a Bearer token.")
    token = authorization.split(" ", 1)[1].strip()
    claims = decode_access_token(token)
    if not claims or not claims.get("sub"):
        raise HTTPException(status_code=401, detail="Invalid or expired authentication token.")
    init_recover_db(db_path)
    with get_recover_connection(db_path) as conn:
        row = conn.execute("SELECT * FROM recover_users WHERE id = ?", (claims["sub"],)).fetchone()
    if not row:
        raise HTTPException(status_code=401, detail="User account no longer exists.")
    return _public_user(row)


def require_staff(user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    if user.get("role") not in ("staff", "admin"):
        raise HTTPException(status_code=403, detail="Station staff or administrator role required.")
    return user


def require_admin(user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    if user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Administrator role required.")
    return user


def assert_staff_station_access(user: Dict[str, Any], target_station_id: str) -> None:
    """Enforce station-level permissions for staff; admins have network-wide access."""
    if user.get("role") == "admin":
        return
    if user.get("role") != "staff":
        raise HTTPException(status_code=403, detail="Station staff permissions required.")
    assigned = user.get("station_id")
    if not assigned or assigned != target_station_id:
        raise HTTPException(
            status_code=403,
            detail=f"Staff account is authorised only for station {assigned or 'NONE'}, not {target_station_id}.",
        )
