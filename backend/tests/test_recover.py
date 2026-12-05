"""End-to-end integration tests for MetroMind Recover (Lost & Found, Custody, Matching, Claims, Handover, RBAC, Audit)."""
from __future__ import annotations

import io
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.services.recover_db import RECOVER_DB_PATH, get_recover_connection, init_recover_db

client = TestClient(app)


@pytest.fixture(autouse=True)
def clean_recover_db():
    init_recover_db()
    with get_recover_connection() as conn:
        for tbl in (
            "audit_logs",
            "notifications",
            "handover_records",
            "item_transfers",
            "item_custody",
            "ownership_claims",
            "potential_matches",
            "found_reports",
            "lost_reports",
            "recover_users",
        ):
            conn.execute(f"DELETE FROM {tbl}")
        conn.commit()
    init_recover_db()
    yield


def _demo_headers(demo_id: str) -> dict:
    resp = client.post("/api/recover/auth/demo-login", json={"demo_user_id": demo_id})
    assert resp.status_code == 200
    return {"Authorization": f"Bearer {resp.json()['access_token']}"}


def test_lost_phone_recovery_end_to_end_demo():
    """
    Full PRD End-to-End Demo:
    Passenger A loses black smartphone at Vanaz ticket counter (09:30) ->
    Passenger B finds it (09:40) -> Vanaz staff confirms physical receipt ->
    AI/matching finds candidate -> Passenger A gets private notification & submits evidence ->
    Station staff verifies ownership & records handover -> Duplicate handover blocked -> Audit verified.
    """
    pass_a_hdr = _demo_headers("usr_demo_pass_a")
    pass_b_hdr = _demo_headers("usr_demo_pass_b")
    vanaz_staff_hdr = _demo_headers("usr_demo_staff_vanaz")
    district_staff_hdr = _demo_headers("usr_demo_staff_district")
    admin_hdr = _demo_headers("usr_demo_admin")

    # 1. Passenger A reports lost phone at Vanaz
    with patch("app.services.recover_matching_service.GeminiService.is_configured", False):
        lost_resp = client.post(
            "/api/recover/lost",
            headers=pass_a_hdr,
            json={
                "item_category": "phone",
                "description": "Black smartphone with matte protective case",
                "station_id": "PM_L2_01",
                "station_area": "Ticket counter",
                "last_seen_at": "2026-12-05T09:30:00",
                "private_evidence": "IMEI ending 4821 and blue cat sticker inside MagSafe case",
                "contact_preference": "in_app",
                "is_simulated": True,
            },
        )
    assert lost_resp.status_code == 200
    lost_id = lost_resp.json()["report_id"]
    assert lost_id.startswith("LF-VAN-")
    assert lost_resp.json()["status"] == "REPORTED"

    # Verify private evidence is encrypted at rest in SQLite
    with get_recover_connection() as conn:
        row = conn.execute("SELECT private_evidence_enc FROM lost_reports WHERE id = ?", (lost_id,)).fetchone()
        assert row["private_evidence_enc"].startswith("enc_v1:")
        assert "4821" not in row["private_evidence_enc"]

    # 2. Passenger B submits found-item report at Vanaz
    found_resp = client.post(
        "/api/recover/found",
        headers=pass_b_hdr,
        json={
            "item_category": "electronics",
            "description": "Black smartphone in MagSafe case found near ticket counter",
            "station_id": "PM_L2_01",
            "station_area": "Ticket counter",
            "found_at": "2026-12-05T09:40:00",
            "is_simulated": True,
        },
    )
    assert found_resp.status_code == 200
    found_id = found_resp.json()["report_id"]
    assert found_id.startswith("FD-VAN-")
    assert found_resp.json()["staff_receipt_status"] == "AWAITING_STAFF_CONFIRMATION"

    # Privacy check: Passenger A cannot view Passenger B's found report directly
    forbidden_view = client.get(f"/api/recover/reports/{found_id}", headers=pass_a_hdr)
    assert forbidden_view.status_code == 403

    # Passenger A cannot submit a claim before staff confirms physical custody
    premature_claim = client.post(
        "/api/recover/claims",
        headers=pass_a_hdr,
        json={
            "lost_report_id": lost_id,
            "found_report_id": found_id,
            "ownership_evidence": "IMEI ending 4821",
        },
    )
    assert premature_claim.status_code == 400

    # 3. Vanaz Station Staff confirms physical receipt -> triggers matching & private notification
    with patch("app.services.recover_matching_service.GeminiService.is_configured", False):
        receipt_resp = client.post(
            f"/api/staff/recover/{found_id}/receipt",
            headers=vanaz_staff_hdr,
            json={"action": "CONFIRM", "storage_location": "Vanaz Counter Safe B2"},
        )
    assert receipt_resp.status_code == 200
    assert receipt_resp.json()["staff_receipt_status"] == "CONFIRMED_CUSTODY"
    assert receipt_resp.json()["matches_created"] == 1

    # 4. Passenger A receives private notification & sees match without leaked found description
    notif_resp = client.get("/api/recover/notifications", headers=pass_a_hdr)
    assert notif_resp.status_code == 200
    assert notif_resp.json()["unread_count"] >= 1
    assert notif_resp.json()["notifications"][0]["notification_type"] == "POTENTIAL_MATCH"

    matches_resp = client.get(f"/api/recover/matches/{lost_id}", headers=pass_a_hdr)
    assert matches_resp.status_code == 200
    matches = matches_resp.json()["matches"]
    assert len(matches) == 1
    assert matches[0]["found_report_id"] == found_id
    assert "description" not in matches[0]  # Private found description withheld before verification
    assert "MagSafe" not in str(matches[0])

    # 5. Passenger A submits ownership claim + uploads PNG evidence
    claim_resp = client.post(
        "/api/recover/claims",
        headers=pass_a_hdr,
        json={
            "lost_report_id": lost_id,
            "found_report_id": found_id,
            "ownership_evidence": "IMEI ends in 4821, blue cat sticker inside case",
        },
    )
    assert claim_resp.status_code == 200
    claim_id = claim_resp.json()["claim_id"]

    # Duplicate active claim prevented
    dup_claim = client.post(
        "/api/recover/claims",
        headers=pass_a_hdr,
        json={
            "lost_report_id": lost_id,
            "found_report_id": found_id,
            "ownership_evidence": "Duplicate attempt",
        },
    )
    assert dup_claim.status_code == 409

    fake_png = io.BytesIO(b"\x89PNG\r\n\x1a\n" + b"0" * 64)
    ev_resp = client.post(
        f"/api/recover/claims/{claim_id}/evidence",
        headers=pass_a_hdr,
        files={"file": ("proof.png", fake_png, "image/png")},
        data={"note": "Purchase invoice screenshot"},
    )
    assert ev_resp.status_code == 200

    # 6. Station-level RBAC check: District Court staff CANNOT review Vanaz claim
    wrong_staff_review = client.post(
        f"/api/staff/recover/claims/{claim_id}/review",
        headers=district_staff_hdr,
        json={"decision": "APPROVE", "notes": "Cross-station attempt"},
    )
    assert wrong_staff_review.status_code == 403

    # Passenger cannot access staff dashboard
    pass_staff_attempt = client.get("/api/staff/recover/dashboard", headers=pass_a_hdr)
    assert pass_staff_attempt.status_code == 403

    # 7. Vanaz staff approves ownership claim -> READY_FOR_COLLECTION
    approve_resp = client.post(
        f"/api/staff/recover/claims/{claim_id}/review",
        headers=vanaz_staff_hdr,
        json={"decision": "APPROVE", "notes": "Matched IMEI and sticker inside case"},
    )
    assert approve_resp.status_code == 200
    assert approve_resp.json()["item_status"] == "READY_FOR_COLLECTION"

    # 8. Vanaz staff records handover -> COLLECTED
    handover_resp = client.post(
        f"/api/staff/recover/{found_id}/handover",
        headers=vanaz_staff_hdr,
        json={},
    )
    assert handover_resp.status_code == 200
    assert handover_resp.json()["status"] == "COLLECTED"
    assert handover_resp.json()["verified_by"] == "usr_demo_staff_vanaz"

    # Duplicate handover prevented
    dup_handover = client.post(
        f"/api/staff/recover/{found_id}/handover",
        headers=vanaz_staff_hdr,
        json={},
    )
    assert dup_handover.status_code == 409

    # 9. Admin audit trail contains full lifecycle events
    audit_resp = client.get("/api/admin/recover/audit", headers=admin_hdr)
    assert audit_resp.status_code == 200
    actions = {a["action"] for a in audit_resp.json()["audit_logs"]}
    assert "LOST_REPORT_SUBMITTED" in actions
    assert "FOUND_REPORT_SUBMITTED" in actions
    assert "PHYSICAL_RECEIPT_CONFIRMED" in actions
    assert "MATCH_IDENTIFIED" in actions
    assert "OWNERSHIP_CLAIM_SUBMITTED" in actions
    assert "OWNERSHIP_VERIFIED_READY_FOR_COLLECTION" in actions
    assert "ITEM_HANDOVER_COMPLETED" in actions


