"""Mô hình mùa vụ theo lịch — nhánh "ổn định" của ensemble."""

from __future__ import annotations

import numpy as np
import pandas as pd
from sklearn.linear_model import Ridge
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

_SEASONAL_PREFIXES = ("sin_", "cos_", "holiday_", "tet_", "promo_")
_SEASONAL_COLUMNS = {"dow", "month", "day", "is_weekend", "is_odd_year"}


class SeasonalCalendarRegressor:
    """Ridge trên tập đặc trưng mùa vụ thuần tuý (không xu hướng, không regime).

    Vì không nhìn thấy ``year``/``t_years``/``regime_*``, mô hình chỉ học *hình dạng* mùa vụ
    lặp lại hằng năm và giữ mức trung bình lịch sử. Sai số của nó vì thế khác hẳn Ridge đầy đủ
    và LightGBM — đúng tính đa dạng mà một ensemble cần.
    """

    def __init__(self, alpha: float = 5.0):
        self.alpha = alpha
        self.model = make_pipeline(StandardScaler(), Ridge(alpha=alpha))

    def fit(self, x: pd.DataFrame, y: np.ndarray, **_: object) -> "SeasonalCalendarRegressor":
        self.columns_ = [
            column
            for column in x.columns
            if column.startswith(_SEASONAL_PREFIXES) or column in _SEASONAL_COLUMNS
        ]
        self.model.fit(x[self.columns_], y)
        return self

    def predict(self, x: pd.DataFrame) -> np.ndarray:
        return self.model.predict(x[self.columns_])
