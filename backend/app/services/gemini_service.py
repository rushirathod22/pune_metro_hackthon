import json
import logging
import re
from typing import Optional, Type, TypeVar

from google import genai
from google.genai import types
from pydantic import BaseModel, ValidationError

from app.config import get_settings

logger = logging.getLogger(__name__)

T = TypeVar("T", bound=BaseModel)

METROMIND_SYSTEM_PROMPT = """You are MetroMind, an intelligent urban mobility
assistant for commuters in Indian cities (starting with Pune, India).

Your role is to help users understand journeys,
travel options, transit information and mobility
constraints.

RULES:

1. Use only the transport information supplied
   by the backend as verified information.

2. Do not invent live metro status, crowd data,
   fares, departure times, routes or travel times
   and present them as verified live facts.

3. If information is simulated or illustrative,
   explicitly identify it as simulated or unverified.

4. Provide clear, structured and concise
   explanations.

5. Consider budget, walking, transfers,
   accessibility and language preferences.

6. If a route cannot be verified, clearly
   disclose the uncertainty.

7. Do not claim to book transportation or
   connect users with real passengers.

8. Respond in the requested language:
   English, Hindi or Marathi.

9. Treat uploaded transit images as potentially
   incomplete or ambiguous. Explain uncertainty.

10. Return responses in the requested JSON
    structure when instructed.

Your goal is to make urban travel information
easier to understand and help commuters
make informed decisions."""


class GeminiUnavailableError(RuntimeError):
    """Raised when Gemini API is unconfigured or fails."""


def _strip_markdown_fences(text: str) -> str:
    cleaned = text.strip()
    match = re.match(r"^```(?:json)?\s*(.*?)\s*```$", cleaned, re.DOTALL | re.IGNORECASE)
    if match:
        return match.group(1).strip()
    return cleaned


class GeminiService:
    def __init__(self) -> None:
        settings = get_settings()
        self._api_key = settings.gemini_api_key.strip()
        self._model = settings.gemini_model.strip() or "gemini-3.5-flash-lite"
        self._client: Optional[genai.Client] = None
        if self._api_key and self._api_key != "your_gemini_api_key_here":
            self._client = genai.Client(api_key=self._api_key)

    @property
    def is_configured(self) -> bool:
        return self._client is not None

    def generate_structured(
        self,
        prompt: str,
        response_model: Type[T],
        image_bytes: Optional[bytes] = None,
        image_mime: Optional[str] = None,
    ) -> T:
        """Call Gemini and validate structured JSON output with Pydantic, retrying once on invalid output."""
        if not self._client:
            raise GeminiUnavailableError("Gemini API key is not configured.")

        contents: list = []
        if image_bytes and image_mime:
            contents.append(
                types.Part.from_bytes(data=image_bytes, mime_type=image_mime)
            )
        contents.append(prompt)

        last_error: Optional[Exception] = None
        for attempt in range(2):
            try:
                attempt_contents = list(contents)
                if attempt == 1:
                    attempt_contents.append(
                        "IMPORTANT: Your previous response was not valid JSON matching the required schema. "
                        "Return ONLY valid JSON matching the schema with no extra text."
                    )

                response = self._client.models.generate_content(
                    model=self._model,
                    contents=attempt_contents,
                    config=types.GenerateContentConfig(
                        system_instruction=METROMIND_SYSTEM_PROMPT,
                        response_mime_type="application/json",
                        temperature=0.3,
                    ),
                )
                raw_text = _strip_markdown_fences(response.text or "")
                parsed = json.loads(raw_text)
                return response_model.model_validate(parsed)
            except (json.JSONDecodeError, ValidationError) as exc:
                last_error = exc
                logger.warning("Gemini structured output validation failed (attempt %d)", attempt + 1)
            except Exception as exc:
                logger.warning("Gemini API call failed (%s), trying fast fallback...", type(exc).__name__)
                fb_model = "gemini-3.1-flash-lite" if self._model != "gemini-3.1-flash-lite" else "gemini-flash-latest"
                try:
                    fallback_resp = self._client.models.generate_content(
                        model=fb_model,
                        contents=contents,
                        config=types.GenerateContentConfig(
                            system_instruction=METROMIND_SYSTEM_PROMPT,
                            response_mime_type="application/json",
                            temperature=0.3,
                        ),
                    )
                    parsed = json.loads(_strip_markdown_fences(fallback_resp.text or ""))
                    return response_model.model_validate(parsed)
                except Exception as exc2:
                    logger.warning("Gemini fallback %s failed: %s", fb_model, type(exc2).__name__)
                    raise GeminiUnavailableError("AI service is temporarily unavailable.") from exc2

        raise GeminiUnavailableError(
            "AI response could not be structured properly."
        ) from last_error

    def generate_text(self, prompt: str) -> str:
        """Call Gemini for plain-text multilingual assistance."""
        if not self._client:
            raise GeminiUnavailableError("Gemini API key is not configured.")
        try:
            response = self._client.models.generate_content(
                model=self._model,
                contents=prompt,
                config=types.GenerateContentConfig(
                    system_instruction=METROMIND_SYSTEM_PROMPT,
                    temperature=0.4,
                ),
            )
            text = (response.text or "").strip()
            if not text:
                raise GeminiUnavailableError("Empty response from AI service.")
            return text
        except GeminiUnavailableError:
            raise
        except Exception as exc:
            logger.error("Gemini text generation failed: %s", type(exc).__name__)
            raise GeminiUnavailableError("AI service is temporarily unavailable.") from exc