def test_interstation_transfer_and_custody_scope():
    pass_b_hdr = _demo_headers("usr_demo_pass_b")
    vanaz_staff_hdr = _demo_headers("usr_demo_staff_vanaz")
    district_staff_hdr = _demo_headers("usr_demo_staff_district")

    found_resp = client.post(
        "/api/recover/found",
        headers=pass_b_hdr,
        json={
            "item_category": "wallet",
            "description": "Brown leather wallet found on Aqua Line train",
            "station_id": "PM_L2_01",
            "station_area": "Train",
            "found_at": "2026-12-05T10:15:00",
        },
    )
    found_id = found_resp.json()["report_id"]

    with patch("app.services.recover_matching_service.GeminiService.is_configured", False):
        client.post(
            f"/api/staff/recover/{found_id}/receipt",
            headers=vanaz_staff_hdr,
            json={"action": "CONFIRM", "storage_location": "Vanaz Safe"},
        )

    tr_resp = client.post(
        f"/api/staff/recover/{found_id}/transfer",
        headers=vanaz_staff_hdr,
        json={"to_station_id": "PM_L1_11", "notes": "Transferred to central interchange office"},
    )
    assert tr_resp.status_code == 200
    assert tr_resp.json()["to_station_id"] == "PM_L1_11"

    # Now District Court staff sees it, and Vanaz staff can no longer mutate it
    dc_dash = client.get("/api/staff/recover/dashboard", headers=district_staff_hdr)
    assert dc_dash.status_code == 200
    assert any(item["id"] == found_id for item in dc_dash.json()["received_items"])


