"""Khoảng dự báo thực nghiệm (empirical prediction intervals).

Mô hình cho ra một con số mỗi ngày; người dùng dự báo còn cần biết con số ấy *có thể lệch bao
nhiêu*. Thay vì giả định một phân phối sai số, khoảng dự báo được dựng từ chính sai số đã quan
sát trong backtest:

1. Áp cấu hình ensemble lên dự báo out-of-fold của các mô hình nền, rồi tính tỷ số
   ``thực tế / ensemble`` của từng ngày.
2. Khoảng mức ``p`` là hai phân vị ``(1 − p) / 2`` và ``(1 + p) / 2`` của các tỷ số đó.
3. Nhân hai phân vị với dự báo điểm để được cận dưới và cận trên.

Dùng tỷ số chứ không dùng hiệu số vì sai số tỷ lệ với mức doanh thu: ngày cao điểm lệch nhiều
hơn theo số tuyệt đối nhưng tương đương theo phần trăm.

Một khoảng dự báo chỉ có giá trị khi độ phủ của nó được kiểm chứng. :func:`interval_coverage`
lặp lại đúng quy trình trên theo kiểu leave-one-fold-out: cấu hình ensemble và phân vị đều chỉ
lấy từ các fold khác, rồi đếm tỷ lệ ngày của fold giữ lại rơi vào trong khoảng.

Giới hạn cần nhớ: các fold dài 12 tháng nên độ rộng khoảng được giữ cố định cho cả horizon; với
phần dự báo xa hơn 12 tháng, độ phủ thực tế chưa được kiểm chứng.
"""

from __future__ import annotations

from collections.abc import Sequence

import numpy as np
import pandas as pd

from retail_forecasting.config import MODEL_SETTINGS, TARGETS
from retail_forecasting.ensemble import BlendConfig
from retail_forecasting.evaluation.backtest import apply_configs, tune_blend


def level_suffix(level: float) -> str:
    """Hậu tố cột của một mức tin cậy: ``0.80`` → ``"80"``."""
    return str(round(level * 100))


def ratio_quantiles(
    actual: np.ndarray, predicted: np.ndarray, level: float
) -> tuple[float, float]:
    """Hai phân vị của ``actual / predicted`` bao lấy ``level`` phần giữa của phân phối."""
    if not 0 < level < 1:
        raise ValueError("Mức tin cậy phải nằm trong khoảng (0, 1).")
    ratios = np.asarray(actual, dtype=float) / np.asarray(predicted, dtype=float)
    lower, upper = np.quantile(ratios, [(1 - level) / 2, (1 + level) / 2])
    return float(lower), float(upper)


def interval_ratios(
    oof: pd.DataFrame,
    blend_config: pd.DataFrame,
    levels: Sequence[float] = MODEL_SETTINGS.interval_levels,
) -> pd.DataFrame:
    """Phân vị tỷ số dùng cho dự báo cuối: cấu hình cuối áp lên dự báo out-of-fold của mọi fold.

    Parameters
    ----------
    oof:
        Dự báo out-of-fold của các mô hình nền kèm giá trị thực.
    blend_config:
        Cấu hình ensemble của dự báo cuối (bảng ``ensemble_weights.csv``).

    Returns
    -------
    pandas.DataFrame
        Một dòng cho mỗi (target, level): ``lower_ratio``, ``upper_ratio`` và số ngày ``n_days``
        đã dùng. Các fold có thể chồng nhau theo thời gian nên một ngày lịch có thể được đếm
        nhiều lần, mỗi lần với một dự báo từ tập huấn luyện khác.
    """
    configs = [BlendConfig.from_row(row) for row in blend_config.to_dict("records")]
    predicted = apply_configs(oof, configs)
    rows = []
    for target in TARGETS:
        mask = oof["target"] == target
        for level in levels:
            lower, upper = ratio_quantiles(oof.loc[mask, "actual"], predicted[mask], level)
            rows.append(
                {
                    "target": target,
                    "level": level,
                    "lower_ratio": lower,
                    "upper_ratio": upper,
                    "n_days": int(mask.sum()),
                }
            )
    return pd.DataFrame(rows)


def interval_coverage(
    oof: pd.DataFrame, levels: Sequence[float] = MODEL_SETTINGS.interval_levels
) -> pd.DataFrame:
    """Độ phủ thực tế của khoảng dự báo, kiểm chứng leave-one-fold-out.

    Với mỗi fold, toàn bộ quy trình được lặp lại như thể fold đó chưa tồn tại: cấu hình ensemble
    được chọn trên **các fold còn lại**, phân vị tỷ số cũng lấy từ các fold đó, rồi khoảng dự báo
    được áp lên fold giữ lại để đếm tỷ lệ ngày mà giá trị thực nằm bên trong. Khoảng mức 80% được
    coi là đáng tin khi độ phủ đo được xấp xỉ 80% trên mọi fold.

    Nếu chỉ có một fold thì không còn fold nào để hiệu chuẩn; fold đó tự hiệu chuẩn cho mình và
    cột ``out_of_sample`` mang giá trị ``False``.
    """
    folds = list(dict.fromkeys(oof["fold"]))
    rows = []
    for fold in folds:
        others = [name for name in folds if name != fold] or [fold]
        predicted = apply_configs(oof, tune_blend(oof, others))
        for target in TARGETS:
            of_target = oof["target"] == target
            reference = of_target & oof["fold"].isin(others)
            held_out = of_target & (oof["fold"] == fold)
            for level in levels:
                lower, upper = ratio_quantiles(
                    oof.loc[reference, "actual"], predicted[reference], level
                )
                inside = oof.loc[held_out, "actual"].between(
                    predicted[held_out] * lower, predicted[held_out] * upper
                )
                rows.append(
                    {
                        "fold": fold,
                        "target": target,
                        "level": level,
                        "calibrated_on": "+".join(others),
                        "out_of_sample": fold not in others,
                        "lower_ratio": lower,
                        "upper_ratio": upper,
                        "coverage_pct": float(inside.mean() * 100),
                        "n_days": int(held_out.sum()),
                    }
                )
    return pd.DataFrame(rows)


def forecast_intervals(submission: pd.DataFrame, ratios: pd.DataFrame) -> pd.DataFrame:
    """Áp phân vị tỷ số lên dự báo điểm.

    Returns
    -------
    pandas.DataFrame
        Dạng dài, một dòng cho mỗi (ngày, target): ``Date, target, forecast`` cùng một cặp cột
        ``lower_<mức>``, ``upper_<mức>`` cho mỗi mức tin cậy (ví dụ ``lower_80``, ``upper_80``).
    """
    parts = []
    for target, target_ratios in ratios.groupby("target", sort=False):
        frame = pd.DataFrame(
            {
                "Date": submission["Date"].to_numpy(),
                "target": target,
                "forecast": submission[target].to_numpy(),
            }
        )
        for row in target_ratios.itertuples():
            suffix = level_suffix(row.level)
            frame[f"lower_{suffix}"] = frame["forecast"] * row.lower_ratio
            frame[f"upper_{suffix}"] = frame["forecast"] * row.upper_ratio
        parts.append(frame)
    return pd.concat(parts, ignore_index=True)
