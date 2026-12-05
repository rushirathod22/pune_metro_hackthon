"""Security helpers for MetroMind Recover.

Provides:
  - Password hashing (PBKDF2-HMAC-SHA256)
  - Signed bearer token generation & verification (HMAC-SHA256)
  - Authenticated encryption at rest for private ownership evidence
  - Safe private file upload validation & storage (outside public static dirs)
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import secrets
import time
from pathlib import Path
from typing import Any, Dict, Optional

from fastapi import HTTPException, UploadFile

from app.config import get_settings

PRIVATE_UPLOAD_DIR = Path(__file__).resolve().parent.parent / "data" / "recover_private_uploads"
ALLOWED_IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp"}
MAX_UPLOAD_BYTES = 5 * 1024 * 1024  # 5 MB


def _get_secret_bytes() -> bytes:
    settings = get_settings()
    # Derive deterministic local key from configured secret/gemini key or fallback dev key
    seed = os.environ.get("RECOVER_SECRET_KEY") or settings.gemini_api_key or "metromind-recover-dev-secret-2026"
    return hashlib.sha256(seed.encode("utf-8")).digest()


def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 120_000)
    return f"pbkdf2_sha256${salt}${dk.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    try:
        scheme, salt, hex_dk = stored_hash.split("$", 2)
        if scheme != "pbkdf2_sha256":
            return False
        dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 120_000)
        return hmac.compare_digest(dk.hex(), hex_dk)
    except Exception:
        return False


def create_access_token(payload: Dict[str, Any], ttl_seconds: int = 86_400) -> str:
    data = {**payload, "exp": int(time.time()) + ttl_seconds}
    body = base64.urlsafe_b64encode(json.dumps(data, separators=(",", ":")).encode("utf-8")).decode("ascii")
    sig = hmac.new(_get_secret_bytes(), body.encode("ascii"), hashlib.sha256).hexdigest()
    return f"{body}.{sig}"


def decode_access_token(token: str) -> Optional[Dict[str, Any]]:
    try:
        body, sig = token.split(".", 1)
        expected_sig = hmac.new(_get_secret_bytes(), body.encode("ascii"), hashlib.sha256).hexdigest()
        if not hmac.compare_digest(sig, expected_sig):
            return None
        padded = body + "=" * (-len(body) % 4)
        data = json.loads(base64.urlsafe_b64decode(padded.encode("ascii")).decode("utf-8"))
        if int(data.get("exp", 0)) < int(time.time()):
            return None
        return data
    except Exception:
        return None


def _keystream(key: bytes, nonce: bytes, length: int) -> bytes:
    blocks = []
    counter = 0
    while sum(len(b) for b in blocks) < length:
        blocks.append(hashlib.sha256(key + nonce + counter.to_bytes(4, "big")).digest())
        counter += 1
    return b"".join(blocks)[:length]


def encrypt_evidence(plaintext: str) -> str:
    """Encrypt sensitive private evidence at rest with SHA-256 CTR + HMAC-SHA256."""
    if not plaintext:
        return ""
    key = _get_secret_bytes()
    nonce = secrets.token_bytes(16)
    pt_bytes = plaintext.encode("utf-8")
    ks = _keystream(key, nonce, len(pt_bytes))
    ct = bytes(a ^ b for a, b in zip(pt_bytes, ks))
    mac = hmac.new(key, nonce + ct, hashlib.sha256).digest()
    blob = base64.urlsafe_b64encode(nonce + mac + ct).decode("ascii")
    return f"enc_v1:{blob}"


def decrypt_evidence(ciphertext: str) -> str:
    if not ciphertext:
        return ""
    if not ciphertext.startswith("enc_v1:"):
        return ciphertext
    key = _get_secret_bytes()
    raw = base64.urlsafe_b64decode(ciphertext[len("enc_v1:") :].encode("ascii"))
    nonce, mac, ct = raw[:16], raw[16:48], raw[48:]
    expected_mac = hmac.new(key, nonce + ct, hashlib.sha256).digest()
    if not hmac.compare_digest(mac, expected_mac):
        raise ValueError("Evidence integrity verification failed.")
    ks = _keystream(key, nonce, len(ct))
    pt_bytes = bytes(a ^ b for a, b in zip(ct, ks))
    return pt_bytes.decode("utf-8")


async def save_private_upload(file: UploadFile, prefix: str = "item") -> str:
    """Validate and save an uploaded item/evidence photo into private storage."""
    if file.content_type not in ALLOWED_IMAGE_TYPES:
        raise HTTPException(
            status_code=400,
            detail="Unsupported image format. Only JPEG, PNG, and WEBP files are accepted.",
        )
    content = await file.read()
    if not content:
        raise HTTPException(status_code=400, detail="Uploaded image file is empty.")
    if len(content) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=400, detail="Image exceeds the 5 MB size limit.")

    PRIVATE_UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    ext = {"image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp"}[file.content_type]
    file_id = f"{prefix}_{secrets.token_hex(12)}{ext}"
    target_path = PRIVATE_UPLOAD_DIR / file_id
    target_path.write_bytes(content)
    return file_id
