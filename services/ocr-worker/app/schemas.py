from __future__ import annotations

from pydantic import BaseModel, Field


class PlayerStatResult(BaseModel):
    ign: str | None = None
    matched_ign: str | None = None
    user_id: str | int | None = None
    confidence: float = 0.0
    overall_confidence: float = 0.0
    acs: int | None = None
    kills: int | None = None
    deaths: int | None = None
    assists: int | None = None
    first_bloods: int | None = None
    kda: float = 0.0
    warnings: list[str] = Field(default_factory=list)


class ParseRequest(BaseModel):
    expected_igns: list[str] = Field(default_factory=list)


class ParseResponse(BaseModel):
    team_a_score: int = 0
    team_b_score: int = 0
    players: list[PlayerStatResult] = Field(default_factory=list)
    overall_confidence: float = 0.0
    warnings: list[str] = Field(default_factory=list)


# alias for internal naming
PlayerOCRResult = PlayerStatResult
