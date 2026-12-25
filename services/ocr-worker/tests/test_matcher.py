import os
import sys

sys.path.insert(0, os.path.dirname(__file__) + "/..")

from app.matcher import fuzzy_match, map_player_stats


def test_fuzzy_match_exact():
    """Exact match returns the expected IGN with high confidence."""
    result = fuzzy_match("SovaMain", ["SovaMain", "ReynaFan"])
    assert result["matched_ign"] == "SovaMain"
    assert result["distance"] == 0
    assert result["ambiguous"] is False
    assert abs(result["confidence"] - 1.0) < 1e-6


def test_fuzzy_match_typo():
    """Typo within distance < 3 matches with reduced confidence."""
    result = fuzzy_match("SovaMian", ["SovaMain", "ReynaFan"])
    assert result["matched_ign"] == "SovaMain"
    assert result["distance"] == 2
    assert result["ambiguous"] is False


def test_fuzzy_match_similar_names_flagged():
    """Two similar expected IGNs both within threshold -> ambiguous."""
    result = fuzzy_match("SovaMain1", ["SovaMain", "SovaMain2"])
    assert result["ambiguous"] is True


def test_fuzzy_match_no_match_above_threshold():
    """Distance >= 3 returns no match."""
    result = fuzzy_match("CompletelyDifferent", ["SovaMain"])
    assert result["matched_ign"] is None
    assert result["distance"] >= 3


def test_map_player_stats_exact_match():
    row = {"ign": "SovaMain", "acs": 245.0, "k": 18, "d": 12, "a": 5, "fb": 3}
    expected = ["SovaMain", "ReynaFan"]
    stats = map_player_stats(row, expected)
    assert stats["user_id"] is not None
    assert stats["ign"] == "SovaMain"
    assert abs(stats["confidence"] - 1.0) < 1e-6


def test_map_player_stats_validation_ranges():
    row = {"ign": "SovaMain", "acs": 600, "k": 60, "d": 60, "a": 60, "fb": 11}
    expected = ["SovaMain"]
    stats = map_player_stats(row, expected)
    assert stats["warnings"], "should warn on out-of-range values"
    assert stats["acs_valid"] is False


def test_map_player_stats_zero_deaths_kda():
    row = {"ign": "SovaMain", "acs": 245, "kills": 18, "deaths": 0, "assists": 5, "first_bloods": 3}
    expected = ["SovaMain"]
    stats = map_player_stats(row, expected)
    assert stats["kda"] == 23.0