def test_incompatible_category_not_matched():
    pass_a_hdr = _demo_headers("usr_demo_pass_a")
    pass_b_hdr = _demo_headers("usr_demo_pass_b")
    vanaz_staff_hdr = _demo_headers("usr_demo_staff_vanaz")

    with patch("app.services.recover_matching_service.GeminiService.is_configured", False):
        lost_resp = client.post(
            "/api/recover/lost",
            headers=pass_a_hdr,
            json={
                "item_category": "keys",
                "description": "Silver house keys with red tag",
                "station_id": "PM_L2_01",
                "station_area": "Platform",
                "last_seen_at": "2026-12-05T08:00:00",
                "private_evidence": "3 brass keys and red gym fob",
            },
        )
        found_resp = client.post(
            "/api/recover/found",
            headers=pass_b_hdr,
            json={
                "item_category": "phone",
                "description": "White smartphone on platform bench",
                "station_id": "PM_L2_01",
                "station_area": "Platform",
                "found_at": "2026-12-05T08:10:00",
            },
        )
        rec_resp = client.post(
            f"/api/staff/recover/{found_resp.json()['report_id']}/receipt",
            headers=vanaz_staff_hdr,
            json={"action": "CONFIRM"},
        )
    assert rec_resp.json()["matches_created"] == 0
    matches = client.get(f"/api/recover/matches/{lost_resp.json()['report_id']}", headers=pass_a_hdr).json()["matches"]
    assert matches == []
