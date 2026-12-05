"""Twilio Outbound Voice Call, Auto SMS, and Auto WhatsApp Dispatch Service."""
from __future__ import annotations

import re
from html import escape
from typing import Any, Dict
from urllib.parse import quote_plus

import httpx

from app.config import get_settings

TWILIO_API_BASE = "https://api.twilio.com/2010-04-01"


class TwilioService:
    """Async Twilio REST API client with trial-account Twimlet fallback and honest error reporting."""

    @staticmethod
    def is_configured() -> bool:
        s = get_settings()
        return bool(
            s.twilio_account_sid.strip()
            and s.twilio_auth_token.strip()
            and s.twilio_from_number.strip()
        )

    @staticmethod
    def normalize_phone(phone: str) -> str:
        """Strip everything except 0-9 and +. Prepend +91 for 10-digit numbers."""
        cleaned = re.sub(r"[^0-9+]", "", (phone or "").strip())
        if not cleaned:
            return ""
        if not cleaned.startswith("+"):
            if len(cleaned) == 10:
                return f"+91{cleaned}"
            return f"+{cleaned}"
        return cleaned

    @staticmethod
    async def place_emergency_voice_call(to_phone: str, spoken_message: str) -> Dict[str, Any]:
        s = get_settings()
        normalized_to = TwilioService.normalize_phone(to_phone)
        if not TwilioService.is_configured():
            return {
                "success": False,
                "mode": "UNCONFIGURED",
                "to": normalized_to,
                "call_sid": None,
                "status": "unconfigured",
                "error": "Twilio credentials (TWILIO_ACCOUNT_SID / TWILIO_AUTH_TOKEN / TWILIO_FROM_NUMBER) are not configured.",
            }

        if not normalized_to:
            return {
                "success": False,
                "mode": "TWILIO_ERROR",
                "to": normalized_to,
                "call_sid": None,
                "status": "invalid_phone",
                "error": "A valid recipient phone number is required.",
            }

        escaped_msg = escape(spoken_message)
        twiml = (
            '<?xml version="1.0" encoding="UTF-8"?>'
            "<Response>"
            f'<Say voice="Polly.Aditi" language="en-IN">{escaped_msg}</Say>'
            '<Pause length="1"/>'
            f'<Say voice="Polly.Aditi" language="en-IN">Repeating alert. {escaped_msg}</Say>'
            "</Response>"
        )

        url = f"{TWILIO_API_BASE}/Accounts/{s.twilio_account_sid.strip()}/Calls.json"
        auth = (s.twilio_account_sid.strip(), s.twilio_auth_token.strip())
        from_num = TwilioService.normalize_phone(s.twilio_from_number)

        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(
                url,
                auth=auth,
                data={"To": normalized_to, "From": from_num, "Twiml": twiml},
            )
            data = _safe_json(resp)

            # Trial fallback when inline TwiML is blocked by Twilio trial account
            if resp.status_code not in (200, 201) and "trial accounts" in str(data.get("message", "")).lower():
                twimlet_url = f"https://twimlets.com/message?Message%5B0%5D={quote_plus(spoken_message)}"
                resp = await client.post(
                    url,
                    auth=auth,
                    data={"To": normalized_to, "From": from_num, "Url": twimlet_url},
                )
                data = _safe_json(resp)

        if resp.status_code in (200, 201):
            return {
                "success": True,
                "mode": "TWILIO_LIVE",
                "to": normalized_to,
                "call_sid": data.get("sid"),
                "status": data.get("status", "queued"),
                "error": None,
            }

        return {
            "success": False,
            "mode": "TWILIO_ERROR",
            "to": normalized_to,
            "call_sid": None,
            "status": "failed",
            "error": data.get("message") or f"Twilio returned HTTP {resp.status_code}",
        }

    @staticmethod
    async def send_location_messages(to_phone: str, message_body: str) -> Dict[str, Any]:
        s = get_settings()
        normalized_to = TwilioService.normalize_phone(to_phone)
        if not TwilioService.is_configured():
            unconf = {
                "success": False,
                "sid": None,
                "status": "unconfigured",
                "error": "Twilio credentials are not configured.",
            }
            return {"sms": dict(unconf), "whatsapp": dict(unconf)}

        url = f"{TWILIO_API_BASE}/Accounts/{s.twilio_account_sid.strip()}/Messages.json"
        auth = (s.twilio_account_sid.strip(), s.twilio_auth_token.strip())
        from_sms = TwilioService.normalize_phone(s.twilio_from_number)

        results: Dict[str, Any] = {}
        async with httpx.AsyncClient(timeout=10.0) as client:
            # 1. Auto SMS
            sms_resp = await client.post(
                url,
                auth=auth,
                data={"To": normalized_to, "From": from_sms, "Body": message_body},
            )
            sms_data = _safe_json(sms_resp)
            if sms_resp.status_code in (200, 201):
                results["sms"] = {
                    "success": True,
                    "sid": sms_data.get("sid"),
                    "status": sms_data.get("status", "queued"),
                    "error": None,
                }
            else:
                results["sms"] = {
                    "success": False,
                    "sid": None,
                    "status": "failed",
                    "error": sms_data.get("message") or f"Twilio SMS HTTP {sms_resp.status_code}",
                }

            # 2. Auto WhatsApp
            wa_from_raw = (s.twilio_whatsapp_from or "").strip()
            if wa_from_raw:
                wa_from = wa_from_raw if wa_from_raw.startswith("whatsapp:") else f"whatsapp:{TwilioService.normalize_phone(wa_from_raw)}"
                wa_to = normalized_to if normalized_to.startswith("whatsapp:") else f"whatsapp:{normalized_to}"
                wa_resp = await client.post(
                    url,
                    auth=auth,
                    data={"To": wa_to, "From": wa_from, "Body": message_body},
                )
                wa_data = _safe_json(wa_resp)
                if wa_resp.status_code in (200, 201):
                    results["whatsapp"] = {
                        "success": True,
                        "sid": wa_data.get("sid"),
                        "status": wa_data.get("status", "queued"),
                        "error": None,
                    }
                else:
                    results["whatsapp"] = {
                        "success": False,
                        "sid": None,
                        "status": "failed",
                        "error": wa_data.get("message") or f"Twilio WhatsApp HTTP {wa_resp.status_code}",
                    }
            else:
                results["whatsapp"] = {
                    "success": False,
                    "sid": None,
                    "status": "unconfigured",
                    "error": "TWILIO_WHATSAPP_FROM is not configured.",
                }

        return results


def _safe_json(resp: httpx.Response) -> Dict[str, Any]:
    try:
        return resp.json()
    except Exception:
        return {}
