from __future__ import annotations

from typing import Any


def _levenshtein(a: str, b: str) -> int:
    if a == b:
        return 0
    if not a:
        return len(b)
    if not b:
        return len(a)
    # DP, two rows
    prev = list(range(len(b) + 1))
    for i, ca in enumerate(a, start=1):
        cur = [i]
        for j, cb in enumerate(b, start=1):
            cost = 0 if ca == cb else 1
            cur.append(min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost))
        prev = cur
    return prev[-1]


def _norm(s: str) -> str:
    return s.strip().lower()


def _confidence_from_distance(distance: int, a: str, b: str) -> float:
    m = max(len(a), len(b), 1)
    return max(0.0, 1.0 - (distance / m))


def fuzzy_match(extracted_ign: str, expected_igns: list[str]) -> dict[str, Any]:
    """Fuzzy match extracted IGN against expected IGNs. Match when distance < 3."""
    best: list[dict[str, Any]] = []
    best_dist: int | None = None
    for ign in expected_igns:
        dist = _levenshtein(_norm(extracted_ign), _norm(ign))
        cand = {
            "ign": ign,
            "distance": dist,
            "confidence": _confidence_from_distance(dist, extracted_ign, ign),
        }
        if best_dist is None or dist < best_dist:
            best_dist = dist
            best = [cand]
        elif dist == best_dist:
            best.append(cand)

    if best_dist is None:
        return {"matched_ign": None, "distance": 999, "confidence": 0.0, "ambiguous": False, "candidates": []}

    matched = best_dist < 3
    ambiguous = matched and len(best) > 1
    # if ambiguous, don't auto-pick
    chosen = best[0] if (matched and not ambiguous) else None
    return {
        "matched_ign": chosen["ign"] if chosen else None,
        "distance": best_dist,
        "confidence": chosen["confidence"] if chosen else 0.0,
        "ambiguous": ambiguous,
        "candidates": best,
    }


def _as_players(expected_players: list[Any]) -> list[dict[str, Any]]:
    out: list[dict[str, Any]] = []
    for p in expected_players:
        if isinstance(p, str):
            out.append({"ign": p, "user_id": p})
        else:
            out.append({"ign": p.get("ign"), "user_id": p.get("user_id")})
    return out


def _valid_range(name: str, value: Any) -> bool:
    if value is None:
        return True
    try:
        v = float(value)
    except Exception:
        return False
    limits = {
        "acs": (0, 500),
        "kills": (0, 50),
        "deaths": (0, 50),
        "assists": (0, 50),
        "first_bloods": (0, 10),
    }
    lo, hi = limits[name]
    return lo <= v <= hi


def map_player_stats(
    row: dict[str, Any],
    expected_players: list[Any],
    ocr_confidence: float | None = None,
) -> dict[str, Any]:
    """Map extracted row to a known player. Validates ranges and returns confidence."""
    players = _as_players(expected_players)
    igns = [p["ign"] for p in players if p.get("ign")]
    extracted = str(row.get("ign") or "")
    match = fuzzy_match(extracted, igns) if extracted else {
        "matched_ign": None, "distance": 999, "confidence": 0.0, "ambiguous": False, "candidates": []
    }

    matched_player = next((p for p in players if p.get("ign") == match["matched_ign"]), None)
    ign_match_conf = float(match["confidence"])
    ocr_conf = float(ocr_confidence) if ocr_confidence is not None else ign_match_conf
    overall = (ign_match_conf + ocr_conf) / 2.0

    warnings: list[str] = []
    if not extracted:
        warnings.append("missing_ign")
    elif match["matched_ign"] is None:
        warnings.append("ign_no_match")
    if match["ambiguous"]:
        warnings.append("ign_ambiguous")

    acs = row.get("acs")
    kills = row.get("kills")
    deaths = row.get("deaths")
    assists = row.get("assists")
    fb = row.get("first_bloods")

    acs_valid = _valid_range("acs", acs)
    k_valid = _valid_range("kills", kills)
    d_valid = _valid_range("deaths", deaths)
    a_valid = _valid_range("assists", assists)
    fb_valid = _valid_range("first_bloods", fb)
    for name, ok in [("acs", acs_valid), ("kills", k_valid), ("deaths", d_valid), ("assists", a_valid), ("first_bloods", fb_valid)]:
        if not ok:
            warnings.append(f"{name}_out_of_range")

    k = float(kills) if kills is not None else 0.0
    d = float(deaths) if deaths is not None else 0.0
    a = float(assists) if assists is not None else 0.0
    kda = (k + a) / max(1.0, d)

    return {
        "ign": extracted or None,
        "matched_ign": match["matched_ign"],
        "user_id": matched_player.get("user_id") if matched_player else None,
        "distance": match["distance"],
        "confidence": ign_match_conf,
        "overall_confidence": overall,
        "ambiguous": match["ambiguous"],
        "candidates": match["candidates"],
        "acs": acs,
        "kills": kills,
        "deaths": deaths,
        "assists": assists,
        "first_bloods": fb,
        "kda": kda,
        "acs_valid": acs_valid,
        "kills_valid": k_valid,
        "deaths_valid": d_valid,
        "assists_valid": a_valid,
        "first_bloods_valid": fb_valid,
        "warnings": warnings,
    }
