from __future__ import annotations

from typing import Union

import cv2
import numpy as np
from PIL import Image

CANONICAL_SIZE = (1920, 1080)

# Fixed bounding boxes for 1920x1080 Valorant end-of-match scoreboard.
# Format: (x1, y1, x2, y2) in pixels, canonical coordinates.
# Layout assumption (standard Valorant scoreboard):
# - Team A (top block): 5 player rows
# - Team B (bottom block): 5 player rows
# Columns: IGN, ACS, K, D, A, FB (first bloods)
# These are fixed reference crops; tuned for 1920x1080 capture.

_ROW_H = 56
_TEAM_A_Y0 = 300
_TEAM_B_Y0 = 620
_COLS = {
    "ign": (260, 400),
    "acs": (720, 90),
    "k": (860, 70),
    "d": (950, 70),
    "a": (1040, 70),
    "fb": (1130, 70),
}


def _row_boxes(y0: int, count: int, prefix: str) -> dict:
    out = {}
    for i in range(count):
        y1 = y0 + i * _ROW_H
        y2 = y1 + _ROW_H - 4
        row = {}
        for name, (x1, w) in _COLS.items():
            row[name] = (x1, y1, x1 + w, y2)
        out[f"{prefix}_{i+1}"] = row
    return out


PLAYER_ROW_BOXES: dict[str, dict[str, tuple[int, int, int, int]]] = {
    **_row_boxes(_TEAM_A_Y0, 5, "TEAM_A"),
    **_row_boxes(_TEAM_B_Y0, 5, "TEAM_B"),
}

TEAM_SCORE_BOXES: dict[str, dict[str, tuple[int, int, int, int]]] = {
    "TEAM_A": {"score_box": (860, 200, 940, 280)},
    "TEAM_B": {"score_box": (980, 200, 1060, 280)},
}


def _to_pil(image: Union[Image.Image, np.ndarray]) -> Image.Image:
    if isinstance(image, Image.Image):
        return image.convert("RGB")
    arr = image
    if arr.ndim == 2:
        return Image.fromarray(arr, mode="L").convert("RGB")
    if arr.shape[2] == 4:
        return Image.fromarray(arr, mode="RGBA").convert("RGB")
    return Image.fromarray(arr, mode="RGB")


def resize_to_canonical(image: Union[Image.Image, np.ndarray]) -> Image.Image:
    """Resize input image to canonical 1920x1080."""
    pil = _to_pil(image)
    if pil.size == CANONICAL_SIZE:
        return pil
    return pil.resize(CANONICAL_SIZE, Image.Resampling.LANCZOS)


def _to_gray(region: Union[Image.Image, np.ndarray]) -> np.ndarray:
    if isinstance(region, Image.Image):
        arr = np.array(region.convert("L"))
    else:
        arr = region
        if arr.ndim == 3:
            arr = cv2.cvtColor(arr, cv2.COLOR_RGB2GRAY)
    return arr.astype(np.uint8)


def preprocess_region(region: Union[Image.Image, np.ndarray]) -> np.ndarray:
    """
    Preprocess a cropped scoreboard region for OCR.
    Steps: grayscale -> adaptive threshold -> invert if needed.
    Returns uint8 image with values 0 or 255.
    """
    gray = _to_gray(region)
    # upscale small regions for better OCR signal
    h, w = gray.shape[:2]
    if h < 40 or w < 40:
        scale = max(2, int(80 / max(1, min(h, w))))
        gray = cv2.resize(gray, (w * scale, h * scale), interpolation=cv2.INTER_CUBIC)

    # denoise lightly, then adaptive threshold
    blur = cv2.GaussianBlur(gray, (3, 3), 0)
    thr = cv2.adaptiveThreshold(
        blur,
        255,
        cv2.ADAPTIVE_THRESH_GAUSSIAN_C,
        cv2.THRESH_BINARY,
        31,
        10,
    )

    # ensure dark text on light background for OCR; invert if mostly dark
    white_ratio = float(np.count_nonzero(thr == 255)) / float(thr.size)
    if white_ratio < 0.5:
        thr = cv2.bitwise_not(thr)

    return thr
