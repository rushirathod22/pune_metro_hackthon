"""Pydantic schemas for MetroMind Recover."""
from __future__ import annotations

from typing import Literal, Optional
from pydantic import BaseModel, Field


ItemCategory = Literal["phone", "wallet", "bag", "keys", "documents", "electronics", "other"]
ContactPreference = Literal["in_app", "email", "sms"]


class RegisterRequest(BaseModel):
    email: str = Field(..., min_length=5, max_length=160)
    full_name: str = Field(..., min_length=2, max_length=120)
    password: str = Field(..., min_length=6, max_length=120)
    notification_consent: bool = True


class LoginRequest(BaseModel):
    email: str
    password: str


class DemoLoginRequest(BaseModel):
    demo_user_id: str


class ProvisionStaffRequest(BaseModel):
    email: str = Field(..., min_length=5, max_length=160)
    full_name: str = Field(..., min_length=2, max_length=120)
    password: str = Field(..., min_length=6, max_length=120)
    station_id: str
    role: Literal["staff", "admin"] = "staff"


class LostReportCreateRequest(BaseModel):
    item_category: ItemCategory
    description: str = Field(..., min_length=4, max_length=600)
    station_id: str
    station_area: str = Field(..., min_length=2, max_length=120)
    last_seen_at: str = Field(..., min_length=4, max_length=80)
    private_evidence: str = Field(..., min_length=4, max_length=600)
    contact_preference: ContactPreference = "in_app"
    photo_reference: Optional[str] = None
    is_simulated: bool = False


class FoundReportCreateRequest(BaseModel):
    item_category: ItemCategory
    description: str = Field(..., min_length=4, max_length=600)
    station_id: str
    station_area: str = Field(..., min_length=2, max_length=120)
    found_at: str = Field(..., min_length=4, max_length=80)
    photo_reference: Optional[str] = None
    is_simulated: bool = False


class OwnershipClaimCreateRequest(BaseModel):
    lost_report_id: str
    found_report_id: str
    ownership_evidence: str = Field(..., min_length=4, max_length=1000)


class StaffReceiptRequest(BaseModel):
    action: Literal["CONFIRM", "REJECT", "UNDER_INVESTIGATION"] = "CONFIRM"
    storage_location: str = "Station Lost Property Locker A1"
    notes: str = ""


class StaffClaimReviewRequest(BaseModel):
    decision: Literal["APPROVE", "REJECT"]
    notes: str = ""


class StaffHandoverRequest(BaseModel):
    claimant_id: Optional[str] = None


class StaffTransferRequest(BaseModel):
    to_station_id: str
    notes: str = ""
