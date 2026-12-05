import io
from unittest.mock import patch

from fastapi.testclient import TestClient
from PIL import Image

from app.main import app
from app.schemas.journey import DisruptionResponse, JourneyPlanResponse, JourneyStep, RouteOption
from app.schemas.transit import TransitLensResponse

client = TestClient(app)


def _make_png_bytes() -> bytes:
    buf = io.BytesIO()
    img = Image.new("RGB", (120, 80), color=(20, 184, 166))
    img.save(buf, format="PNG")
    return buf.getvalue()


def test_health_check():
    resp = client.get("/api/v1/health")
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "healthy"
    assert data["service"] == "MetroMind"


def test_journey_plan_validation_empty_origin():
    resp = client.post(
        "/api/v1/journey/plan",
        json={"origin": "   ", "destination": "Hinjawadi Phase 1"},
    )
    assert resp.status_code == 422


def test_journey_plan_validation_empty_destination():
    resp = client.post(
        "/api/v1/journey/plan",
        json={"origin": "Katraj, Pune", "destination": ""},
    )
    assert resp.status_code == 422


def test_journey_plan_fallback_and_preferences():
    with patch("app.services.journey_service.GeminiService.is_configured", False):
        resp = client.post(
            "/api/v1/journey/plan",
            json={
                "origin": "Katraj, Pune",
                "destination": "Hinjawadi Phase 1",
                "budget": 100,
                "language": "Marathi",
                "preferences": {
                    "minimize_walking": True,
                    "prefer_fewer_transfers": True,
                    "accessibility": True,
                    "walking_preference": "low",
                    "preferred_mode": "metro",
                },
            },
        )
    assert resp.status_code == 200
    data = resp.json()
    assert data["language"] == "Marathi"
    assert len(data["routes"]) >= 1
    assert data["routes"][0]["steps"]


def test_journey_plan_with_mocked_gemini():
    mock_resp = JourneyPlanResponse(
        journey_summary="Katraj to Hinjawadi Phase 1 multimodal plan.",
        routes=[
            RouteOption(
                route_name="Balanced Metro + Bus",
                steps=[
                    JourneyStep(mode="bus", instruction="Board PMPML bus to Swargate", source_status="unverified"),
                    JourneyStep(mode="metro", instruction="Take Purple Line to Civil Court", source_status="unverified"),
                ],
                estimated_cost_inr=None,
                estimated_duration_minutes=None,
                tradeoffs=["One interchange"],
                reasoning_summary="Matches ₹100 budget preference.",
            )
        ],
        last_mile_recommendation="Shared auto from metro corridor.",
    )
    with patch("app.services.journey_service.GeminiService.is_configured", True), patch(
        "app.services.journey_service.GeminiService.generate_structured",
        return_value=mock_resp,
    ):
        resp = client.post(
            "/api/v1/journey/plan",
            json={
                "origin": "Katraj, Pune",
                "destination": "Hinjawadi Phase 1",
                "budget": 100,
                "language": "English",
            },
        )
    assert resp.status_code == 200
    data = resp.json()
    assert data["ai_powered"] is True
    assert data["routes"][0]["route_name"] == "Verified Metro: Swargate → Hinjawadi Phase-I"
    assert data["verification_status"] == "VERIFIED"
    assert data["data_status"] == "METRO_AND_COMMUNITY_GTFS_VERIFIED"


