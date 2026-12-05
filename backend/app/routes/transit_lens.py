from typing import Optional
from fastapi import APIRouter, File, Form, HTTPException, UploadFile

from app.config import get_settings
from app.schemas.journey import SupportedLanguage
from app.schemas.transit import TransitLensResponse
from app.services.gemini_service import GeminiUnavailableError
from app.services.transit_lens_service import analyze_transit_image
from app.utils.image_utils import ImageValidationError, validate_and_prepare_image

router = APIRouter(prefix="/transit-lens", tags=["Transit Lens"])


@router.post("/analyze", response_model=TransitLensResponse)
async def analyze_image(
    file: UploadFile = File(...),
    question: Optional[str] = Form(default=None),
    language: SupportedLanguage = Form(default="English"),
) -> TransitLensResponse:
    settings = get_settings()
    raw_bytes = await file.read()
    try:
        prepared_bytes, mime_type = validate_and_prepare_image(
            raw_bytes=raw_bytes,
            content_type=file.content_type,
            max_bytes=settings.max_upload_bytes,
        )
    except ImageValidationError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    try:
        return analyze_transit_image(
            image_bytes=prepared_bytes,
            image_mime=mime_type,
            question=question,
            language=language,
        )
    except GeminiUnavailableError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
