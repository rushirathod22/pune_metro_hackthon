import io
from typing import Tuple
from PIL import Image, UnidentifiedImageError

ALLOWED_MIME_TYPES = {
    "image/jpeg": "JPEG",
    "image/jpg": "JPEG",
    "image/png": "PNG",
    "image/webp": "WEBP",
}


class ImageValidationError(ValueError):
    """Raised when an uploaded image fails type, size, or integrity checks."""


def validate_and_prepare_image(
    raw_bytes: bytes,
    content_type: str | None,
    max_bytes: int,
) -> Tuple[bytes, str]:
    """Validate uploaded image bytes, format, and size; return normalized bytes and mime type."""
    if not raw_bytes:
        raise ImageValidationError("Uploaded image file is empty.")

    if len(raw_bytes) > max_bytes:
        max_mb = max_bytes // (1024 * 1024)
        raise ImageValidationError(
            f"Image exceeds the {max_mb} MB upload limit. Please upload a smaller image."
        )

    normalized_ct = (content_type or "").lower().split(";")[0].strip()
    if normalized_ct and normalized_ct not in ALLOWED_MIME_TYPES:
        raise ImageValidationError(
            "Unsupported file type. Please upload a JPEG, PNG, or WebP image."
        )

    try:
        with Image.open(io.BytesIO(raw_bytes)) as img:
            img.verify()
        with Image.open(io.BytesIO(raw_bytes)) as img:
            fmt = (img.format or "").upper()
            if fmt not in {"JPEG", "PNG", "WEBP"}:
                raise ImageValidationError(
                    "Unsupported image format. Please upload a JPEG, PNG, or WebP image."
                )
            # Resize overly large images while preserving readability for Gemini Vision
            max_dim = 1600
            if max(img.size) > max_dim:
                img.thumbnail((max_dim, max_dim))
            out = io.BytesIO()
            save_fmt = "JPEG" if fmt == "JPEG" else fmt
            if save_fmt == "JPEG" and img.mode in ("RGBA", "P"):
                img = img.convert("RGB")
            img.save(out, format=save_fmt)
            mime = f"image/{save_fmt.lower()}"
            return out.getvalue(), mime
    except ImageValidationError:
        raise
    except (UnidentifiedImageError, OSError, ValueError) as exc:
        raise ImageValidationError(
            "This image couldn't be analyzed. Please upload a valid, uncorrupted JPEG, PNG, or WebP image."
        ) from exc