def test_disruption_scenarios_and_evaluation():
    scenarios_resp = client.get("/api/v1/journey/disruptions")
    assert scenarios_resp.status_code == 200
    assert scenarios_resp.json()["simulation"] is True
    assert len(scenarios_resp.json()["scenarios"]) >= 1

    mock_disrupt = DisruptionResponse(
        disruption_summary="Simulated interchange disruption at Civil Court.",
        impact_on_journey="Purple-Aqua interchange unavailable.",
        alternative_routes=[
            RouteOption(
                route_name="Direct PMPML Bypass",
                steps=[JourneyStep(mode="bus", instruction="Use direct bus corridor", source_status="simulated")],
                reasoning_summary="Avoids Civil Court.",
            )
        ],
        reasoning_summary="Bypassed disrupted interchange.",
        simulation=True,
    )
    with patch("app.services.disruption_service.GeminiService.is_configured", True), patch(
        "app.services.disruption_service.GeminiService.generate_structured",
        return_value=mock_disrupt,
    ):
        resp = client.post(
            "/api/v1/journey/disrupt",
            json={
                "journey_context": {
                    "origin": "Katraj",
                    "destination": "Hinjawadi Phase 1",
                    "steps": [],
                    "language": "English",
                },
                "disruption": {
                    "type": "interchange_unavailable",
                    "station": "Civil Court Interchange",
                    "status": "simulated",
                },
            },
        )
    assert resp.status_code == 200
    data = resp.json()
    assert data["simulation"] is True
    assert len(data["alternative_routes"]) == 1


def test_transit_lens_valid_and_invalid_uploads():
    # Invalid file type
    bad_resp = client.post(
        "/api/v1/transit-lens/analyze",
        files={"file": ("notes.txt", b"hello world", "text/plain")},
        data={"language": "English"},
    )
    assert bad_resp.status_code == 400

    # Valid PNG with mocked Gemini Vision
    mock_lens = TransitLensResponse(
        summary="Pune Metro Purple Line platform sign.",
        visible_information=["Platform 2: Swargate", "Civil Court Interchange"],
        translation="Platform 2 goes toward Swargate.",
        travel_guidance="Board from Platform 2 if heading south toward Swargate.",
        uncertainty="Exit gate numbers are partially cropped.",
        language="English",
    )
    with patch("app.services.transit_lens_service.GeminiService.is_configured", True), patch(
        "app.services.transit_lens_service.GeminiService.generate_structured",
        return_value=mock_lens,
    ):
        ok_resp = client.post(
            "/api/v1/transit-lens/analyze",
            files={"file": ("sign.png", _make_png_bytes(), "image/png")},
            data={"question": "Which platform goes to Swargate?", "language": "English"},
        )
    assert ok_resp.status_code == 200
    data = ok_resp.json()
    assert data["ai_powered"] is True
    assert "Platform 2: Swargate" in data["visible_information"]


def test_crowd_insights_filtering():
    resp = client.get("/api/v1/crowd?station=Civil%20Court&time=18:00")
    assert resp.status_code == 200
    data = resp.json()
    assert data["simulation"] is True
    assert len(data["insights"]) == 1
    assert data["insights"][0]["category"] == "High"
    assert data["insights"][0]["data_source"] == "Simulated"


def test_ride_pool_matching_and_empty_state():
    match_resp = client.post(
        "/api/v1/ride-pool/match",
        json={
            "destination": "Hinjawadi Phase 1",
            "departure_time": "18:00",
            "station": "Civil Court Interchange",
        },
    )
    assert match_resp.status_code == 200
    match_data = match_resp.json()
    assert match_data["simulation"] is True
    assert len(match_data["matches"]) >= 1

    empty_resp = client.post(
        "/api/v1/ride-pool/match",
        json={
            "destination": "Nonexistent Distant Town",
            "departure_time": "03:00",
            "station": "Unknown",
        },
    )
    assert empty_resp.status_code == 200
    assert empty_resp.json()["matches"] == []


def test_assistant_chat_fallback():
    with patch("app.routes.assistant.GeminiService.is_configured", False):
        resp = client.post(
            "/api/v1/assistant/chat",
            json={"message": "How do I reach Hinjawadi?", "language": "Hindi"},
        )
    assert resp.status_code == 200
    assert resp.json()["language"] == "Hindi"


