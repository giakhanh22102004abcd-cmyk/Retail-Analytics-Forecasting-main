"""Thước đo sai số dự báo: MAE, RMSE và R² (đúng bộ tiêu chí chấm của đề bài)."""

from __future__ import annotations

import numpy as np
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score

METRIC_NAMES: tuple[str, ...] = ("MAE", "RMSE", "R2")


def regression_metrics(actual: np.ndarray, predicted: np.ndarray) -> dict[str, float]:
    """Tính MAE, RMSE, R² trên thang đo gốc (không phải thang log)."""
    return {
        "MAE": float(mean_absolute_error(actual, predicted)),
        "RMSE": float(mean_squared_error(actual, predicted) ** 0.5),
        "R2": float(r2_score(actual, predicted)),
    }


def metric_row(
    actual: np.ndarray, predicted: np.ndarray, target: str, fold: str, model: str
) -> dict[str, float | str]:
    """Một dòng của bảng kết quả backtest: (fold, target, model) → các thước đo."""
    return {
        "fold": fold,
        "target": target,
        "model": model,
        **regression_metrics(actual, predicted),
    }
