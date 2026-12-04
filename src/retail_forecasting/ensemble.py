"""Tầng ensemble: trộn có trọng số và hiệu chỉnh mức (calibration).

Hai bước tách bạch, mỗi bước giải một bài toán con:

1. **Blend** — tìm trọng số không âm, tổng bằng 1, tối thiểu hoá MAE trên dự báo out-of-fold.
   Bước này quyết định *hình dạng* của dự báo.
2. **Calibration** — nhân với một hệ số duy nhất (trung vị của ``actual / blend``) để sửa lệch
   *mức* có hệ thống. Hệ số bị kẹp trong một vùng an toàn để một fold bất thường không thể kéo
   toàn bộ dự báo đi quá xa.
"""

from __future__ import annotations

from collections.abc import Mapping
from dataclasses import dataclass

import numpy as np
from sklearn.metrics import mean_absolute_error

from retail_forecasting.config import MODEL_SETTINGS


@dataclass(frozen=True)
class BlendConfig:
    """Trọng số ensemble và hệ số hiệu chỉnh của một biến mục tiêu."""

    target: str
    weights: dict[str, float]
    calibration: float

    def as_row(self) -> dict[str, float | str]:
        return {"target": self.target, **self.weights, "calibration": self.calibration}

    @classmethod
    def from_row(cls, row: Mapping) -> BlendConfig:
        """Dựng lại cấu hình từ một dòng của ``ensemble_weights.csv`` (ngược với ``as_row``)."""
        weights = {
            str(name): float(value)
            for name, value in row.items()
            if name not in ("target", "calibration")
        }
        return cls(str(row["target"]), weights, float(row["calibration"]))


def optimize_blend(
    actual: np.ndarray, predictions: np.ndarray, step: float = MODEL_SETTINGS.blend_step
) -> np.ndarray:
    """Tìm trọng số trộn tối ưu theo MAE bằng duyệt lưới trên simplex.

    Parameters
    ----------
    actual:
        Giá trị thực, kích thước ``(n,)``.
    predictions:
        Dự báo của ba mô hình, kích thước ``(n, 3)``.
    step:
        Bước lưới; 0.05 cho 231 tổ hợp — đủ mịn mà không quá khớp dữ liệu chọn trọng số.

    Returns
    -------
    numpy.ndarray
        Ba trọng số không âm có tổng bằng 1.
    """
    if predictions.ndim != 2 or predictions.shape[1] != 3:
        raise ValueError("optimize_blend yêu cầu ma trận dự báo của đúng ba mô hình.")

    best_weights = np.array([1 / 3, 1 / 3, 1 / 3])
    best_mae = np.inf
    grid = np.arange(0, 1 + step / 2, step)
    for first in grid:
        for second in grid:
            third = 1.0 - first - second
            if third < -1e-12:
                continue
            weights = np.array([first, second, max(0.0, third)])
            score = mean_absolute_error(actual, predictions @ weights)
            if score < best_mae:
                best_mae = score
                best_weights = weights
    return best_weights


def median_ratio_calibration(
    actual: np.ndarray,
    blended: np.ndarray,
    bounds: tuple[float, float] = MODEL_SETTINGS.calibration_bounds,
) -> float:
    """Hệ số hiệu chỉnh mức = trung vị của ``actual / blended``, kẹp trong ``bounds``.

    Trung vị bền vững trước các ngày đột biến (khuyến mãi lớn, Tết) hơn trung bình.
    """
    ratio = float(np.median(actual / blended))
    return float(np.clip(ratio, *bounds))


def apply_blend(predictions: np.ndarray, weights: np.ndarray, calibration: float) -> np.ndarray:
    """Áp trọng số và hệ số hiệu chỉnh lên ma trận dự báo thành phần."""
    return (predictions @ weights) * calibration
