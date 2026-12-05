"""AI Calling Agent & Multi-Channel Dispatch Routes (Twilio Voice + SMS + WhatsApp + Gemini Vision)."""
from __future__ import annotations

import base64
import secrets
import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from app.config import get_settings
from app.services.gemini_service import GeminiService, GeminiUnavailableError
from app.services.twilio_service import TwilioService

router = APIRouter(tags=["AI Calling Agent"])

DISPATCH_DB_PATH = Path(__file__).resolve().parent.parent / "data" / "metromind_dispatch.db"


class TwilioCallRequest(BaseModel):
    to_phone: str = Field(default="+919545696585", min_length=6, max_length=30)
    spoken_message: Optional[str] = None
    user_name: str = "Pune Commuter"
    contact_name: str = "Emergency Contact"
    latitude: float = 18.5089
    longitude: float = 73.8075
    address: str = "Vanaz Metro Station, Kothrud, Pune"
    camera_context: Optional[str] = None


class AnalyzeFrameRequest(BaseModel):
    image_base64: str = Field(..., min_length=16)


class _VisionObservation(BaseModel):
    observation: str


def _init_dispatch_db() -> None:
    DISPATCH_DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    with sqlite3.connect(str(DISPATCH_DB_PATH), timeout=5.0) as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS dispatch_attempts (
                id TEXT PRIMARY KEY,
                token TEXT NOT NULL,
                attempt_type TEXT NOT NULL,
                recipient TEXT NOT NULL,
                status TEXT NOT NULL,
                provider_sid TEXT,
                error TEXT,
                created_at TEXT NOT NULL
            )
            """
        )
        conn.commit()


def _log_attempt(
    token: str,
    attempt_type: str,
    recipient: str,
    status: str,
    provider_sid: Optional[str],
    error: Optional[str],
) -> None:
    _init_dispatch_db()
    with sqlite3.connect(str(DISPATCH_DB_PATH), timeout=5.0) as conn:
        conn.execute(
            """
            INSERT INTO dispatch_attempts (id, token, attempt_type, recipient, status, provider_sid, error, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                f"dsp_{secrets.token_hex(6)}",
                token,
                attempt_type,
                recipient,
                status,
                provider_sid,
                error,
                datetime.now(timezone.utc).isoformat(),
            ),
        )
        conn.commit()


@router.post("/sharing/{token}/call-twilio")
async def trigger_twilio_call_and_dispatch(token: str, payload: TwilioCallRequest) -> Dict[str, Any]:
    if not token or not token.strip():
        raise HTTPException(status_code=400, detail="Session token is required.")

    settings = get_settings()
    lat = payload.latitude
    lng = payload.longitude
    addr = (payload.address or "").strip() or "Pune Metro Corridor"
    target_phone = TwilioService.normalize_phone(payload.to_phone)

    if payload.spoken_message and payload.spoken_message.strip():
        spoken = payload.spoken_message.strip()
    else:
        spoken = (
            f"Hello {payload.contact_name}. This is Sathi AI calling on behalf of {payload.user_name}. "
            f"{payload.user_name} may be in danger and triggered an emergency alert. "
            f"Their latest verified location is near {addr} (latitude {lat:.4f}, longitude {lng:.4f}). "
            f"Please check your MetroMind dashboard immediately."
        )
        if payload.camera_context and payload.camera_context.strip():
            spoken += f" Visual context from their camera: {payload.camera_context.strip()}"

    call_result = await TwilioService.place_emergency_voice_call(target_phone, spoken)

    base_url = (settings.web_dashboard_base_url or "http://localhost:5173").rstrip("/")
    text_alert = (
        f"EMERGENCY ALERT (MetroMind Sathi): {payload.user_name} needs help!\n"
        f"Location: {addr}\n"
        f"Google Maps: https://maps.google.com/?q={lat},{lng}\n"
        f"Live Dashboard: {base_url}/emergency/{token}"
    )
    if payload.camera_context and payload.camera_context.strip():
        text_alert += f"\nCamera Context: {payload.camera_context.strip()}"

    msg_results = await TwilioService.send_location_messages(target_phone, text_alert)

    # Persist audit rows for voice call, SMS, and WhatsApp attempts
    _log_attempt(
        token=token,
        attempt_type="VOICE_CALL",
        recipient=call_result.get("to", target_phone),
        status=call_result.get("status", "failed"),
        provider_sid=call_result.get("call_sid"),
        error=call_result.get("error"),
    )
    _log_attempt(
        token=token,
        attempt_type="SMS",
        recipient=target_phone,
        status=msg_results["sms"].get("status", "failed"),
        provider_sid=msg_results["sms"].get("sid"),
        error=msg_results["sms"].get("error"),
    )
    _log_attempt(
        token=token,
        attempt_type="WHATSAPP",
        recipient=target_phone,
        status=msg_results["whatsapp"].get("status", "failed"),
        provider_sid=msg_results["whatsapp"].get("sid"),
        error=msg_results["whatsapp"].get("error"),
    )

    return {
        "success": call_result["success"],
        "mode": call_result["mode"],
        "to": call_result["to"],
        "call_sid": call_result["call_sid"],
        "status": call_result["status"],
        "error": call_result["error"],
        "spoken_message": spoken,
        "sms": msg_results["sms"],
        "whatsapp": msg_results["whatsapp"],
    }


@router.get("/sharing/{token}/attempts")
def list_dispatch_attempts(token: str) -> Dict[str, Any]:
    _init_dispatch_db()
    with sqlite3.connect(str(DISPATCH_DB_PATH), timeout=5.0) as conn:
        conn.row_factory = sqlite3.Row
        rows = conn.execute(
            "SELECT * FROM dispatch_attempts WHERE token = ? ORDER BY created_at DESC LIMIT 30",
            (token,),
        ).fetchall()
    return {"token": token, "attempts": [dict(r) for r in rows]}


@router.post("/agent/analyze-frame")
def analyze_camera_frame(payload: AnalyzeFrameRequest) -> Dict[str, Any]:
    raw_b64 = payload.image_base64.strip()
    if "," in raw_b64 and raw_b64.startswith("data:"):
        raw_b64 = raw_b64.split(",", 1)[1]
    try:
        img_bytes = base64.b64decode(raw_b64, validate=True)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid base64 image payload.")

    gemini = GeminiService()
    if not gemini.is_configured:
        return {
            "ai_powered": False,
            "observation": "Camera frame captured locally (Gemini Vision unavailable — configure GEMINI_API_KEY).",
        }

    prompt = (
        "Describe this transit safety camera frame in 1 concise factual sentence for an emergency contact "
        "(lighting, crowd/surroundings, visible signage or transit area). Do not guess identities. "
        'Return JSON: {"observation": "string"}.'
    )
    try:
        parsed = gemini.generate_structured(
            prompt=prompt,
            response_model=_VisionObservation,
            image_bytes=img_bytes,
            image_mime="image/jpeg",
        )
        return {"ai_powered": True, "observation": parsed.observation}
    except GeminiUnavailableError as exc:
        return {"ai_powered": False, "observation": f"Camera frame captured ({exc})"}