def test_commuter_karma_and_ride_pool_safety_filters():
    karma = client.post(
        "/api/v1/crowd/report",
        json={"station": "Civil Court Interchange", "report_type": "platform_crowded"},
    )
    assert karma.status_code == 200
    assert karma.json()["points_earned"] == 15

    women_pool = client.post(
        "/api/v1/ride-pool/match",
        json={
            "destination": "Hinjawadi Phase 1",
            "departure_time": "18:00",
            "station": "Civil Court Interchange",
            "women_only": True,
            "verified_org_only": True,
        },
    )
    assert women_pool.status_code == 200
    matches = women_pool.json()["matches"]
    assert len(matches) >= 1
    assert all(m["women_only"] and m["verified_org"] for m in matches)


def test_prd_line3_vanaz_to_hinjawadi_phase1():
    """Test A: Vanaz -> District Court (Line 2) -> Interchange -> Hinjawadi Phase-I (Line 3), no PCMC, no bus."""
    with patch("app.services.journey_service.GeminiService.is_configured", False):
        resp = client.post(
            "/api/v1/journey/plan",
            json={"origin": "Vanaz, Pune", "destination": "Hinjawadi Phase 1, Pune", "language": "English"},
        )
    assert resp.status_code == 200
    data = resp.json()
    assert data["verification_status"] == "VERIFIED"
    steps = data["routes"][0]["steps"]
    assert len(steps) == 3
    assert "Line 2" in steps[0]["title"] and "District Court" in steps[0]["title"]
    assert steps[1]["mode"] == "walking" and "Interchange at District Court" in steps[1]["title"]
    assert "Line 3" in steps[2]["title"] and "Hinjawadi Phase-I" in steps[2]["title"]
    assert all(s["mode"] != "bus" for s in steps)
    assert all("PCMC" not in s["instruction"] for s in steps)


def test_prd_verified_metro_vanaz_to_ramwadi():
    """Test B: Vanaz -> Ramwadi uses Line 2 only."""
    with patch("app.services.journey_service.GeminiService.is_configured", False):
        resp = client.post(
            "/api/v1/journey/plan",
            json={"origin": "Vanaz", "destination": "Ramwadi", "language": "English"},
        )
    assert resp.status_code == 200
    data = resp.json()
    assert data["verification_status"] == "VERIFIED"
    steps = data["routes"][0]["steps"]
    assert len(steps) == 1
    assert "Line 2" in steps[0]["title"]


def test_prd_pcmc_to_hinjawadi_via_district_court():
    """Test C: PCMC -> Hinjawadi Phase 1 uses Line 1 + District Court interchange + Line 3."""
    with patch("app.services.journey_service.GeminiService.is_configured", False):
        resp = client.post(
            "/api/v1/journey/plan",
            json={"origin": "PCMC", "destination": "Hinjawadi Phase 1", "language": "English"},
        )
    assert resp.status_code == 200
    data = resp.json()
    assert data["verification_status"] == "VERIFIED"
    steps = data["routes"][0]["steps"]
    assert "Line 1" in steps[0]["title"]
    assert "Interchange at District Court" in steps[1]["title"]
    assert "Line 3" in steps[2]["title"]


def test_prd_vanaz_to_pcmc_via_district_court():
    """Test D: Vanaz -> PCMC uses Line 2 + District Court interchange + Line 1."""
    with patch("app.services.journey_service.GeminiService.is_configured", False):
        resp = client.post(
            "/api/v1/journey/plan",
            json={"origin": "Vanaz", "destination": "PCMC", "language": "English"},
        )
    assert resp.status_code == 200
    data = resp.json()
    assert data["verification_status"] == "VERIFIED"
    steps = data["routes"][0]["steps"]
    assert "Line 2" in steps[0]["title"]
    assert "Interchange at District Court" in steps[1]["title"]
    assert "Line 1" in steps[2]["title"]


