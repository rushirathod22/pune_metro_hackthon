"""Core domain service for MetroMind Recover (Lost & Found lifecycle, custody, claims, notifications, audit)."""
from __future__ import annotations

import json
import secrets
from pathlib import Path
from typing import Any, Dict, List, Optional

from fastapi import HTTPException

from app.services.metro_data_service import get_operational_stations
from app.services.recover_auth_service import assert_staff_station_access
from app.services.recover_db import get_recover_connection, init_recover_db, utc_now_iso
from app.services.recover_matching_service import evaluate_candidate_pair
from app.services.recover_security import decrypt_evidence, encrypt_evidence


def _station_lookup() -> Dict[str, Dict[str, Any]]:
    return {s["station_id"]: s for s in get_operational_stations()}


def _station_code(station_id: str) -> str:
    st = _station_lookup().get(station_id)
    if st and st.get("station_name"):
        letters = "".join(ch for ch in st["station_name"].upper() if ch.isalpha())
        if len(letters) >= 3:
            return letters[:3]
    return "MTR"


def _validate_station_id(station_id: str) -> Dict[str, Any]:
    st = _station_lookup().get(station_id)
    if not st:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid or non-operational Pune Metro station_id '{station_id}'.",
        )
    return st


def _append_audit(
    conn: Any,
    actor_id: str,
    actor_role: str,
    action: str,
    entity_type: str,
    entity_id: str,
    details: Optional[Dict[str, Any]] = None,
) -> None:
    conn.execute(
        """
        INSERT INTO audit_logs (id, actor_id, actor_role, action, entity_type, entity_id, details, timestamp)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            f"aud_{secrets.token_hex(8)}",
            actor_id,
            actor_role,
            action,
            entity_type,
            entity_id,
            json.dumps(details or {}, ensure_ascii=False),
            utc_now_iso(),
        ),
    )


def _create_notification(
    conn: Any,
    user_id: str,
    report_id: str,
    notification_type: str,
    title: str,
    message: str,
    channel: str = "in_app",
) -> None:
    user_row = conn.execute(
        "SELECT notification_consent FROM recover_users WHERE id = ?",
        (user_id,),
    ).fetchone()
    if user_row and not user_row["notification_consent"]:
        return

    conn.execute(
        """
        INSERT INTO notifications
        (id, user_id, report_id, notification_type, channel, title, message, delivery_status, is_read, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'DELIVERED', 0, ?)
        """,
        (
            f"ntf_{secrets.token_hex(8)}",
            user_id,
            report_id,
            notification_type,
            channel,
            title,
            message,
            utc_now_iso(),
        ),
    )


def _run_matching_internal(
    conn: Any,
    lost_rows: List[Dict[str, Any]],
    found_rows: List[Dict[str, Any]],
    actor_id: str,
    actor_role: str,
    use_gemini: bool = True,
) -> List[Dict[str, Any]]:
    stations = _station_lookup()
    created_matches: List[Dict[str, Any]] = []

    for l_row in lost_rows:
        if l_row["status"] in ("COLLECTED", "REJECTED", "EXPIRED"):
            continue
        for f_row in found_rows:
            if f_row["status"] in ("COLLECTED", "REJECTED", "EXPIRED"):
                continue
            # Only match found items whose custody has been physically confirmed OR awaiting staff review (flagged clearly)
            existing = conn.execute(
                "SELECT id FROM potential_matches WHERE lost_report_id = ? AND found_report_id = ?",
                (l_row["id"], f_row["id"]),
            ).fetchone()
            if existing:
                continue

            evaluated = evaluate_candidate_pair(l_row, f_row, use_gemini=use_gemini)
            if not evaluated:
                continue

            score, reasons, gemini_analysis = evaluated
            match_id = f"MTH-{secrets.token_hex(4).upper()}"
            now = utc_now_iso()
            conn.execute(
                """
                INSERT INTO potential_matches
                (id, lost_report_id, found_report_id, match_score, match_reasons, gemini_analysis, status, created_at)
                VALUES (?, ?, ?, ?, ?, ?, 'POTENTIAL_MATCH', ?)
                """,
                (
                    match_id,
                    l_row["id"],
                    f_row["id"],
                    score,
                    json.dumps(reasons),
                    json.dumps(gemini_analysis) if gemini_analysis else None,
                    now,
                ),
            )

            # Only transition statuses when found item is physically received by staff
            if f_row["staff_receipt_status"] == "CONFIRMED_CUSTODY":
                if l_row["status"] == "REPORTED":
                    conn.execute(
                        "UPDATE lost_reports SET status = 'POTENTIAL_MATCH' WHERE id = ?",
                        (l_row["id"],),
                    )
                if f_row["status"] == "RECEIVED_BY_STAFF":
                    conn.execute(
                        "UPDATE found_reports SET status = 'POTENTIAL_MATCH' WHERE id = ?",
                        (f_row["id"],),
                    )

                st_name = stations.get(f_row["station_id"], {}).get("station_name", f_row["station_id"])
                _create_notification(
                    conn,
                    user_id=l_row["user_id"],
                    report_id=l_row["id"],
                    notification_type="POTENTIAL_MATCH",
                    channel=l_row.get("contact_preference", "in_app"),
                    title="Possible match found",
                    message=(
                        f"A possible match for your lost item ({l_row['id']}) has been registered at "
                        f"{st_name} Metro Station. Please verify your ownership to continue recovery."
                    ),
                )

            _append_audit(
                conn,
                actor_id=actor_id,
                actor_role=actor_role,
                action="MATCH_IDENTIFIED",
                entity_type="potential_match",
                entity_id=match_id,
                details={
                    "lost_report_id": l_row["id"],
                    "found_report_id": f_row["id"],
                    "match_score": score,
                },
            )
            created_matches.append(
                {
                    "id": match_id,
                    "lost_report_id": l_row["id"],
                    "found_report_id": f_row["id"],
                    "match_score": score,
                    "match_reasons": reasons,
                }
            )
    return created_matches


def submit_lost_report(
    user: Dict[str, Any],
    item_category: str,
    description: str,
    station_id: str,
    station_area: str,
    last_seen_at: str,
    private_evidence: str,
    contact_preference: str = "in_app",
    photo_reference: Optional[str] = None,
    is_simulated: bool = False,
    db_path: Optional[Path] = None,
) -> Dict[str, Any]:
    init_recover_db(db_path)
    st = _validate_station_id(station_id)
    report_id = f"LF-{_station_code(station_id)}-{secrets.token_hex(2).upper()}"
    now = utc_now_iso()
    enc_evidence = encrypt_evidence(private_evidence.strip())

    with get_recover_connection(db_path) as conn:
        conn.execute(
            """
            INSERT INTO lost_reports
            (id, user_id, item_category, description, station_id, station_area, last_seen_at,
             private_evidence_enc, photo_reference, contact_preference, status, is_simulated, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'REPORTED', ?, ?)
            """,
            (
                report_id,
                user["id"],
                item_category.strip().lower(),
                description.strip(),
                station_id,
                station_area.strip(),
                last_seen_at.strip(),
                enc_evidence,
                photo_reference,
                contact_preference,
                1 if is_simulated else 0,
                now,
            ),
        )
        _append_audit(
            conn,
            actor_id=user["id"],
            actor_role=user["role"],
            action="LOST_REPORT_SUBMITTED",
            entity_type="lost_report",
            entity_id=report_id,
            details={"station_id": station_id, "item_category": item_category.strip().lower()},
        )

        lost_row = dict(conn.execute("SELECT * FROM lost_reports WHERE id = ?", (report_id,)).fetchone())
        found_rows = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM found_reports WHERE staff_receipt_status = 'CONFIRMED_CUSTODY' AND status NOT IN ('COLLECTED','REJECTED','EXPIRED')"
            ).fetchall()
        ]
        matches = _run_matching_internal(conn, [lost_row], found_rows, user["id"], user["role"])
        conn.commit()
        updated_lost = dict(conn.execute("SELECT * FROM lost_reports WHERE id = ?", (report_id,)).fetchone())

    return {
        "report_id": updated_lost["id"],
        "report_type": "lost",
        "status": updated_lost["status"],
        "station_id": updated_lost["station_id"],
        "station_name": st["station_name"],
        "item_category": updated_lost["item_category"],
        "potential_matches_found": len(matches),
        "is_simulated": bool(updated_lost["is_simulated"]),
        "created_at": updated_lost["created_at"],
    }


def submit_found_report(
    user: Dict[str, Any],
    item_category: str,
    description: str,
    station_id: str,
    station_area: str,
    found_at: str,
    photo_reference: Optional[str] = None,
    is_simulated: bool = False,
    db_path: Optional[Path] = None,
) -> Dict[str, Any]:
    init_recover_db(db_path)
    st = _validate_station_id(station_id)
    report_id = f"FD-{_station_code(station_id)}-{secrets.token_hex(2).upper()}"
    now = utc_now_iso()

    with get_recover_connection(db_path) as conn:
        conn.execute(
            """
            INSERT INTO found_reports
            (id, reporter_id, item_category, description, station_id, station_area, found_at,
             photo_reference, staff_receipt_status, status, is_simulated, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'AWAITING_STAFF_CONFIRMATION', 'REPORTED', ?, ?)
            """,
            (
                report_id,
                user["id"],
                item_category.strip().lower(),
                description.strip(),
                station_id,
                station_area.strip(),
                found_at.strip(),
                photo_reference,
                1 if is_simulated else 0,
                now,
            ),
        )
        _append_audit(
            conn,
            actor_id=user["id"],
            actor_role=user["role"],
            action="FOUND_REPORT_SUBMITTED",
            entity_type="found_report",
            entity_id=report_id,
            details={"station_id": station_id, "item_category": item_category.strip().lower()},
        )
        conn.commit()

    return {
        "report_id": report_id,
        "report_type": "found",
        "status": "REPORTED",
        "staff_receipt_status": "AWAITING_STAFF_CONFIRMATION",
        "station_id": station_id,
        "station_name": st["station_name"],
        "item_category": item_category.strip().lower(),
        "instruction": "Please hand the found item to authorised station staff at the ticket counter/station office. A report alone is not proof of station custody.",
        "is_simulated": is_simulated,
        "created_at": now,
    }


def list_my_reports(user: Dict[str, Any], db_path: Optional[Path] = None) -> Dict[str, Any]:
    init_recover_db(db_path)
    stations = _station_lookup()
    with get_recover_connection(db_path) as conn:
        lost = [
            {
                "id": r["id"],
                "report_type": "lost",
                "item_category": r["item_category"],
                "description": r["description"],
                "station_id": r["station_id"],
                "station_name": stations.get(r["station_id"], {}).get("station_name", r["station_id"]),
                "station_area": r["station_area"],
                "event_time": r["last_seen_at"],
                "status": r["status"],
                "is_simulated": bool(r["is_simulated"]),
                "created_at": r["created_at"],
            }
            for r in conn.execute(
                "SELECT * FROM lost_reports WHERE user_id = ? ORDER BY created_at DESC",
                (user["id"],),
            ).fetchall()
        ]
        found = [
            {
                "id": r["id"],
                "report_type": "found",
                "item_category": r["item_category"],
                "description": r["description"],
                "station_id": r["station_id"],
                "station_name": stations.get(r["station_id"], {}).get("station_name", r["station_id"]),
                "station_area": r["station_area"],
                "event_time": r["found_at"],
                "staff_receipt_status": r["staff_receipt_status"],
                "status": r["status"],
                "is_simulated": bool(r["is_simulated"]),
                "created_at": r["created_at"],
            }
            for r in conn.execute(
                "SELECT * FROM found_reports WHERE reporter_id = ? ORDER BY created_at DESC",
                (user["id"],),
            ).fetchall()
        ]
    return {"lost_reports": lost, "found_reports": found}


def get_report_details(report_id: str, user: Dict[str, Any], db_path: Optional[Path] = None) -> Dict[str, Any]:
    init_recover_db(db_path)
    stations = _station_lookup()
    with get_recover_connection(db_path) as conn:
        lost = conn.execute("SELECT * FROM lost_reports WHERE id = ?", (report_id,)).fetchone()
        if lost:
            if user["role"] == "passenger" and lost["user_id"] != user["id"]:
                raise HTTPException(status_code=403, detail="You can only view your own reports.")
            claims = [
                {
                    "id": c["id"],
                    "found_report_id": c["found_report_id"],
                    "review_status": c["review_status"],
                    "reviewed_at": c["reviewed_at"],
                    "review_notes": c["review_notes"],
                    "created_at": c["created_at"],
                }
                for c in conn.execute(
                    "SELECT * FROM ownership_claims WHERE lost_report_id = ? ORDER BY created_at DESC",
                    (report_id,),
                ).fetchall()
            ]
            return {
                "report_type": "lost",
                "id": lost["id"],
                "item_category": lost["item_category"],
                "description": lost["description"],
                "station_id": lost["station_id"],
                "station_name": stations.get(lost["station_id"], {}).get("station_name", lost["station_id"]),
                "station_area": lost["station_area"],
                "last_seen_at": lost["last_seen_at"],
                "contact_preference": lost["contact_preference"],
                "status": lost["status"],
                "is_simulated": bool(lost["is_simulated"]),
                "created_at": lost["created_at"],
                "claims": claims,
            }

        found = conn.execute("SELECT * FROM found_reports WHERE id = ?", (report_id,)).fetchone()
        if found:
            if user["role"] == "passenger" and found["reporter_id"] != user["id"]:
                raise HTTPException(status_code=403, detail="You can only view found reports you submitted.")
            custody = conn.execute(
                "SELECT * FROM item_custody WHERE found_report_id = ?",
                (report_id,),
            ).fetchone()
            return {
                "report_type": "found",
                "id": found["id"],
                "item_category": found["item_category"],
                "description": found["description"],
                "station_id": found["station_id"],
                "station_name": stations.get(found["station_id"], {}).get("station_name", found["station_id"]),
                "station_area": found["station_area"],
                "found_at": found["found_at"],
                "staff_receipt_status": found["staff_receipt_status"],
                "status": found["status"],
                "custody": dict(custody) if custody else None,
                "is_simulated": bool(found["is_simulated"]),
                "created_at": found["created_at"],
            }

    raise HTTPException(status_code=404, detail=f"Report '{report_id}' not found.")


def get_matches_for_lost_report(
    lost_report_id: str,
    user: Dict[str, Any],
    db_path: Optional[Path] = None,
) -> Dict[str, Any]:
    """Return candidate matches for a lost report WITHOUT exposing private found-item descriptions or photos."""
    init_recover_db(db_path)
    stations = _station_lookup()
    with get_recover_connection(db_path) as conn:
        lost = conn.execute("SELECT * FROM lost_reports WHERE id = ?", (lost_report_id,)).fetchone()
        if not lost:
            raise HTTPException(status_code=404, detail=f"Lost report '{lost_report_id}' not found.")
        if user["role"] == "passenger" and lost["user_id"] != user["id"]:
            raise HTTPException(status_code=403, detail="Not authorised to view matches for another user's report.")

        rows = conn.execute(
            """
            SELECT m.*, f.station_id, f.station_area, f.found_at, f.item_category,
                   f.staff_receipt_status, f.status AS found_status
            FROM potential_matches m
            JOIN found_reports f ON f.id = m.found_report_id
            WHERE m.lost_report_id = ?
            ORDER BY m.match_score DESC, m.created_at DESC
            """,
            (lost_report_id,),
        ).fetchall()

        matches = []
        for r in rows:
            # Privacy rule: only expose generic station/area/time/category/score/reasons to claimants
            matches.append(
                {
                    "match_id": r["id"],
                    "lost_report_id": r["lost_report_id"],
                    "found_report_id": r["found_report_id"],
                    "station_id": r["station_id"],
                    "station_name": stations.get(r["station_id"], {}).get("station_name", r["station_id"]),
                    "station_area": r["station_area"],
                    "found_at": r["found_at"],
                    "item_category": r["item_category"],
                    "staff_receipt_status": r["staff_receipt_status"],
                    "found_status": r["found_status"],
                    "match_score": r["match_score"],
                    "match_reasons": json.loads(r["match_reasons"] or "[]"),
                    "status": r["status"],
                    "ownership_verified": r["found_status"] in ("OWNERSHIP_VERIFIED", "READY_FOR_COLLECTION", "COLLECTED"),
                }
            )

    return {"lost_report_id": lost_report_id, "matches": matches}


def submit_ownership_claim(
    user: Dict[str, Any],
    lost_report_id: str,
    found_report_id: str,
    ownership_evidence: str,
    db_path: Optional[Path] = None,
) -> Dict[str, Any]:
    init_recover_db(db_path)
    with get_recover_connection(db_path) as conn:
        lost = conn.execute("SELECT * FROM lost_reports WHERE id = ?", (lost_report_id,)).fetchone()
        if not lost:
            raise HTTPException(status_code=404, detail="Lost report not found.")
        if user["role"] == "passenger" and lost["user_id"] != user["id"]:
            raise HTTPException(status_code=403, detail="You can only submit claims for your own lost report.")

        found = conn.execute("SELECT * FROM found_reports WHERE id = ?", (found_report_id,)).fetchone()
        if not found:
            raise HTTPException(status_code=404, detail="Found report not found.")
        if found["staff_receipt_status"] != "CONFIRMED_CUSTODY":
            raise HTTPException(
                status_code=400,
                detail="Station staff have not yet confirmed physical custody of this item.",
            )
        if found["status"] == "COLLECTED":
            raise HTTPException(status_code=409, detail="This item has already been collected.")

        dup = conn.execute(
            """
            SELECT id FROM ownership_claims
            WHERE lost_report_id = ? AND found_report_id = ? AND claimant_id = ?
              AND review_status IN ('PENDING', 'APPROVED')
            """,
            (lost_report_id, found_report_id, user["id"]),
        ).fetchone()
        if dup:
            raise HTTPException(status_code=409, detail="An active ownership claim already exists for this match.")

        claim_id = f"CLM-{secrets.token_hex(4).upper()}"
        now = utc_now_iso()
        evidence_payload = json.dumps({"statement": ownership_evidence.strip(), "files": []}, ensure_ascii=False)
        enc_ref = encrypt_evidence(evidence_payload)

        conn.execute(
            """
            INSERT INTO ownership_claims
            (id, lost_report_id, found_report_id, claimant_id, evidence_reference, review_status, created_at)
            VALUES (?, ?, ?, ?, ?, 'PENDING', ?)
            """,
            (claim_id, lost_report_id, found_report_id, user["id"], enc_ref, now),
        )
        conn.execute("UPDATE lost_reports SET status = 'CLAIM_SUBMITTED' WHERE id = ?", (lost_report_id,))
        conn.execute("UPDATE found_reports SET status = 'CLAIM_SUBMITTED' WHERE id = ?", (found_report_id,))

        _append_audit(
            conn,
            actor_id=user["id"],
            actor_role=user["role"],
            action="OWNERSHIP_CLAIM_SUBMITTED",
            entity_type="ownership_claim",
            entity_id=claim_id,
            details={"lost_report_id": lost_report_id, "found_report_id": found_report_id},
        )
        conn.commit()

    return {
        "claim_id": claim_id,
        "lost_report_id": lost_report_id,
        "found_report_id": found_report_id,
        "review_status": "PENDING",
        "created_at": now,
    }


def attach_claim_evidence_file(
    user: Dict[str, Any],
    claim_id: str,
    file_id: str,
    additional_note: str = "",
    db_path: Optional[Path] = None,
) -> Dict[str, Any]:
    init_recover_db(db_path)
    with get_recover_connection(db_path) as conn:
        claim = conn.execute("SELECT * FROM ownership_claims WHERE id = ?", (claim_id,)).fetchone()
        if not claim:
            raise HTTPException(status_code=404, detail="Ownership claim not found.")
        if user["role"] == "passenger" and claim["claimant_id"] != user["id"]:
            raise HTTPException(status_code=403, detail="You can only upload evidence for your own claim.")
        if claim["review_status"] != "PENDING":
            raise HTTPException(status_code=400, detail="Evidence can only be attached to pending claims.")

        payload = json.loads(decrypt_evidence(claim["evidence_reference"]))
        payload.setdefault("files", []).append(file_id)
        if additional_note.strip():
            payload["additional_note"] = additional_note.strip()
        new_enc = encrypt_evidence(json.dumps(payload, ensure_ascii=False))

        conn.execute(
            "UPDATE ownership_claims SET evidence_reference = ? WHERE id = ?",
            (new_enc, claim_id),
        )
        _append_audit(
            conn,
            actor_id=user["id"],
            actor_role=user["role"],
            action="CLAIM_EVIDENCE_UPLOADED",
            entity_type="ownership_claim",
            entity_id=claim_id,
            details={"file_id": file_id},
        )
        conn.commit()

    return {"claim_id": claim_id, "file_id": file_id, "status": "EVIDENCE_ATTACHED"}


def get_user_notifications(user: Dict[str, Any], db_path: Optional[Path] = None) -> List[Dict[str, Any]]:
    init_recover_db(db_path)
    with get_recover_connection(db_path) as conn:
        rows = conn.execute(
            "SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 50",
            (user["id"],),
        ).fetchall()
    return [dict(r) for r in rows]


def mark_notification_read(user: Dict[str, Any], notification_id: str, db_path: Optional[Path] = None) -> Dict[str, Any]:
    init_recover_db(db_path)
    with get_recover_connection(db_path) as conn:
        row = conn.execute("SELECT * FROM notifications WHERE id = ?", (notification_id,)).fetchone()
        if not row or row["user_id"] != user["id"]:
            raise HTTPException(status_code=404, detail="Notification not found.")
        conn.execute("UPDATE notifications SET is_read = 1 WHERE id = ?", (notification_id,))
        conn.commit()
    return {"id": notification_id, "is_read": True}


# ---------------------------------------------------------------------------
# Station Staff & Admin Operations
# ---------------------------------------------------------------------------

def get_staff_dashboard(staff_user: Dict[str, Any], db_path: Optional[Path] = None) -> Dict[str, Any]:
    init_recover_db(db_path)
    stations = _station_lookup()
    is_admin = staff_user["role"] == "admin"
    station_filter = None if is_admin else staff_user.get("station_id")

    with get_recover_connection(db_path) as conn:
        if station_filter:
            found_rows = [
                dict(r)
                for r in conn.execute(
                    "SELECT * FROM found_reports WHERE station_id = ? ORDER BY created_at DESC",
                    (station_filter,),
                ).fetchall()
            ]
        else:
            found_rows = [
                dict(r)
                for r in conn.execute("SELECT * FROM found_reports ORDER BY created_at DESC").fetchall()
            ]

        for f in found_rows:
            f["station_name"] = stations.get(f["station_id"], {}).get("station_name", f["station_id"])
            f["is_simulated"] = bool(f["is_simulated"])

        custody_rows = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM item_custody" + (" WHERE station_id = ?" if station_filter else "") + " ORDER BY received_at DESC",
                ((station_filter,) if station_filter else ()),
            ).fetchall()
        ]

        match_sql = """
            SELECT m.*, l.description AS lost_description, l.station_area AS lost_area,
                   l.last_seen_at, f.description AS found_description, f.station_id, f.station_area AS found_area
            FROM potential_matches m
            JOIN lost_reports l ON l.id = m.lost_report_id
            JOIN found_reports f ON f.id = m.found_report_id
        """
        if station_filter:
            match_rows = [
                dict(r)
                for r in conn.execute(match_sql + " WHERE f.station_id = ? ORDER BY m.created_at DESC", (station_filter,)).fetchall()
            ]
        else:
            match_rows = [dict(r) for r in conn.execute(match_sql + " ORDER BY m.created_at DESC").fetchall()]

        for m in match_rows:
            m["match_reasons"] = json.loads(m["match_reasons"] or "[]")
            m["gemini_analysis"] = json.loads(m["gemini_analysis"]) if m.get("gemini_analysis") else None
            m["station_name"] = stations.get(m["station_id"], {}).get("station_name", m["station_id"])

        claim_sql = """
            SELECT c.*, l.item_category, l.description AS lost_description,
                   f.description AS found_description, f.station_id, f.status AS found_status,
                   u.full_name AS claimant_name
            FROM ownership_claims c
            JOIN lost_reports l ON l.id = c.lost_report_id
            JOIN found_reports f ON f.id = c.found_report_id
            JOIN recover_users u ON u.id = c.claimant_id
        """
        if station_filter:
            claim_rows = [
                dict(r)
                for r in conn.execute(claim_sql + " WHERE f.station_id = ? ORDER BY c.created_at DESC", (station_filter,)).fetchall()
            ]
        else:
            claim_rows = [dict(r) for r in conn.execute(claim_sql + " ORDER BY c.created_at DESC").fetchall()]

        decrypted_claims = []
        for c in claim_rows:
            try:
                ev = json.loads(decrypt_evidence(c["evidence_reference"]))
            except Exception:
                ev = {"statement": "[Encrypted evidence unavailable]", "files": []}
            # Also include lost_report private evidence for authorised station staff review
            lost_priv_row = conn.execute(
                "SELECT private_evidence_enc FROM lost_reports WHERE id = ?",
                (c["lost_report_id"],),
            ).fetchone()
            lost_priv = ""
            if lost_priv_row:
                try:
                    lost_priv = decrypt_evidence(lost_priv_row["private_evidence_enc"])
                except Exception:
                    lost_priv = ""
            c.pop("evidence_reference", None)
            c["submitted_evidence"] = ev
            c["lost_report_private_evidence"] = lost_priv
            c["station_name"] = stations.get(c["station_id"], {}).get("station_name", c["station_id"])
            decrypted_claims.append(c)

        transfers = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM item_transfers"
                + (" WHERE from_station_id = ? OR to_station_id = ?" if station_filter else "")
                + " ORDER BY transferred_at DESC",
                ((station_filter, station_filter) if station_filter else ()),
            ).fetchall()
        ]
        handovers = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM handover_records"
                + (" WHERE handover_station_id = ?" if station_filter else "")
                + " ORDER BY collected_at DESC",
                ((station_filter,) if station_filter else ()),
            ).fetchall()
        ]
        audits = [
            dict(r)
            for r in conn.execute("SELECT * FROM audit_logs ORDER BY timestamp DESC LIMIT 100").fetchall()
        ]

    return {
        "staff_station_id": station_filter or "ALL_STATIONS",
        "overview": {
            "received_items": len(custody_rows),
            "pending_receipt_confirmations": sum(1 for f in found_rows if f["staff_receipt_status"] == "AWAITING_STAFF_CONFIRMATION"),
            "potential_matches": len(match_rows),
            "pending_claims": sum(1 for c in decrypted_claims if c["review_status"] == "PENDING"),
            "ready_for_collection": sum(1 for f in found_rows if f["status"] == "READY_FOR_COLLECTION"),
            "completed_handovers": len(handovers),
        },
        "new_found_submissions": [f for f in found_rows if f["staff_receipt_status"] == "AWAITING_STAFF_CONFIRMATION"],
        "received_items": found_rows,
        "custody_records": custody_rows,
        "potential_matches": match_rows,
        "pending_claims": decrypted_claims,
        "ready_for_collection": [f for f in found_rows if f["status"] == "READY_FOR_COLLECTION"],
        "transferred_items": transfers,
        "completed_handovers": handovers,
        "audit_logs": audits,
    }


def staff_confirm_receipt(
    found_report_id: str,
    staff_user: Dict[str, Any],
    action: str = "CONFIRM",
    storage_location: str = "Station Lost Property Locker A1",
    notes: str = "",
    db_path: Optional[Path] = None,
) -> Dict[str, Any]:
    init_recover_db(db_path)
    with get_recover_connection(db_path) as conn:
        found = conn.execute("SELECT * FROM found_reports WHERE id = ?", (found_report_id,)).fetchone()
        if not found:
            raise HTTPException(status_code=404, detail="Found report not found.")
        assert_staff_station_access(staff_user, found["station_id"])

        now = utc_now_iso()
        act = action.strip().upper()
        if act == "CONFIRM":
            conn.execute(
                "UPDATE found_reports SET staff_receipt_status = 'CONFIRMED_CUSTODY', status = 'RECEIVED_BY_STAFF' WHERE id = ?",
                (found_report_id,),
            )
            existing_custody = conn.execute(
                "SELECT id FROM item_custody WHERE found_report_id = ?",
                (found_report_id,),
            ).fetchone()
            if existing_custody:
                conn.execute(
                    "UPDATE item_custody SET storage_location = ?, staff_id = ?, custody_status = 'IN_CUSTODY', received_at = ? WHERE found_report_id = ?",
                    (storage_location, staff_user["id"], now, found_report_id),
                )
            else:
                conn.execute(
                    """
                    INSERT INTO item_custody (id, found_report_id, station_id, staff_id, storage_location, custody_status, received_at)
                    VALUES (?, ?, ?, ?, ?, 'IN_CUSTODY', ?)
                    """,
                    (f"CST-{secrets.token_hex(4).upper()}", found_report_id, found["station_id"], staff_user["id"], storage_location, now),
                )

            _append_audit(
                conn,
                actor_id=staff_user["id"],
                actor_role=staff_user["role"],
                action="PHYSICAL_RECEIPT_CONFIRMED",
                entity_type="found_report",
                entity_id=found_report_id,
                details={"station_id": found["station_id"], "storage_location": storage_location, "notes": notes},
            )

            # Trigger matching against all active lost reports
            updated_found = dict(conn.execute("SELECT * FROM found_reports WHERE id = ?", (found_report_id,)).fetchone())
            lost_rows = [
                dict(r)
                for r in conn.execute(
                    "SELECT * FROM lost_reports WHERE status NOT IN ('COLLECTED','REJECTED','EXPIRED')"
                ).fetchall()
            ]
            matches = _run_matching_internal(conn, lost_rows, [updated_found], staff_user["id"], staff_user["role"])
            conn.commit()
            return {
                "found_report_id": found_report_id,
                "staff_receipt_status": "CONFIRMED_CUSTODY",
                "status": "POTENTIAL_MATCH" if matches else "RECEIVED_BY_STAFF",
                "matches_created": len(matches),
            }

        if act in ("REJECT", "UNDER_INVESTIGATION"):
            new_status = "REJECTED" if act == "REJECT" else "UNDER_INVESTIGATION"
            conn.execute(
                "UPDATE found_reports SET staff_receipt_status = ?, status = ? WHERE id = ?",
                (new_status, new_status, found_report_id),
            )
            _append_audit(
                conn,
                actor_id=staff_user["id"],
                actor_role=staff_user["role"],
                action=f"FOUND_REPORT_{new_status}",
                entity_type="found_report",
                entity_id=found_report_id,
                details={"notes": notes},
            )
            conn.commit()
            return {"found_report_id": found_report_id, "status": new_status}

    raise HTTPException(status_code=400, detail="Unsupported receipt action. Use CONFIRM, REJECT, or UNDER_INVESTIGATION.")


def staff_review_claim(
    claim_id: str,
    staff_user: Dict[str, Any],
    decision: str,
    notes: str = "",
    db_path: Optional[Path] = None,
) -> Dict[str, Any]:
    init_recover_db(db_path)
    stations = _station_lookup()
    dec = decision.strip().upper()
    if dec not in ("APPROVE", "REJECT"):
        raise HTTPException(status_code=400, detail="Decision must be APPROVE or REJECT.")

    with get_recover_connection(db_path) as conn:
        claim = conn.execute("SELECT * FROM ownership_claims WHERE id = ?", (claim_id,)).fetchone()
        if not claim:
            raise HTTPException(status_code=404, detail="Ownership claim not found.")
        found = conn.execute("SELECT * FROM found_reports WHERE id = ?", (claim["found_report_id"],)).fetchone()
        if not found:
            raise HTTPException(status_code=404, detail="Associated found report not found.")
        assert_staff_station_access(staff_user, found["station_id"])

        now = utc_now_iso()
        if dec == "APPROVE":
            conn.execute(
                """
                UPDATE ownership_claims
                SET review_status = 'APPROVED', reviewed_by = ?, reviewed_at = ?, review_notes = ?
                WHERE id = ?
                """,
                (staff_user["id"], now, notes, claim_id),
            )
            conn.execute(
                "UPDATE found_reports SET status = 'READY_FOR_COLLECTION' WHERE id = ?",
                (found["id"],),
            )
            conn.execute(
                "UPDATE lost_reports SET status = 'READY_FOR_COLLECTION' WHERE id = ?",
                (claim["lost_report_id"],),
            )
            st_name = stations.get(found["station_id"], {}).get("station_name", found["station_id"])
            _create_notification(
                conn,
                user_id=claim["claimant_id"],
                report_id=claim["lost_report_id"],
                notification_type="READY_FOR_COLLECTION",
                title="Ownership verified — Ready for collection",
                message=(
                    f"Your ownership evidence for {claim['lost_report_id']} has been verified by {st_name} staff. "
                    f"Visit the {st_name} Station Customer Care / Lost Property Counter with valid photo ID to collect your item."
                ),
            )
            _append_audit(
                conn,
                actor_id=staff_user["id"],
                actor_role=staff_user["role"],
                action="OWNERSHIP_VERIFIED_READY_FOR_COLLECTION",
                entity_type="ownership_claim",
                entity_id=claim_id,
                details={"found_report_id": found["id"], "claimant_id": claim["claimant_id"], "notes": notes},
            )
            conn.commit()
            return {"claim_id": claim_id, "review_status": "APPROVED", "item_status": "READY_FOR_COLLECTION"}

        conn.execute(
            """
            UPDATE ownership_claims
            SET review_status = 'REJECTED', reviewed_by = ?, reviewed_at = ?, review_notes = ?
            WHERE id = ?
            """,
            (staff_user["id"], now, notes, claim_id),
        )
        _create_notification(
            conn,
            user_id=claim["claimant_id"],
            report_id=claim["lost_report_id"],
            notification_type="CLAIM_REJECTED",
            title="Ownership verification unsuccessful",
            message=(
                f"Station staff could not verify ownership for {claim['lost_report_id']}. "
                "You may submit stronger private evidence if you believe this item is yours."
            ),
        )
        _append_audit(
            conn,
            actor_id=staff_user["id"],
            actor_role=staff_user["role"],
            action="OWNERSHIP_CLAIM_REJECTED",
            entity_type="ownership_claim",
            entity_id=claim_id,
            details={"notes": notes},
        )
        conn.commit()
        return {"claim_id": claim_id, "review_status": "REJECTED"}


def staff_record_handover(
    found_report_id: str,
    staff_user: Dict[str, Any],
    claimant_id: Optional[str] = None,
    db_path: Optional[Path] = None,
) -> Dict[str, Any]:
    init_recover_db(db_path)
    with get_recover_connection(db_path) as conn:
        found = conn.execute("SELECT * FROM found_reports WHERE id = ?", (found_report_id,)).fetchone()
        if not found:
            raise HTTPException(status_code=404, detail="Found report not found.")
        assert_staff_station_access(staff_user, found["station_id"])

        existing_handover = conn.execute(
            "SELECT id FROM handover_records WHERE found_report_id = ?",
            (found_report_id,),
        ).fetchone()
        if existing_handover or found["status"] == "COLLECTED":
            raise HTTPException(status_code=409, detail="Duplicate handover prevented: item has already been collected.")

        approved_claim = conn.execute(
            """
            SELECT * FROM ownership_claims
            WHERE found_report_id = ? AND review_status = 'APPROVED'
            ORDER BY reviewed_at DESC LIMIT 1
            """,
            (found_report_id,),
        ).fetchone()
        if not approved_claim:
            raise HTTPException(
                status_code=400,
                detail="Cannot record handover without an approved ownership verification claim.",
            )

        resolved_claimant_id = claimant_id or approved_claim["claimant_id"]
        if resolved_claimant_id != approved_claim["claimant_id"]:
            raise HTTPException(status_code=403, detail="Claimant ID does not match the verified claim owner.")

        now = utc_now_iso()
        handover_id = f"HND-{secrets.token_hex(4).upper()}"
        conn.execute(
            """
            INSERT INTO handover_records
            (id, found_report_id, claimant_id, verified_by, handover_station_id, collected_at, handover_status)
            VALUES (?, ?, ?, ?, ?, ?, 'COLLECTED')
            """,
            (handover_id, found_report_id, resolved_claimant_id, staff_user["id"], found["station_id"], now),
        )
        conn.execute("UPDATE found_reports SET status = 'COLLECTED' WHERE id = ?", (found_report_id,))
        conn.execute("UPDATE lost_reports SET status = 'COLLECTED' WHERE id = ?", (approved_claim["lost_report_id"],))
        conn.execute(
            "UPDATE item_custody SET custody_status = 'HANDED_OVER' WHERE found_report_id = ?",
            (found_report_id,),
        )
        _create_notification(
            conn,
            user_id=resolved_claimant_id,
            report_id=approved_claim["lost_report_id"],
            notification_type="ITEM_COLLECTED",
            title="Item collected — Case closed",
            message=f"Handover {handover_id} recorded at {found['station_id']}. Thank you for using MetroMind Recover.",
        )
        _append_audit(
            conn,
            actor_id=staff_user["id"],
            actor_role=staff_user["role"],
            action="ITEM_HANDOVER_COMPLETED",
            entity_type="handover_record",
            entity_id=handover_id,
            details={
                "found_report_id": found_report_id,
                "claimant_id": resolved_claimant_id,
                "station_id": found["station_id"],
            },
        )
        conn.commit()

    return {
        "handover_id": handover_id,
        "found_report_id": found_report_id,
        "claimant_id": resolved_claimant_id,
        "verified_by": staff_user["id"],
        "handover_station_id": found["station_id"],
        "collected_at": now,
        "status": "COLLECTED",
    }


def staff_transfer_item(
    found_report_id: str,
    staff_user: Dict[str, Any],
    to_station_id: str,
    notes: str = "",
    db_path: Optional[Path] = None,
) -> Dict[str, Any]:
    init_recover_db(db_path)
    _validate_station_id(to_station_id)
    with get_recover_connection(db_path) as conn:
        found = conn.execute("SELECT * FROM found_reports WHERE id = ?", (found_report_id,)).fetchone()
        if not found:
            raise HTTPException(status_code=404, detail="Found report not found.")
        assert_staff_station_access(staff_user, found["station_id"])
        if found["status"] == "COLLECTED":
            raise HTTPException(status_code=409, detail="Cannot transfer an already collected item.")
        if found["station_id"] == to_station_id:
            raise HTTPException(status_code=400, detail="Destination station must differ from current station.")

        from_station_id = found["station_id"]
        now = utc_now_iso()
        transfer_id = f"TRF-{secrets.token_hex(4).upper()}"
        conn.execute(
            """
            INSERT INTO item_transfers
            (id, found_report_id, from_station_id, to_station_id, transferred_by, transfer_notes, transferred_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (transfer_id, found_report_id, from_station_id, to_station_id, staff_user["id"], notes, now),
        )
        conn.execute(
            "UPDATE found_reports SET station_id = ?, status = 'TRANSFERRED' WHERE id = ?",
            (to_station_id, found_report_id),
        )
        conn.execute(
            "UPDATE item_custody SET station_id = ?, custody_status = 'TRANSFERRED' WHERE found_report_id = ?",
            (to_station_id, found_report_id),
        )
        _append_audit(
            conn,
            actor_id=staff_user["id"],
            actor_role=staff_user["role"],
            action="CUSTODY_TRANSFERRED",
            entity_type="item_transfer",
            entity_id=transfer_id,
            details={"found_report_id": found_report_id, "from": from_station_id, "to": to_station_id, "notes": notes},
        )
        conn.commit()

    return {
        "transfer_id": transfer_id,
        "found_report_id": found_report_id,
        "from_station_id": from_station_id,
        "to_station_id": to_station_id,
        "transferred_by": staff_user["id"],
        "transferred_at": now,
    }


def get_admin_audit_logs(admin_user: Dict[str, Any], limit: int = 200, db_path: Optional[Path] = None) -> List[Dict[str, Any]]:
    if admin_user["role"] != "admin":
        raise HTTPException(status_code=403, detail="Administrator role required.")
    init_recover_db(db_path)
    with get_recover_connection(db_path) as conn:
        rows = conn.execute(
            "SELECT * FROM audit_logs ORDER BY timestamp DESC LIMIT ?",
            (limit,),
        ).fetchall()
    return [dict(r) for r in rows]
