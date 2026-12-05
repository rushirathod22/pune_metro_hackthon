"""Hybrid AI + rule-based matching engine for MetroMind Recover.

Combines deterministic database filtering, attribute scoring, and optional
Gemini semantic description comparison. Never asserts ownership, reveals
private evidence, or mutates item/claim statuses directly from LLM output.
"""
from __future__ import annotations

import json
import re
from datetime import datetime
from typing import Any, Dict, List, Optional, Tuple

from pydantic import BaseModel

from app.services.gemini_service import GeminiService, GeminiUnavailableError

RECOVER_GEMINI_SYSTEM_INSTRUCTION = (
    "You are MetroMind Recover's item-description matching assistant. "
    "Compare the supplied lost-item and found-item descriptions. "
    "Return whether the descriptions are semantically compatible, list matching and conflicting attributes, "
    "and identify missing information. Never assert ownership, identify a person, reveal private evidence, "
    "approve a claim or make a collection decision. Return structured JSON only."
)

COMPATIBLE_CATEGORY_GROUPS = {
    "phone": {"phone", "electronics", "other"},
    "electronics": {"phone", "electronics", "other"},
    "wallet": {"wallet", "other"},
    "bag": {"bag", "other"},
    "keys": {"keys", "other"},
    "documents": {"documents", "wallet", "other"},
    "other": {"phone", "electronics", "wallet", "bag", "keys", "documents", "other"},
}


class GeminiMatchAssessment(BaseModel):
    semantically_compatible: bool
    matching_attributes: List[str]
    conflicting_attributes: List[str]
    missing_information: List[str]
    summary: str


def _tokenize(text: str) -> set[str]:
    return {
        w
        for w in re.findall(r"[a-z0-9]+", (text or "").lower())
        if len(w) >= 2 and w not in {"the", "and", "with", "near", "item", "found", "lost"}
    }


def _parse_iso_dt(dt_str: str) -> Optional[datetime]:
    if not dt_str:
        return None
    try:
        cleaned = dt_str.strip().replace("Z", "+00:00")
        return datetime.fromisoformat(cleaned)
    except ValueError:
        return None


def evaluate_candidate_pair(
    lost_row: Dict[str, Any],
    found_row: Dict[str, Any],
    use_gemini: bool = True,
) -> Optional[Tuple[float, List[str], Optional[Dict[str, Any]]]]:
    """Evaluate a (lost_report, found_report) pair.

    Returns (score, match_reasons, gemini_analysis_dict) or None if rejected by rules.
    """
    lost_cat = (lost_row.get("item_category") or "").strip().lower()
    found_cat = (found_row.get("item_category") or "").strip().lower()

    allowed = COMPATIBLE_CATEGORY_GROUPS.get(lost_cat, {lost_cat})
    if found_cat not in allowed:
        return None

    reasons: List[str] = []
    score = 0.0

    # 1. Station filter/score
    if lost_row.get("station_id") == found_row.get("station_id"):
        score += 0.35
        reasons.append("Same metro station")
    else:
        # Different stations are only weakly compatible if descriptions strongly match
        score += 0.05

    # 2. Station area
    lost_area = (lost_row.get("station_area") or "").strip().lower()
    found_area = (found_row.get("station_area") or "").strip().lower()
    if lost_area and found_area and lost_area == found_area:
        score += 0.15
        reasons.append(f"Same station area ({found_row.get('station_area')})")

    # 3. Category
    if lost_cat == found_cat:
        score += 0.20
        reasons.append(f"Same item category ({lost_cat})")
    else:
        score += 0.12
        reasons.append(f"Compatible category ({lost_cat} ↔ {found_cat})")

    # 4. Time proximity (if found significantly BEFORE lost, reject)
    lost_dt = _parse_iso_dt(lost_row.get("last_seen_at", ""))
    found_dt = _parse_iso_dt(found_row.get("found_at", ""))
    if lost_dt and found_dt:
        # Normalize naive/aware comparison
        if lost_dt.tzinfo is not None and found_dt.tzinfo is None:
            lost_dt = lost_dt.replace(tzinfo=None)
        elif found_dt.tzinfo is not None and lost_dt.tzinfo is None:
            found_dt = found_dt.replace(tzinfo=None)

        diff_hours = (found_dt - lost_dt).total_seconds() / 3600.0
        if diff_hours < -2.0:
            # Found more than 2 hours before the passenger says they last saw it -> reject
            return None
        abs_hours = abs(diff_hours)
        if abs_hours <= 4.0:
            score += 0.20
            reasons.append("Time window within 4 hours")
        elif abs_hours <= 24.0:
            score += 0.10
            reasons.append("Same 24-hour window")
        elif abs_hours > 168.0 and lost_row.get("station_id") != found_row.get("station_id"):
            return None

    # 5. Description token similarity
    lost_tokens = _tokenize(lost_row.get("description", ""))
    found_tokens = _tokenize(found_row.get("description", ""))
    overlap = lost_tokens & found_tokens
    if lost_tokens and found_tokens:
        jaccard = len(overlap) / max(1, len(lost_tokens | found_tokens))
        if overlap:
            score += min(0.15, 0.05 + jaccard * 0.20)
            reasons.append("Matching description attributes")

    # Minimum threshold to become a candidate match
    if score < 0.55:
        return None

    gemini_analysis: Optional[Dict[str, Any]] = None
    if use_gemini:
        gemini = GeminiService()
        if gemini.is_configured:
            prompt = (
                f"{RECOVER_GEMINI_SYSTEM_INSTRUCTION}\n\n"
                f"Lost Item:\n"
                f"- Category: {lost_cat}\n"
                f"- Station Area: {lost_row.get('station_area')}\n"
                f"- Description: {lost_row.get('description')}\n\n"
                f"Found Item:\n"
                f"- Category: {found_cat}\n"
                f"- Station Area: {found_row.get('station_area')}\n"
                f"- Description: {found_row.get('description')}\n\n"
                "Return JSON with keys: semantically_compatible (bool), matching_attributes (list[str]), "
                "conflicting_attributes (list[str]), missing_information (list[str]), summary (str)."
            )
            try:
                parsed = gemini.generate_structured(prompt, GeminiMatchAssessment)
                gemini_analysis = parsed.model_dump()
                if not parsed.semantically_compatible:
                    # Backend rule: downgrade if Gemini detects direct contradiction
                    score = max(0.0, score - 0.25)
                    if score < 0.50:
                        return None
                else:
                    reasons.append("AI semantic description compatibility confirmed")
            except (GeminiUnavailableError, Exception):
                # Graceful fallback to deterministic match
                gemini_analysis = None

    return round(min(0.99, score), 2), reasons, gemini_analysis