def test_prd_viman_nagar_to_wagholi_uses_gtfs_without_invented_fares():
    with patch("app.services.journey_service.GeminiService.is_configured", False):
        resp = client.post(
            "/api/v1/journey/plan",
            json={"origin": "Viman Nagar", "destination": "Wagholi", "language": "English"},
        )
    assert resp.status_code == 200
    data = resp.json()
    assert data["verification_status"] == "VERIFIED"
    assert data["data_status"] == "METRO_AND_COMMUNITY_GTFS_VERIFIED"
    assert data["routes"][0]["estimated_cost_inr"] is None
    assert any("COMMUNITY_DATA" in s["instruction"] for s in data["routes"][0]["steps"] if s["mode"] == "bus")


def test_prd_under_construction_station_not_used_as_operational():
    """Test E: Non-operational / proposed station is rejected."""
    with patch("app.services.journey_service.GeminiService.is_configured", False):
        resp = client.post(
            "/api/v1/journey/plan",
            json={
                "origin": "Vanaz",
                "destination": "Balewadi Phata (Proposed)",
                "language": "English",
            },
        )
    assert resp.status_code == 200
    data = resp.json()
    assert data["verification_status"] == "UNVERIFIED"
    assert any("UNDER_CONSTRUCTION" in w for w in data["warnings"])


def test_prd_stations_sources_and_coverage_endpoints():
    st = client.get("/api/v1/stations")
    assert st.status_code == 200
    assert st.json()["operational_count"] == 47

    src = client.get("/api/v1/data/sources")
    assert src.status_code == 200
    assert len(src.json()["sources"]) >= 4

    cov = client.get("/api/v1/data/coverage")
    assert cov.status_code == 200
    assert cov.json()["modes"]["pmpml_bus"]["status"] == "COMMUNITY_DATA"


def test_gtfs_vanaz_to_wagholi_multimodal():
    """Required test: Vanaz -> Ramwadi (Line 2 Aqua) + real GTFS PMPML bus to Wagholi."""
    with patch("app.services.journey_service.GeminiService.is_configured", False):
        resp = client.post(
            "/api/v1/journey/plan",
            json={"origin": "Vanaz", "destination": "Wagholi", "language": "English"},
        )
    assert resp.status_code == 200
    data = resp.json()
    assert data["verification_status"] == "VERIFIED"
    assert data["data_status"] == "METRO_AND_COMMUNITY_GTFS_VERIFIED"
    steps = data["routes"][0]["steps"]
    assert any(s["mode"] == "metro" and "Line 2" in s["title"] and "Ramwadi" in s["title"] for s in steps)
    bus_steps = [s for s in steps if s["mode"] == "bus"]
    assert len(bus_steps) == 1
    assert bus_steps[0]["source_status"] == "verified"
    assert "COMMUNITY_DATA / BLRTransit GTFS" in bus_steps[0]["instruction"]
    assert data["routes"][0]["estimated_cost_inr"] is None


def test_gtfs_stops_routes_and_quality_endpoints():
    stops = client.get("/api/v1/stops?lat=18.5808&lng=73.9787&radius_km=1.2")
    assert stops.status_code == 200
    assert stops.json()["count"] >= 1
    assert stops.json()["source_type"] == "COMMUNITY_DATA"

    routes = client.get("/api/v1/routes/bus?q=163")
    assert routes.status_code == 200
    assert routes.json()["source_type"] == "COMMUNITY_DATA"

    quality = client.get("/api/v1/data/quality")
    assert quality.status_code == 200
    q_data = quality.json()
    assert q_data["gtfs_db_available"] is True
    assert q_data["quality_report"]["validation"]["status"] == "VALIDATED"
    assert q_data["quality_report"]["counts"]["routes"] == 346
    assert q_data["quality_report"]["counts"]["stops"] == 7011
    assert q_data["quality_report"]["counts"]["trips"] == 9738


def test_gtfs_calendar_out_of_range_returns_none():
    from datetime import datetime
    from app.services.pmpml_data_service import pmpml_data_service

    res = pmpml_data_service.find_direct_bus_connection(
        (18.5571, 73.9128),
        (18.5808, 73.9787),
        target_date=datetime(2028, 1, 1),
    )
    assert res is None
