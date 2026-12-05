"""API routes for MetroMind Recover (Passenger, Station Staff, and Admin)."""
from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse

from app.schemas.recover import (
    DemoLoginRequest,
    FoundReportCreateRequest,
    LoginRequest,
    LostReportCreateRequest,
    OwnershipClaimCreateRequest,
    ProvisionStaffRequest,
    RegisterRequest,
    StaffClaimReviewRequest,
    StaffHandoverRequest,
    StaffReceiptRequest,
    StaffTransferRequest,
)
from app.services.recover_auth_service import (
    get_current_user,
    list_demo_accounts,
    login_demo_account,
    login_user,
    provision_staff_account,
    register_passenger,
    require_admin,
    require_staff,
)
from app.services.recover_security import PRIVATE_UPLOAD_DIR, save_private_upload
from app.services.recover_service import (
    attach_claim_evidence_file,
    get_admin_audit_logs,
    get_matches_for_lost_report,
    get_report_details,
    get_staff_dashboard,
    get_user_notifications,
    list_my_reports,
    mark_notification_read,
    staff_confirm_receipt,
    staff_record_handover,
    staff_review_claim,
    staff_transfer_item,
    submit_found_report,
    submit_lost_report,
    submit_ownership_claim,
)

passenger_router = APIRouter(prefix="/recover", tags=["MetroMind Recover - Passenger"])
staff_router = APIRouter(prefix="/staff/recover", tags=["MetroMind Recover - Station Staff"])
admin_router = APIRouter(prefix="/admin/recover", tags=["MetroMind Recover - Admin"])


# ---------------------------------------------------------------------------
# Authentication & Demo Account Endpoints
# ---------------------------------------------------------------------------


@passenger_router.get("/auth/demo-accounts")
def get_demo_accounts() -> dict:
    return {
        "note": "Demo accounts are clearly labeled and intended for testing MetroMind Recover workflows.",
        "accounts": list_demo_accounts(),
    }


@passenger_router.post("/auth/register")
def auth_register(payload: RegisterRequest) -> dict:
    return register_passenger(
        email=payload.email,
        full_name=payload.full_name,
        password=payload.password,
        notification_consent=payload.notification_consent,
    )


@passenger_router.post("/auth/login")
def auth_login(payload: LoginRequest) -> dict:
    return login_user(email=payload.email, password=payload.password)


@passenger_router.post("/auth/demo-login")
def auth_demo_login(payload: DemoLoginRequest) -> dict:
    return login_demo_account(payload.demo_user_id)


@passenger_router.get("/auth/me")
def auth_me(user: dict = Depends(get_current_user)) -> dict:
    return {"user": user}


# ---------------------------------------------------------------------------
# Passenger Endpoints
# ---------------------------------------------------------------------------


@passenger_router.post("/upload")
async def upload_item_photo(
    file: UploadFile = File(...),
    user: dict = Depends(get_current_user),
) -> dict:
    file_id = await save_private_upload(file, prefix="item")
    return {"photo_reference": file_id, "uploaded_by": user["id"]}


@passenger_router.get("/files/{file_id}")
def get_private_file(file_id: str, user: dict = Depends(get_current_user)):
    # Only staff/admin can view private uploads via this authenticated endpoint
    if user.get("role") not in ("staff", "admin"):
        raise HTTPException(status_code=403, detail="Only authorised station staff or admins may access private photos.")
    safe_name = file_id.replace("/", "").replace("\\", "")
    target = PRIVATE_UPLOAD_DIR / safe_name
    if not target.is_file():
        raise HTTPException(status_code=404, detail="Private file not found.")
    return FileResponse(target)


@passenger_router.post("/lost")
def create_lost_report(
    payload: LostReportCreateRequest,
    user: dict = Depends(get_current_user),
) -> dict:
    return submit_lost_report(
        user=user,
        item_category=payload.item_category,
        description=payload.description,
        station_id=payload.station_id,
        station_area=payload.station_area,
        last_seen_at=payload.last_seen_at,
        private_evidence=payload.private_evidence,
        contact_preference=payload.contact_preference,
        photo_reference=payload.photo_reference,
        is_simulated=payload.is_simulated,
    )


@passenger_router.post("/found")
def create_found_report(
    payload: FoundReportCreateRequest,
    user: dict = Depends(get_current_user),
) -> dict:
    return submit_found_report(
        user=user,
        item_category=payload.item_category,
        description=payload.description,
        station_id=payload.station_id,
        station_area=payload.station_area,
        found_at=payload.found_at,
        photo_reference=payload.photo_reference,
        is_simulated=payload.is_simulated,
    )


