from __future__ import annotations

import re
from typing import Any, Union

import numpy as np
from PIL import Image

_engine = None


def get_engine():
    """Lazily initialize RapidOCR engine (onnxruntime, CPU)."""
    global _engine
    if _engine is None:
        from rapidocr_onnxruntime import RapidOCR

        _engine = RapidOCR()
    return _engine


def _to_bgr_array(image: Union[Image.Image, np.ndarray]) -> np.ndarray:
    if isinstance(image, Image.Image):
        arr = np.array(image.convert("RGB"))
    else:
        arr = image
        if arr.ndim == 2:
            arr = np.stack([arr, arr, arr], axis=-1)
        elif arr.shape[2] == 4:
            arr = arr[:, :, :3]
    # RapidOCR accepts RGB/BGR ndarray; keep RGB values as-is
    return arr


def extract_text(region: Union[Image.Image, np.ndarray]) -> list[dict[str, Any]]:
    """extract_text(region) -> [{text, confidence, bbox}]."""
    engine = get_engine()
    arr = _to_bgr_array(region)
    result, _elapsed = engine(arr)
    if not result:
        return []
    out: list[dict[str, Any]] = []
    for item in result:
        # RapidOCR returns: [bbox, text, score] or (bbox, text, score)
        if not item or len(item) < 3:
            continue
        bbox, text, score = item[0], item[1], item[2]
        out.append(
            {
                "text": str(text),
                "confidence": float(score),
                "bbox": bbox,
            }
        )
    return out


_SCORE_RE = re.compile(r"(?<![-\d])(\d{1,2})(?!\d)")


def parse_team_score(texts: list[str]) -> int | None:
    """Parse team score from OCR texts. Valid Valorant round score: 0-13."""
    for raw in texts:
        for m in _SCORE_RE.finditer(str(raw)):
            val = int(m.group(1))
            if 0 <= val <= 13:
                return val
    return None


def _bbox_left(item: dict[str, Any]) -> float:
    bbox = item.get("bbox")
    if not bbox:
        return 0.0
    # bbox is [[x1,y1],[x2,y2],[x3,y3],[x4,y4]]
    try:
        xs = [float(p[0]) for p in bbox]
        return min(xs)
    except Exception:
        return 0.0


def split_by_columns(
    items: list[dict[str, Any]],
    columns: dict[str, tuple[int, int]],
) -> dict[str, list[dict[str, Any]]]:
    """
    Split OCR items into named columns by x position.
    columns: {name: (x_min, x_max)} in region-local pixels.
    """
    grouped: dict[str, list[dict[str, Any]]] = {name: [] for name in columns}
    for item in items:
        x = _bbox_left(item)
        for name, (x_min, x_max) in columns.items():
            if x_min <= x < x_max:
                grouped[name].append(item)
                break
    # preserve reading order within column
    for name in grouped:
        grouped[name].sort(key=_bbox_left)
    return grouped


def _join_text(items: list[dict[str, Any]]) -> str | None:
    if not items:
        return None
    text = " ".join(str(i.get("text", "")).strip() for i in items).strip()
    return text or None


def _parse_int(items: list[dict[str, Any]]) -> int | None:
    text = _join_text(items)
    if text is None:
        return None
    m = re.search(r"\d+", text)
    if not m:
        return None
    return int(m.group(0))


def parse_player_row(cells: dict[str, list[dict[str, Any]]]) -> dict[str, Any]:
    """Parse a single player row from column-grouped OCR items."""
    return {
        "ign": _join_text(cells.get("ign", [])),
        "acs": _parse_int(cells.get("acs", [])),
        "kills": _parse_int(cells.get("k", [])),
        "deaths": _parse_int(cells.get("d", [])),
        "assists": _parse_int(cells.get("a", [])),
        "first_bloods": _parse_int(cells.get("fb", [])),
    }
