import io
import json
import os
import sys

from fastapi.testclient import TestClient
from PIL import Image, ImageDraw

sys.path.insert(0, os.path.dirname(__file__) + "/..")

from app.main import app


def _make_image(size=(1920, 1080), color=(30, 30, 30)) -> bytes:
    im = Image.new("RGB", size, color)
    draw = ImageDraw.Draw(im)
    draw.rectangle([0, 0, 100, 40], fill=(255, 255, 255))
    buf = io.BytesIO()
    im.save(buf, format="PNG")
    return buf.getvalue()


def _client():
    return TestClient(app)


def test_health_check():
    response = _client().get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_parse_scoreboard_happy_path(monkeypatch):
    # mock pipeline to avoid heavy OCR dependency in endpoint test
    def fake_parse(image, expected_players):
        return {
            "team_a_score": 13,
            "team_b_score": 7,
            "players": [
                {
                    "ign": "p1",
                    "matched_ign": "p1",
                    "user_id": "u1",
                    "confidence": 1.0,
                    "overall_confidence": 0.95,
                    "acs": 245,
                    "kills": 18,
                    "deaths": 12,
                    "assists": 5,
                    "first_bloods": 3,
                    "kda": 1.9166666666666667,
                    "warnings": [],
                }
            ],
            "overall_confidence": 0.95,
            "warnings": [],
        }

    monkeypatch.setattr("app.main.parse_scoreboard", fake_parse)
    client = _client()
    resp = client.post(
        "/api/ocr/parse-scoreboard",
        files={"file": ("score.png", _make_image(), "image/png")},
        data={"expected_igns": json.dumps(["p1"])},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["team_a_score"] == 13
    assert body["team_b_score"] == 7
    assert len(body["players"]) == 1
    assert body["players"][0]["matched_ign"] == "p1"
    assert body["overall_confidence"] > 0


def test_parse_scoreboard_rejects_wrong_aspect_ratio(monkeypatch):
    client = _client()
    resp = client.post(
        "/api/ocr/parse-scoreboard",
        files={"file": ("bad.png", _make_image(size=(500, 500)), "image/png")},
        data={"expected_igns": json.dumps(["p1"])},
    )
    assert resp.status_code == 400
    assert "aspect ratio" in resp.json()["detail"].lower()


def test_parse_scoreboard_rejects_corrupt_image():
    client = _client()
    resp = client.post(
        "/api/ocr/parse-scoreboard",
        files={"file": ("bad.png", b"not-an-image", "image/png")},
        data={"expected_igns": json.dumps(["p1"])},
    )
    assert resp.status_code == 400
    assert "corrupt" in resp.json()["detail"].lower() or "invalid" in resp.json()["detail"].lower()


def test_parse_scoreboard_rejects_bad_expected_igns_json():
    client = _client()
    resp = client.post(
        "/api/ocr/parse-scoreboard",
        files={"file": ("score.png", _make_image(), "image/png")},
        data={"expected_igns": "{not-json}"},
    )
    assert resp.status_code == 422


def test_parse_scoreboard_rejects_empty_expected_igns():
    client = _client()
    resp = client.post(
        "/api/ocr/parse-scoreboard",
        files={"file": ("score.png", _make_image(), "image/png")},
        data={"expected_igns": "[]"},
    )
    assert resp.status_code == 422


def test_parse_scoreboard_no_players_detected(monkeypatch):
    def fake_parse(image, expected_players):
        return {
            "team_a_score": 0,
            "team_b_score": 0,
            "players": [],
            "overall_confidence": 0.0,
            "warnings": ["no_players_detected"],
        }

    monkeypatch.setattr("app.main.parse_scoreboard", fake_parse)
    client = _client()
    resp = client.post(
        "/api/ocr/parse-scoreboard",
        files={"file": ("score.png", _make_image(), "image/png")},
        data={"expected_igns": json.dumps(["p1"])},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["players"] == []
    assert "no_players_detected" in body["warnings"]

def test_parse_scoreboard_end_to_end_fixture(monkeypatch):
    """E2E: fixture image -> endpoint -> pipeline -> response (OCR mocked)."""
    fixture = os.path.join(os.path.dirname(__file__), "fixtures", "scoreboard_720p.png")
    # mock OCR extraction to return deterministic per-region texts
    calls = {"n": 0}

    def fake_extract_text(_img):
        calls["n"] += 1
        n = calls["n"]
        if n == 1:
            return [{"text": "13", "confidence": 0.99, "bbox": [[0,0],[10,0],[10,10],[0,10]]}]
        if n == 2:
            return [{"text": "9", "confidence": 0.99, "bbox": [[0,0],[10,0],[10,10],[0,10]]}]
        # player rows: return IGN + stats positioned in scaled column ranges
        # COL_RANGES scaled by ~2-3x depending on preprocess; use wide bboxes
        row = (n - 2)
        ign = f"Player{row}"
        return [
            {"text": ign, "confidence": 0.95, "bbox": [[10,5],[120,5],[120,30],[10,30]]},
            {"text": "210", "confidence": 0.95, "bbox": [[500,5],[560,5],[560,30],[500,30]]},
            {"text": "15", "confidence": 0.95, "bbox": [[620,5],[660,5],[660,30],[620,30]]},
            {"text": "10", "confidence": 0.95, "bbox": [[710,5],[750,5],[750,30],[710,30]]},
            {"text": "6", "confidence": 0.95, "bbox": [[800,5],[840,5],[840,30],[800,30]]},
            {"text": "2", "confidence": 0.95, "bbox": [[890,5],[930,5],[930,30],[890,30]]},
        ]

    monkeypatch.setattr("app.pipeline.extract_text", fake_extract_text)
    expected = [f"Player{i}" for i in range(1, 11)]
    client = _client()
    with open(fixture, "rb") as f:
        resp = client.post(
            "/api/ocr/parse-scoreboard",
            files={"file": ("scoreboard_720p.png", f, "image/png")},
            data={"expected_igns": json.dumps(expected)},
        )
    assert resp.status_code == 200
    body = resp.json()
    assert body["team_a_score"] == 13
    assert body["team_b_score"] == 9
    assert len(body["players"]) == 10
    assert body["players"][0]["matched_ign"] == "Player1"
    assert body["players"][0]["acs"] == 210
    assert body["overall_confidence"] > 0
    assert "no_players_detected" not in body["warnings"]
