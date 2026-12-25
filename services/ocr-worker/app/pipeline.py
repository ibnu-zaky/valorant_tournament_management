from __future__ import annotations

from typing import Any

from PIL import Image as PILImage

from app.matcher import map_player_stats
from app.ocr import extract_text, parse_player_row, parse_team_score, split_by_columns
from app.processor import (
    PLAYER_ROW_BOXES,
    TEAM_SCORE_BOXES,
    preprocess_region,
    resize_to_canonical,
)

CANONICAL_W = 1920
CANONICAL_H = 1080
ASPECT_TOL = 0.08

COL_RANGES = {
    "ign": (0, 400),
    "acs": (460, 550),
    "k": (600, 670),
    "d": (690, 760),
    "a": (780, 850),
    "fb": (870, 940),
}


def _aspect_ok(w: int, h: int) -> bool:
    if w <= 0 or h <= 0:
        return False
    ratio = w / h
    expected = CANONICAL_W / CANONICAL_H
    return abs(ratio - expected) / expected <= ASPECT_TOL


def _ocr_preprocessed(pil: PILImage.Image) -> tuple[list[dict[str, Any]], float, int]:
    pre = preprocess_region(pil)
    scale = pre.shape[1] / max(1, pil.size[0])
    items = extract_text(pre)
    return items, scale, pre.shape[1]


def parse_scoreboard(image: PILImage.Image, expected_players: list[Any]) -> dict[str, Any]:
    warnings: list[str] = []
    w, h = image.size
    if not _aspect_ok(w, h):
        warnings.append(f"unexpected_aspect_ratio:{w}x{h}")

    canonical = resize_to_canonical(image)

    a_box = TEAM_SCORE_BOXES["TEAM_A"]["score_box"]
    b_box = TEAM_SCORE_BOXES["TEAM_B"]["score_box"]
    a_items, _, _ = _ocr_preprocessed(canonical.crop(a_box))
    b_items, _, _ = _ocr_preprocessed(canonical.crop(b_box))
    team_a_score = parse_team_score([i["text"] for i in a_items])
    team_b_score = parse_team_score([i["text"] for i in b_items])
    if team_a_score is None:
        warnings.append("team_a_score_missing")
        team_a_score = 0
    if team_b_score is None:
        warnings.append("team_b_score_missing")
        team_b_score = 0

    players: list[dict[str, Any]] = []
    for _row_key, boxes in PLAYER_ROW_BOXES.items():
        x1 = min(b[0] for b in boxes.values())
        y1 = min(b[1] for b in boxes.values())
        x2 = max(b[2] for b in boxes.values())
        y2 = max(b[3] for b in boxes.values())
        row_img = canonical.crop((x1, y1, x2, y2))
        items, scale, _ = _ocr_preprocessed(row_img)
        ranges = {k: (int(lo * scale), int(hi * scale)) for k, (lo, hi) in COL_RANGES.items()}
        cells = split_by_columns(items, ranges)
        row = parse_player_row(cells)
        confs = [float(i.get("confidence", 0.0)) for i in items]
        ocr_conf = sum(confs) / len(confs) if confs else None
        mapped = map_player_stats(row, expected_players, ocr_confidence=ocr_conf)
        has_any = any(
            row.get(k) is not None
            for k in ("ign", "acs", "kills", "deaths", "assists", "first_bloods")
        )
        if has_any:
            players.append(mapped)

    if not players:
        warnings.append("no_players_detected")

    overall = (
        sum(float(p.get("overall_confidence", 0.0)) for p in players) / len(players)
        if players
        else 0.0
    )
    return {
        "team_a_score": team_a_score,
        "team_b_score": team_b_score,
        "players": players,
        "overall_confidence": overall,
        "warnings": warnings,
    }
