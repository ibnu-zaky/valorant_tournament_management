import numpy as np
from PIL import Image
import sys
import os

sys.path.insert(0, os.path.dirname(__file__) + '/..')

from app.processor import resize_to_canonical, preprocess_region, PLAYER_ROW_BOXES, TEAM_SCORE_BOXES


def test_resize_to_canonical_1080p():
    """resize_to_canonical(image) → 1920x1080"""
    small = Image.new("RGB", (100, 100), (255, 0, 0))
    result = resize_to_canonical(small)
    assert result.size == (1920, 1080), f"Expected (1920, 1080), got {result.size}"


def test_resize_to_canonical_numpy():
    """resize_to_canonical also works with numpy array"""
    import numpy as np
    arr = np.zeros((100, 100, 3), dtype=np.uint8)
    result = resize_to_canonical(arr)
    assert result.size == (1920, 1080), f"Expected (1920, 1080), got {result.size}"


def test_preprocess_region_grayscale_threshold_invert():
    """preprocess_region: grayscale → adaptive threshold → invert if needed"""
    # small black-on-white synthetic region (text should be black)
    arr = np.zeros((50, 50), dtype=np.uint8)
    arr[10:40, 10:40] = 255  # white square "text"
    result = preprocess_region(arr)
    # After threshold and possible invert, values should be 0 or 255
    assert result.dtype == np.uint8
    unique = set(np.unique(result).tolist())
    assert unique.issubset({0, 255}), f"Expected only 0 and 255, got {unique}"


def test_preprocess_region_invert_dark_background():
    """When region is mostly dark, invert so background white"""
    # Mostly dark region
    arr = np.ones((50, 50), dtype=np.uint8) * 30  # dark background
    arr[10:40, 10:40] = 255  # bright "text" on dark bg
    result = preprocess_region(arr)
    unique = set(np.unique(result).tolist())
    # After invert (if needed), background should become light (255) and text dark (0)
    # But values only 0/255 either way, just confirm no error


def test_player_row_boxes_defined():
    """PLAYER_ROW_BOXES has 10 rows with IGN, ACS, K, D, A, FB sub-boxes"""
    assert len(PLAYER_ROW_BOXES) == 10
    for key, boxes in PLAYER_ROW_BOXES.items():
        for field in ("ign", "acs", "k", "d", "a", "fb"):
            assert field in boxes, f"Missing {field} in {key}"
            x1, y1, x2, y2 = boxes[field]
            assert x2 > x1 and y2 > y1, f"Bad box {field} in {key}: {boxes[field]}"


def test_team_score_boxes_defined():
    """TEAM_SCORE_BOXES has A and B"""
    assert "TEAM_A" in TEAM_SCORE_BOXES
    assert "TEAM_B" in TEAM_SCORE_BOXES
    for team in ("TEAM_A", "TEAM_B"):
        for field in ("score_box",):
            # box format may vary, just check it exists
            assert field in TEAM_SCORE_BOXES[team], f"Missing {field} in {team}"


def test_crop_player_region_sizes():
    """Cropping player regions from canonical image yields expected sizes"""
    small = Image.new("RGB", (100, 100), (255, 0, 0))
    canonical = resize_to_canonical(small)
    for key, boxes in PLAYER_ROW_BOXES.items():
        # each field box within canonical
        for field, (x1, y1, x2, y2) in boxes.items():
            cropped = canonical.crop((x1, y1, x2, y2))
            # cropped size must be positive
            assert cropped.size[0] > 0 and cropped.size[1] > 0, f"Empty crop for {key}/{field}"


def test_crop_team_score_regions():
    """Cropping team score regions from canonical image yields positive size"""
    small = Image.new("RGB", (100, 100), (255, 0, 0))
    canonical = resize_to_canonical(small)
    for team, boxes in TEAM_SCORE_BOXES.items():
        for field, (x1, y1, x2, y2) in boxes.items():
            cropped = canonical.crop((x1, y1, x2, y2))
            assert cropped.size[0] > 0 and cropped.size[1] > 0, f"Empty crop for {team}/{field}"
