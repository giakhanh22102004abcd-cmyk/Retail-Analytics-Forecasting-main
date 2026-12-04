"""Giải thích mô hình: mô hình dựa vào nhóm đặc trưng nào để dự báo?

LightGBM chi phối ensemble nên được chọn làm đối tượng giải thích. Hàng chục cột Fourier và
khuyến mãi tương quan chặt với nhau khiến xếp hạng từng cột kém ổn định, vì vậy độ quan trọng
luôn được **gom theo nhóm nghiệp vụ** trước khi trình bày.

Hai góc nhìn bổ sung cho nhau:

* **Gain** — mức giảm loss mà mỗi nhóm mang lại *khi huấn luyện*;
* **SHAP** — đóng góp trung bình của mỗi nhóm vào *từng dự báo* của giai đoạn tương lai
  (TreeSHAP chính xác, tính trực tiếp bằng LightGBM, không cần thư viện ngoài).
"""

from __future__ import annotations

import lightgbm as lgb
import numpy as np
import pandas as pd

from retail_forecasting.features import feature_group


def _share(frame: pd.DataFrame, value: str) -> pd.DataFrame:
    grouped = frame.groupby("group", as_index=False)[value].sum()
    total = grouped[value].sum()
    grouped["share_pct"] = np.where(total > 0, grouped[value] / total * 100, 0)
    return grouped.sort_values("share_pct", ascending=False).reset_index(drop=True)


def grouped_gain_importance(model: lgb.LGBMRegressor, feature_names: list[str]) -> pd.DataFrame:
    """Tỷ trọng gain của LightGBM theo nhóm nghiệp vụ (cột ``group, importance, share_pct``)."""
    frame = pd.DataFrame(
        {
            "feature": feature_names,
            "importance": model.booster_.feature_importance(importance_type="gain"),
        }
    )
    frame["group"] = frame["feature"].map(feature_group)
    return _share(frame, "importance")


def shap_values(model: lgb.LGBMRegressor, x: pd.DataFrame) -> tuple[np.ndarray, float]:
    """TreeSHAP trên thang log: trả về (ma trận đóng góp ``(n, n_features)``, giá trị cơ sở).

    Tính cộng tính ``base + sum(SHAP) == prediction`` được kiểm tra ngay tại đây.
    """
    contributions = model.predict(x, pred_contrib=True)
    values, base = contributions[:, :-1], float(contributions[0, -1])
    additivity_error = np.max(np.abs(base + values.sum(axis=1) - model.predict(x)))
    if additivity_error > 1e-6:
        raise RuntimeError(f"SHAP không thoả tính cộng tính (sai số {additivity_error:.2e}).")
    return values, base


def grouped_shap_importance(model: lgb.LGBMRegressor, x: pd.DataFrame) -> pd.DataFrame:
    """Tỷ trọng ``mean(|SHAP|)`` theo nhóm nghiệp vụ trên tập ``x`` (thường là giai đoạn dự báo)."""
    values, _ = shap_values(model, x)
    frame = pd.DataFrame({"feature": x.columns, "mean_abs_shap": np.abs(values).mean(axis=0)})
    frame["group"] = frame["feature"].map(feature_group)
    return _share(frame, "mean_abs_shap")


def explain_models(
    fitted_models: dict[str, dict[str, object]], x: pd.DataFrame
) -> pd.DataFrame:
    """Bảng giải thích gộp cho mọi target: ``target, group, gain_share_pct, shap_share_pct``."""
    tables = []
    for target, models in fitted_models.items():
        model = models["lightgbm"]
        gain = grouped_gain_importance(model, x.columns.tolist()).rename(
            columns={"share_pct": "gain_share_pct"}
        )
        shap = grouped_shap_importance(model, x).rename(columns={"share_pct": "shap_share_pct"})
        table = gain[["group", "gain_share_pct"]].merge(
            shap[["group", "shap_share_pct"]], on="group", how="outer"
        )
        table.insert(0, "target", target)
        tables.append(table.sort_values("shap_share_pct", ascending=False))
    return pd.concat(tables, ignore_index=True)