@passenger_router.get("/reports")
def list_reports(user: dict = Depends(get_current_user)) -> dict:
    return list_my_reports(user)


@passenger_router.get("/reports/{report_id}")
def get_report(report_id: str, user: dict = Depends(get_current_user)) -> dict:
    return get_report_details(report_id, user)


@passenger_router.get("/matches/{lost_report_id}")
def get_matches(lost_report_id: str, user: dict = Depends(get_current_user)) -> dict:
    return get_matches_for_lost_report(lost_report_id, user)


@passenger_router.post("/claims")
def create_claim(
    payload: OwnershipClaimCreateRequest,
    user: dict = Depends(get_current_user),
) -> dict:
    return submit_ownership_claim(
        user=user,
        lost_report_id=payload.lost_report_id,
        found_report_id=payload.found_report_id,
        ownership_evidence=payload.ownership_evidence,
    )


@passenger_router.post("/claims/{claim_id}/evidence")
async def upload_claim_evidence(
    claim_id: str,
    file: UploadFile = File(...),
    note: Optional[str] = Form(default=""),
    user: dict = Depends(get_current_user),
) -> dict:
    file_id = await save_private_upload(file, prefix="evidence")
    return attach_claim_evidence_file(
        user=user,
        claim_id=claim_id,
        file_id=file_id,
        additional_note=note or "",
    )


@passenger_router.get("/notifications")
def list_notifications(user: dict = Depends(get_current_user)) -> dict:
    items = get_user_notifications(user)
    return {
        "unread_count": sum(1 for n in items if not n["is_read"]),
        "notifications": items,
    }


@passenger_router.post("/notifications/{notification_id}/read")
def read_notification(notification_id: str, user: dict = Depends(get_current_user)) -> dict:
    return mark_notification_read(user, notification_id)


# ---------------------------------------------------------------------------
# Station Staff Endpoints
# ---------------------------------------------------------------------------


@staff_router.get("/dashboard")
def staff_dashboard(staff_user: dict = Depends(require_staff)) -> dict:
    return get_staff_dashboard(staff_user)


@staff_router.post("/{found_report_id}/receipt")
def confirm_receipt(
    found_report_id: str,
    payload: StaffReceiptRequest,
    staff_user: dict = Depends(require_staff),
) -> dict:
    return staff_confirm_receipt(
        found_report_id=found_report_id,
        staff_user=staff_user,
        action=payload.action,
        storage_location=payload.storage_location,
        notes=payload.notes,
    )


@staff_router.post("/claims/{claim_id}/review")
def review_claim(
    claim_id: str,
    payload: StaffClaimReviewRequest,
    staff_user: dict = Depends(require_staff),
) -> dict:
    return staff_review_claim(
        claim_id=claim_id,
        staff_user=staff_user,
        decision=payload.decision,
        notes=payload.notes,
    )


@staff_router.post("/{found_report_id}/handover")
def record_handover(
    found_report_id: str,
    payload: StaffHandoverRequest,
    staff_user: dict = Depends(require_staff),
) -> dict:
    return staff_record_handover(
        found_report_id=found_report_id,
        staff_user=staff_user,
        claimant_id=payload.claimant_id,
    )


@staff_router.post("/{found_report_id}/transfer")
def transfer_item(
    found_report_id: str,
    payload: StaffTransferRequest,
    staff_user: dict = Depends(require_staff),
) -> dict:
    return staff_transfer_item(
        found_report_id=found_report_id,
        staff_user=staff_user,
        to_station_id=payload.to_station_id,
        notes=payload.notes,
    )


# ---------------------------------------------------------------------------
# Admin Endpoints
# ---------------------------------------------------------------------------


@admin_router.get("/audit")
def admin_audit(limit: int = 200, admin_user: dict = Depends(require_admin)) -> dict:
    logs = get_admin_audit_logs(admin_user, limit=limit)
    return {"count": len(logs), "audit_logs": logs}


@admin_router.post("/staff")
def admin_provision_staff(
    payload: ProvisionStaffRequest,
    admin_user: dict = Depends(require_admin),
) -> dict:
    user = provision_staff_account(
        admin_user=admin_user,
        email=payload.email,
        full_name=payload.full_name,
        password=payload.password,
        station_id=payload.station_id,
        role=payload.role,
    )
    return {"user": user}
