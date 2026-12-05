import json
from pathlib import Path
from typing import Any, List

from app.config import get_settings


def load_json_dataset(filename: str) -> List[dict[str, Any]]:
    """Load a local simulated JSON dataset safely."""
    path: Path = get_settings().data_dir / filename
    if not path.exists():
        return []
    with path.open("r", encoding="utf-8") as f:
        data = json.load(f)
    return data if isinstance(data, list) else []
