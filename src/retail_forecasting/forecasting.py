"""Dự báo cuối: huấn luyện lại trên toàn bộ lịch sử và dự báo các ngày cần nộp."""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np
import pandas as pd

from retail_forecasting.config import RANDOM_STATE, TARGETS
from retail_forecasting.ensemble import apply_blend
from retail_forecasting.features import build_features
from retail_forecasting.models import MODEL_NAMES, fit_model, make_models, sample_weights


@dataclass(frozen=True)
class ForecastResult:
    """Kết quả dự báo cuối.

    Attributes
    ----------
    submission:
        Bảng ``Date, Revenue, COGS`` đúng định dạng nộp bài.
    components:
        Dự báo của từng mô hình thành phần (dạng dài: Date, target, model, prediction).
    fitted_models:
        ``{target: {model_name: mô hình đã huấn luyện}}`` — dùng cho bước giải thích.
    test_features:
        Ma trận đặc trưng của giai đoạn dự báo.
    """

    submission: pd.DataFrame
    components: pd.DataFrame
    fitted_models: dict[str, dict[str, object]]
    test_features: pd.DataFrame


def fit_predict_submission(
    sales: pd.DataFrame,
    template: pd.DataFrame,
    blend_config: pd.DataFrame,
    random_state: int = RANDOM_STATE,
) -> ForecastResult:
    """Huấn luyện lại ba mô hình trên toàn bộ lịch sử, trộn và hiệu chỉnh theo ``blend_config``.

    Parameters
    ----------
    sales:
        Chuỗi lịch sử đã kiểm định (``Date, Revenue, COGS``).
    template:
        Tệp mẫu nộp bài; chỉ cột ``Date`` được dùng.
    blend_config:
        Bảng trọng số và hệ số hiệu chỉnh do :func:`retail_forecasting.evaluation.backtest` chọn.
    """
    x_train = build_features(sales["Date"])
    x_test = build_features(template["Date"])
    weights = sample_weights(sales["Date"])
    config = blend_config.set_index("target")

    submission = template[["Date"]].copy()
    fitted_models: dict[str, dict[str, object]] = {}
    component_parts: list[pd.DataFrame] = []

    for target in TARGETS:
        y_log = np.log(sales[target].to_numpy())
        fitted_models[target] = {}
        predictions: list[np.ndarray] = []
        for name, model in make_models(random_state).items():
            fitted = fit_model(model, x_train, y_log, weights)
            fitted_models[target][name] = fitted
            prediction = np.exp(fitted.predict(x_test))
            predictions.append(prediction)
            component_parts.append(
                pd.DataFrame(
                    {
                        "Date": template["Date"].to_numpy(),
                        "target": target,
                        "model": name,
                        "prediction": prediction,
                    }
                )
            )

        row = config.loc[target]
        blended = apply_blend(
            np.column_stack(predictions),
            row[list(MODEL_NAMES)].to_numpy(dtype=float),
            float(row["calibration"]),
        )
        submission[target] = np.clip(blended, 0, None)

    return ForecastResult(
        submission=submission,
        components=pd.concat(component_parts, ignore_index=True),
        fitted_models=fitted_models,
        test_features=x_test,
    )
