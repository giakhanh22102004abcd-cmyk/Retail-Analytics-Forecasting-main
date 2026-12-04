"""Khởi tạo và huấn luyện ba họ mô hình nền.

Ba mô hình được chọn có chủ đích vì *khác nhau về bản chất*:

=============  ==========================================  ===========================
Tên            Họ mô hình                                  Vai trò trong ensemble
=============  ==========================================  ===========================
``ridge``      Tuyến tính có điều chuẩn                    Mỏ neo ổn định, ít nhiễu
``lightgbm``   Cây tăng cường gradient (loss L1)           Bắt tương tác phi tuyến
``seasonal``   Ridge trên đặc trưng mùa vụ thuần tuý       Giữ hình dạng mùa vụ dài hạn
=============  ==========================================  ===========================

Mọi mô hình đều học trên ``log(y)`` để ổn định khi biên độ dao động lớn.
"""

from __future__ import annotations

import lightgbm as lgb
import numpy as np
import pandas as pd
from sklearn.base import clone
from sklearn.linear_model import Ridge
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

from retail_forecasting.config import MODEL_SETTINGS, RANDOM_STATE, ModelSettings
from retail_forecasting.models.seasonal import SeasonalCalendarRegressor

#: Thứ tự mô hình cố định — cũng là thứ tự cột trọng số trong ``ensemble_weights.csv``.
MODEL_NAMES: tuple[str, ...] = ("ridge", "lightgbm", "seasonal")


def make_models(
    random_state: int = RANDOM_STATE, settings: ModelSettings = MODEL_SETTINGS
) -> dict[str, object]:
    """Trả về ba mô hình chưa huấn luyện, theo thứ tự :data:`MODEL_NAMES`."""
    return {
        "ridge": make_pipeline(StandardScaler(), Ridge(alpha=settings.ridge_alpha)),
        "lightgbm": lgb.LGBMRegressor(random_state=random_state, **settings.lightgbm),
        "seasonal": SeasonalCalendarRegressor(alpha=settings.seasonal_alpha),
    }


def sample_weights(dates: pd.Series, settings: ModelSettings = MODEL_SETTINGS) -> np.ndarray:
    """Trọng số mẫu theo giai đoạn: cân bằng giữa "shape" sạch và "level" gần đây.

    * 2014–2018: mùa vụ rõ nhất → tăng trọng số để học hình dạng;
    * 2019: năm chuyển mức đột ngột → giảm trọng số;
    * từ 2020: regime gần giai đoạn dự báo nhất → trọng số cao nhất để học mức.
    """
    era = settings.era_weights
    year = pd.to_datetime(dates).dt.year.to_numpy()
    weights = np.full(len(year), era.default, dtype=float)
    weights[(year >= 2014) & (year <= 2018)] = era.clean_2014_2018
    weights[year == 2019] = era.transition_2019
    weights[year >= 2020] = era.recent_2020_plus
    return weights


def fit_model(model: object, x: pd.DataFrame, y_log: np.ndarray, weights: np.ndarray) -> object:
    """Huấn luyện một bản sao của ``model`` trên mục tiêu log.

    Chỉ LightGBM dùng trọng số mẫu; hai mô hình tuyến tính học trên toàn bộ lịch sử với
    trọng số đều để giữ vai trò mỏ neo.
    """
    if isinstance(model, SeasonalCalendarRegressor):
        fitted: object = SeasonalCalendarRegressor(model.alpha)
    else:
        fitted = clone(model)

    if isinstance(fitted, lgb.LGBMRegressor):
        fitted.fit(x, y_log, sample_weight=weights)
    else:
        fitted.fit(x, y_log)
    return fitted
