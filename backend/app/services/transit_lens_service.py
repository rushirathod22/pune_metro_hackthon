from typing import Optional

from app.schemas.journey import SupportedLanguage
from app.schemas.transit import TransitDisruptionSignal, TransitLensResponse
from app.services.gemini_service import GeminiService, GeminiUnavailableError


def _build_transit_lens_prompt(question: Optional[str], language: SupportedLanguage) -> str:
    q_text = question.strip() if question and question.strip() else "Explain what this transit image shows and how a commuter should use it."
    return f"""
Analyze this uploaded transit image (station signage, route map, bus board, transit notice, or ticket/platform info).

User Question: {q_text}
Target Output Language: {language}

RULES:
- Summarize what is visible in the image.
- List key visible text, route numbers, station names, or symbols in "visible_information".
- If text is in another language (e.g., Marathi/Hindi/English) or translation is helpful, provide a clear translation in "translation" into {language}.
- Provide practical, easy-to-understand "travel_guidance" in {language}.
- If any part of the image is blurry, cropped, or ambiguous, clearly state that in "uncertainty".
- MULTIMODAL REROUTING CHECK: If the image shows or mentions an elevator/lift outage, escalator out of order, closed gate, or interchange/service disruption, set "detected_disruption.has_disruption" to true, provide a concise "disruption_type" (e.g. "lift_outage" or "gate_closed" or "interchange_unavailable"), the station name if visible (default "Civil Court Interchange"), and a short description. Otherwise set "has_disruption": false.

Return JSON matching this exact schema:
{{
  "summary": "string",
  "visible_information": ["string"],
  "translation": "string or null",
  "travel_guidance": "string",
  "uncertainty": "string",
  "detected_disruption": {{
    "has_disruption": false,
    "disruption_type": "none",
    "station": "Civil Court Interchange",
    "description": ""
  }}
}}
""".strip()


def analyze_transit_image(
    image_bytes: bytes,
    image_mime: str,
    question: Optional[str] = None,
    language: SupportedLanguage = "English",
) -> TransitLensResponse:
    gemini = GeminiService()
    if not gemini.is_configured:
        q_lower = (question or "").lower()
        mentions_lift = any(k in q_lower for k in ("lift", "elevator", "outage", "broken", "closed", "लिफ्ट", "बंद"))
        signal = (
            TransitDisruptionSignal(
                has_disruption=True,
                disruption_type="lift_outage",
                station="Civil Court Interchange",
                description="Simulated lift outage detected from uploaded notice context.",
            )
            if mentions_lift
            else TransitDisruptionSignal(has_disruption=False)
        )
        return TransitLensResponse(
            summary="Image received and validated, but Gemini AI vision is not configured in this environment.",
            visible_information=["Image uploaded successfully (Gemini API key required for live vision analysis)."],
            translation=None,
            travel_guidance="Add a valid GEMINI_API_KEY in the backend environment to enable live multimodal signage interpretation.",
            uncertainty="Live visual interpretation could not run without a configured Gemini API key.",
            language=language,
            ai_powered=False,
            detected_disruption=signal,
        )

    try:
        prompt = _build_transit_lens_prompt(question, language)
        result = gemini.generate_structured(
            prompt=prompt,
            response_model=TransitLensResponse,
            image_bytes=image_bytes,
            image_mime=image_mime,
        )
        result.language = language
        result.ai_powered = True
        return result
    except GeminiUnavailableError as exc:
        raise GeminiUnavailableError(
            "This image couldn't be analyzed right now. Please try again."
        ) from exc
