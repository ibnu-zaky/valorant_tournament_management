from __future__ import annotations

import io
import json
from typing import Any

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from PIL import Image as PILImage, UnidentifiedImageError

from app.pipeline import _aspect_ok, parse_scoreboard
from app.schemas import ParseResponse

app = FastAPI(title="Valorant OCR Worker")


@app.get("/health")
async def health_check() -> dict[str, str]:
    return {"status": "ok"}


def _load_image(data: bytes) -> PILImage.Image:
    try:
        return PILImage.open(io.BytesIO(data)).convert("RGB")
    except UnidentifiedImageError as exc:
        raise HTTPException(status_code=400, detail="Invalid or corrupt image") from exc


@app.post("/api/ocr/parse-scoreboard", response_model=ParseResponse)
async def parse_scoreboard_endpoint(
    file: UploadFile = File(...),
    expected_igns: str = Form("[]"),
) -> ParseResponse:
    data = await file.read()
    image = _load_image(data)
    if not _aspect_ok(image.size[0], image.size[1]):
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported aspect ratio {image.size[0]}x{image.size[1]}; expected 16:9",
        )
    try:
        players_raw: list[Any] = json.loads(expected_igns) if expected_igns else []
    except json.JSONDecodeError as exc:
        raise HTTPException(status_code=422, detail="expected_igns must be valid JSON") from exc
    if not isinstance(players_raw, list):
        raise HTTPException(status_code=422, detail="expected_igns must be a JSON array")
    if not players_raw:
        raise HTTPException(status_code=422, detail="expected_igns cannot be empty")

    result = parse_scoreboard(image, players_raw)
    return ParseResponse(**result)
