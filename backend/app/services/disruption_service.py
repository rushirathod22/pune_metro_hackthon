from typing import Any, List

from app.schemas.journey import (
    DisruptionRequest,
    DisruptionResponse,
    JourneyStep,
    RouteOption,
)
from app.services.gemini_service import GeminiService, GeminiUnavailableError
from app.utils.data_loader import load_json_dataset


def list_disruption_scenarios() -> List[dict[str, Any]]:
    return load_json_dataset("disruptions.json")


def _build_disruption_prompt(req: DisruptionRequest, scenarios: List[dict[str, Any]]) -> str:
    ctx = req.journey_context
    dis = req.disruption
    steps_desc = "\n".join(f"- [{s.mode}] {s.instruction}" for s in ctx.steps) or "No prior steps provided."
    budget_text = f"₹{ctx.budget}" if ctx.budget is not None else "Not specified"

    return f"""
Evaluate a SIMULATED transit disruption and recommend an adaptive alternative journey in {ctx.language}.

Original Journey:
- Origin: {ctx.origin}
- Destination: {ctx.destination}
- Budget: {budget_text}
- Accessibility priority: {ctx.preferences.accessibility}
- Minimize walking: {ctx.preferences.minimize_walking}
- Steps:
{steps_desc}

Simulated Disruption:
- Type: {dis.type}
- Station: {dis.station}
- Description: {dis.description or 'Simulated disruption at ' + dis.station}
- Status: {dis.status} (SIMULATED)

Available Demo Scenarios Context:
{scenarios}

RULES:
- Explicitly state that the disruption is simulated.
- Explain how the disruption impacts the original journey.
- Provide 1-2 practical alternative routes that avoid the disrupted station/connection.
- Mark every step's "source_status" as "simulated" or "unverified".
- Respond in {ctx.language}.

Return JSON matching this exact schema:
{{
  "disruption_summary": "string",
  "impact_on_journey": "string",
  "alternative_routes": [
    {{
      "route_name": "string",
      "steps": [
        {{
          "mode": "bus|metro|auto|walking",
          "instruction": "string",
          "source_status": "simulated"
        }}
      ],
      "estimated_cost_inr": null,
      "estimated_duration_minutes": null,
      "tradeoffs": ["string"],
      "reasoning_summary": "string",
      "confidence_note": "Simulated disruption alternative; verify live operations."
    }}
  ],
  "reasoning_summary": "string",
  "simulation": true,
  "disclaimer": "Simulated disruption scenario for demonstration purposes only."
}}
""".strip()


def _fallback_disruption(req: DisruptionRequest) -> DisruptionResponse:
    ctx = req.journey_context
    dis = req.disruption
    lang = ctx.language

    if lang == "Hindi":
        summary = f"{dis.station} पर सिम्युलेटेड व्यवधान ({dis.type}) का मूल्यांकन किया गया।"
        impact = "मूल मार्ग का इंटरचेंज प्रभावित हुआ है; वैकल्पिक बस/ऑटो कनेक्शन की सलाह दी जाती है।"
        reasoning = "बाधित स्टेशन से बचते हुए बजट और कम पैदल दूरी के अनुसार वैकल्पिक मार्ग चुना गया।"
    elif lang == "Marathi":
        summary = f"{dis.station} येथे सिम्युलेटेड व्यत्यय ({dis.type}) तपासला आहे."
        impact = "मूळ मार्गातील इंटरचेंज प्रभावित झाले आहे; पर्यायी बस/ऑटो मार्ग सुचवला आहे."
        reasoning = "अडथळा आलेले स्टेशन टाळून बजेट आणि कमी चालण्याच्या पसंतीनुसार पर्यायी मार्ग निवडला."
    else:
        readable_type = {
            "interchange_unavailable": "Interchange Unavailable",
            "feeder_bus_delay": "Feeder Bus Delay",
            "station_crowding_alert": "Heavy Crowd Surge",
            "lift_outage": "Lift Outage",
            "gate_closed": "Gate Closure",
        }.get(dis.type, dis.type.replace("_", " ").title())
        summary = f"{dis.station} — {readable_type}"
        impact = f"Your planned connection via {dis.station} is impacted by a {readable_type.lower()}."
        reasoning = (
            f"Rerouted from {ctx.origin} to {ctx.destination} bypassing {dis.station} using "
            "direct feeder bus and verified shared cab from Gate 2."
        )

    alt_route = RouteOption(
        route_name=f"Bypass {dis.station} (Simulated Alternative)",
        steps=[
            JourneyStep(
                mode="bus",
                instruction=f"Take a direct PMPML bus corridor from {ctx.origin} bypassing {dis.station}.",
                source_status="simulated",
            ),
            JourneyStep(
                mode="auto" if ctx.preferences.minimize_walking or ctx.preferences.accessibility else "walking",
                instruction=f"Use a shared auto or short walk for the final leg to {ctx.destination}.",
                source_status="simulated",
            ),
        ],
        estimated_cost_inr=None,
        estimated_duration_minutes=None,
        tradeoffs=[
            "Avoids disrupted interchange",
            "Road traffic may vary compared to metro corridor",
        ],
        reasoning_summary=reasoning,
        confidence_note="Simulated disruption alternative; verify live operations.",
    )

    return DisruptionResponse(
        disruption_summary=summary,
        impact_on_journey=impact,
        alternative_routes=[alt_route],
        reasoning_summary=reasoning,
        simulation=True,
        disclaimer="Simulated disruption scenario for demonstration purposes only.",
        language=lang,
        ai_powered=False,
    )


def evaluate_disruption(req: DisruptionRequest) -> DisruptionResponse:
    gemini = GeminiService()
    if not gemini.is_configured:
        return _fallback_disruption(req)

    scenarios = list_disruption_scenarios()
    try:
        prompt = _build_disruption_prompt(req, scenarios)
        result = gemini.generate_structured(prompt, DisruptionResponse)
        result.simulation = True
        result.language = req.journey_context.language
        result.ai_powered = True
        return result
    except GeminiUnavailableError:
        return _fallback_disruption(req)
