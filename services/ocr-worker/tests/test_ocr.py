import os
import sys
from unittest.mock import MagicMock, patch

import numpy as np
from PIL import Image, ImageDraw

sys.path.insert(0, os.path.dirname(__file__) + "/..")

from app.ocr import (
    extract_text,
    get_engine,
    parse_player_row,
    parse_team_score,
    split_by_columns,
)


def test_get_engine_initializes_rapidocr(monkeypatch):
    """RapidOCR engine initialized (onnxruntime, CPU)."""
    import app.ocr as ocr_mod

    ocr_mod._engine = None
    fake = MagicMock()
    fake_rapid = MagicMock(return_value=fake)
    fake_mod = MagicMock()
    fake_mod.RapidOCR = fake_rapid
    with patch.dict("sys.modules", {"rapidocr_onnxruntime": fake_mod}):
        engine = get_engine()
    assert engine is fake
    fake_rapid.assert_called_once_with()
    ocr_mod._engine = None


def test_extract_text_returns_structured_results():
    """extract_text(region) -> [{text, confidence, bbox}]."""
    import app.ocr as ocr_mod

    fake_engine = MagicMock()
    fake_engine.return_value = (
        [
            [[[0, 0], [10, 0], [10, 10], [0, 10]], "13", 0.98],
            [[[20, 0], [30, 0], [30, 10], [20, 10]], "7", 0.95],
        ],
        0.01,
    )
    ocr_mod._engine = fake_engine
    try:
        img = Image.new("RGB", (100, 40), (255, 255, 255))
        out = extract_text(img)
    finally:
        ocr_mod._engine = None

    assert isinstance(out, list)
    assert len(out) == 2
    assert out[0]["text"] == "13"
    assert abs(out[0]["confidence"] - 0.98) < 1e-6
    assert "bbox" in out[0]
    assert len(out[0]["bbox"]) == 4


def test_extract_text_empty_result():
    import app.ocr as ocr_mod

    fake_engine = MagicMock()
    fake_engine.return_value = (None, 0.0)
    ocr_mod._engine = fake_engine
    try:
        out = extract_text(np.zeros((40, 100, 3), dtype=np.uint8))
    finally:
        ocr_mod._engine = None
    assert out == []


def test_parse_team_score_valid_range():
    """Parse team scores (regex 0-13)."""
    assert parse_team_score(["13"]) == 13
    assert parse_team_score(["0"]) == 0
    assert parse_team_score(["7"]) == 7
    assert parse_team_score(["Score: 11"]) == 11


def test_parse_team_score_rejects_out_of_range():
    assert parse_team_score(["14"]) is None
    assert parse_team_score(["99"]) is None
    assert parse_team_score(["-1"]) is None
    assert parse_team_score(["abc"]) is None
    assert parse_team_score([]) is None


def test_parse_team_score_picks_first_valid():
    assert parse_team_score(["noise", "12", "3"]) == 12


def test_split_by_columns_by_position():
    """Parse player rows (split columns by position)."""
    items = [
        {"text": "Player1", "confidence": 0.9, "bbox": [[5, 0], [60, 0], [60, 10], [5, 10]]},
        {"text": "245", "confidence": 0.9, "bbox": [[100, 0], [130, 0], [130, 10], [100, 10]]},
        {"text": "18", "confidence": 0.9, "bbox": [[150, 0], [170, 0], [170, 10], [150, 10]]},
        {"text": "12", "confidence": 0.9, "bbox": [[180, 0], [200, 0], [200, 10], [180, 10]]},
        {"text": "5", "confidence": 0.9, "bbox": [[210, 0], [225, 0], [225, 10], [210, 10]]},
        {"text": "3", "confidence": 0.9, "bbox": [[240, 0], [255, 0], [255, 10], [240, 10]]},
    ]
    columns = {
        "ign": (0, 90),
        "acs": (90, 140),
        "k": (140, 175),
        "d": (175, 205),
        "a": (205, 235),
        "fb": (235, 270),
    }
    grouped = split_by_columns(items, columns)
    assert [x["text"] for x in grouped["ign"]] == ["Player1"]
    assert [x["text"] for x in grouped["acs"]] == ["245"]
    assert [x["text"] for x in grouped["k"]] == ["18"]
    assert [x["text"] for x in grouped["d"]] == ["12"]
    assert [x["text"] for x in grouped["a"]] == ["5"]
    assert [x["text"] for x in grouped["fb"]] == ["3"]


def test_parse_player_row_from_column_texts():
    cells = {
        "ign": [{"text": "SovaMain", "confidence": 0.99}],
        "acs": [{"text": "245", "confidence": 0.98}],
        "k": [{"text": "18", "confidence": 0.97}],
        "d": [{"text": "12", "confidence": 0.97}],
        "a": [{"text": "5", "confidence": 0.96}],
        "fb": [{"text": "3", "confidence": 0.95}],
    }
    row = parse_player_row(cells)
    assert row["ign"] == "SovaMain"
    assert row["acs"] == 245
    assert row["kills"] == 18
    assert row["deaths"] == 12
    assert row["assists"] == 5
    assert row["first_bloods"] == 3


def test_parse_player_row_missing_values():
    row = parse_player_row({"ign": [], "acs": [], "k": [], "d": [], "a": [], "fb": []})
    assert row["ign"] is None
    assert row["acs"] is None
    assert row["kills"] is None


def test_extract_text_known_crop():
    """Known crop: synthetic score crop yields extractable text via mocked engine (deterministic)."""
    # create a known crop image (white bg, black '13') as fixture-like input
    img = Image.new("L", (120, 60), 255)
    draw = ImageDraw.Draw(img)
    draw.rectangle([10, 10, 110, 50], outline=0)
    draw.text((35, 20), "13", fill=0)
    img = img.convert("RGB")

    import app.ocr as ocr_mod

    fake_engine = MagicMock()
    fake_engine.return_value = (
        [[[[10, 10], [110, 10], [110, 50], [10, 50]], "13", 0.99]],
        0.01,
    )
    ocr_mod._engine = fake_engine
    try:
        out = extract_text(img)
    finally:
        ocr_mod._engine = None
    assert out[0]["text"] == "13"
    assert 0 <= out[0]["confidence"] <= 1


def test_extract_text_on_known_cropped_fixture():
    """Known crop from fixture scoreboard flows through preprocess+extract_text."""
    from app.processor import preprocess_region, resize_to_canonical, TEAM_SCORE_BOXES

    fixture = os.path.join(os.path.dirname(__file__), "fixtures", "scoreboard_720p.png")
    img = Image.open(fixture).convert("RGB")
    canonical = resize_to_canonical(img)
    box = TEAM_SCORE_BOXES["TEAM_A"]["score_box"]
    crop = canonical.crop(box)
    pre = preprocess_region(crop)

    import app.ocr as ocr_mod

    fake_engine = MagicMock()
    fake_engine.return_value = ([[[[0, 0], [10, 0], [10, 10], [0, 10]], "13", 0.97]], 0.01)
    ocr_mod._engine = fake_engine
    try:
        out = extract_text(pre)
    finally:
        ocr_mod._engine = None
    assert out and out[0]["text"] == "13"
