"""Tests for AI Calling Agent & Multi-Channel Dispatch (Twilio Voice + SMS + WhatsApp + Vision)."""
from __future__ import annotations

import base64
from unittest.mock import AsyncMock, MagicMock, patch

from fastapi.testclient import TestClient

from app.main import app
from app.services.twilio_service import TwilioService

client = TestClient(app)


def test_phone_normalization():
    assert TwilioService.normalize_phone("9545696585") == "+919545696585"
    assert TwilioService.normalize_phone("+91 95456-96585") == "+919545696585"
    assert TwilioService.normalize_phone("17372212163") == "+17372212163"


def test_unconfigured_twilio_reports_honestly():
    with patch("app.services.twilio_service.TwilioService.is_configured", return_value=False):
        resp = client.post(
            "/api/v1/sharing/test-tok-1/call-twilio",
            json={"to_phone": "9545696585"},
        )
    assert resp.status_code == 200
    data = resp.json()
    assert data["success"] is False
    assert data["mode"] == "UNCONFIGURED"
    assert data["to"] == "+919545696585"
    assert data["sms"]["success"] is False
    assert data["whatsapp"]["success"] is False


def test_twilio_trial_twimlet_fallback_and_auto_dispatch():
    # Simulate: 1) Calls.json rejects inline Twiml on trial -> 2) Twimlet retry succeeds ->
    # 3) SMS succeeds -> 4) WhatsApp succeeds
    call_reject = MagicMock(status_code=400)
    call_reject.json.return_value = {"message": "Trial accounts cannot use inline TwiML here"}

    call_ok = MagicMock(status_code=201)
    call_ok.json.return_value = {"sid": "CA123456", "status": "queued"}

    sms_ok = MagicMock(status_code=201)
    sms_ok.json.return_value = {"sid": "SM123456", "status": "queued"}

    wa_ok = MagicMock(status_code=201)
    wa_ok.json.return_value = {"sid": "WA123456", "status": "queued"}

    mock_client = AsyncMock()
    mock_client.__aenter__.return_value = mock_client
    mock_client.__aexit__.return_value = False
    mock_client.post.side_effect = [call_reject, call_ok, sms_ok, wa_ok]

    with patch("app.services.twilio_service.TwilioService.is_configured", return_value=True), patch(
        "app.services.twilio_service.get_settings"
    ) as mock_settings, patch("app.services.twilio_service.httpx.AsyncClient", return_value=mock_client):
        mock_settings.return_value.twilio_account_sid = "ACtest"
        mock_settings.return_value.twilio_auth_token = "toktest"
        mock_settings.return_value.twilio_from_number = "+17372212163"
        mock_settings.return_value.twilio_whatsapp_from = "whatsapp:+14155238886"
        mock_settings.return_value.web_dashboard_base_url = "http://localhost:5173"

        resp = client.post(
            "/api/v1/sharing/test-tok-live/call-twilio",
            json={
                "to_phone": "+919545696585",
                "user_name": "Aarav",
                "contact_name": "Priya",
                "latitude": 18.5089,
                "longitude": 73.8075,
                "address": "Vanaz Metro Station",
            },
        )

    assert resp.status_code == 200
    data = resp.json()
    assert data["success"] is True
    assert data["mode"] == "TWILIO_LIVE"
    assert data["call_sid"] == "CA123456"
    assert data["sms"]["success"] is True and data["sms"]["sid"] == "SM123456"
    assert data["whatsapp"]["success"] is True and data["whatsapp"]["sid"] == "WA123456"

    # Verify Twimlet fallback was used on 2nd call
    second_call_data = mock_client.post.call_args_list[1].kwargs["data"]
    assert "twimlets.com/message" in second_call_data["Url"]

    # Verify audit attempts recorded
    att = client.get("/api/v1/sharing/test-tok-live/attempts")
    assert att.status_code == 200
    types = {a["attempt_type"] for a in att.json()["attempts"]}
    assert {"VOICE_CALL", "SMS", "WHATSAPP"} <= types


def test_analyze_frame_valid_and_invalid():
    bad = client.post("/api/v1/agent/analyze-frame", json={"image_base64": "not-valid-base64!!!"})
    assert bad.status_code == 400

    b64 = base64.b64encode(b"\xff\xd8\xff\xe0" + b"0" * 32).decode("ascii")
    with patch("app.routes.calling_agent.GeminiService.is_configured", False):
        ok = client.post("/api/v1/agent/analyze-frame", json={"image_base64": f"data:image/jpeg;base64,{b64}"})
    assert ok.status_code == 200
    assert "observation" in ok.json()
