"""Tầng ensemble: tìm trọng số trên simplex và hiệu chỉnh mức."""

from __future__ import annotations

import numpy as np
import pytest

from retail_forecasting.ensemble import (
    BlendConfig,
    apply_blend,
    median_ratio_calibration,
    optimize_blend,
)


@pytest.fixture
def predictions() -> np.ndarray:
    rng = np.random.default_rng(1)
    return rng.uniform(50, 150, size=(400, 3))


def test_optimize_blend_recovers_weights_on_the_grid(predictions):
    true_weights = np.array([0.15, 0.60, 0.25])
    weights = optimize_blend(predictions @ true_weights, predictions)
    np.testing.assert_allclose(weights, true_weights, atol=1e-9)


def test_optimize_blend_returns_a_point_on_the_simplex(predictions):
    rng = np.random.default_rng(2)
    actual = predictions.mean(axis=1) * rng.lognormal(0, 0.1, len(predictions))
    weights = optimize_blend(actual, predictions)
    assert weights.shape == (3,)
    assert np.all(weights >= 0)
    assert weights.sum() == pytest.approx(1.0)


def test_optimize_blend_puts_all_weight_on_a_perfect_model(predictions):
    weights = optimize_blend(predictions[:, 2], predictions)
    np.testing.assert_allclose(weights, [0, 0, 1], atol=1e-9)


def test_optimize_blend_requires_three_models(predictions):
    with pytest.raises(ValueError):
        optimize_blend(predictions[:, 0], predictions[:, :2])


def test_calibration_is_the_median_ratio():
    actual = np.array([110.0, 110.0, 110.0, 500.0])  # một ngày đột biến không kéo lệch trung vị
    blended = np.full(4, 100.0)
    assert median_ratio_calibration(actual, blended) == pytest.approx(1.10)


@pytest.mark.parametrize(("scale", "expected"), [(3.0, 1.25), (0.2, 0.80)])
def test_calibration_is_clipped_to_the_safe_range(scale, expected):
    blended = np.full(10, 100.0)
    assert median_ratio_calibration(blended * scale, blended) == pytest.approx(expected)


def test_apply_blend():
    predictions = np.array([[100.0, 200.0, 300.0]])
    result = apply_blend(predictions, np.array([0.5, 0.5, 0.0]), calibration=1.1)
    assert result == pytest.approx([165.0])


def test_blend_config_row_matches_the_weights_file_schema():
    config = BlendConfig("Revenue", {"ridge": 0.0, "lightgbm": 0.75, "seasonal": 0.25}, 1.02)
    assert config.as_row() == {
        "target": "Revenue", "ridge": 0.0, "lightgbm": 0.75, "seasonal": 0.25, "calibration": 1.02,
    }


def test_blend_config_survives_a_round_trip_through_the_weights_file():
    config = BlendConfig("COGS", {"ridge": 0.15, "lightgbm": 0.75, "seasonal": 0.10}, 1.0071)
    assert BlendConfig.from_row(config.as_row()) == config
