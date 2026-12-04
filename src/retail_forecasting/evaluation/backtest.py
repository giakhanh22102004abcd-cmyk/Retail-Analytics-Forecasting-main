"""Backtest theo thời gian — mô phỏng đúng điều kiện triển khai.

Mỗi fold huấn luyện trên quá khứ và dự báo một khoảng tương lai liền kề; tuyệt đối không chia
ngẫu nhiên. Trên mỗi fold có ba thứ được chấm điểm:

1. **Baseline** "cùng ngày năm trước" — mốc mà mọi mô hình phải vượt qua.
2. **Ba mô hình nền** — Ridge, LightGBM, hồi quy mùa vụ–lịch.
3. **Ensemble** — trộn ba mô hình nền rồi hiệu chỉnh mức.

Cấu hình ensemble (trọng số + hệ số hiệu chỉnh) được chọn theo ``blend_selection``:

``"all_folds"`` (mặc định)
    Cấu hình dùng cho dự báo cuối được chọn trên dự báo out-of-fold của **mọi fold gộp lại**.
    Khi chấm ensemble trên một fold, cấu hình được chọn lại chỉ từ **các fold còn lại**
    (leave-one-fold-out), nên điểm ensemble của fold nào cũng là điểm ngoài mẫu đối với trọng số.
``"primary_fold"``
    Cách làm của phiên bản đầu: chọn trên fold đầu tiên rồi áp nguyên trạng cho mọi fold. Điểm
    ensemble trên fold đó là *in-sample* (lạc quan). Giữ lại để tái lập tệp dự báo gốc.
"""

from __future__ import annotations

from collections.abc import Iterable, Sequence
from dataclasses import dataclass

import numpy as np
import pandas as pd

from retail_forecasting.config import DEFAULT_FOLDS, MODEL_SETTINGS, RANDOM_STATE, TARGETS, Fold
from retail_forecasting.ensemble import (
    BlendConfig,
    apply_blend,
    median_ratio_calibration,
    optimize_blend,
)
from retail_forecasting.evaluation.metrics import metric_row
from retail_forecasting.features import build_features
from retail_forecasting.models import (
    BASELINE_NAME,
    MODEL_NAMES,
    fit_model,
    make_models,
    sample_weights,
    seasonal_naive,
)

ENSEMBLE_NAME = "ensemble_calibrated"

#: Các cách chọn cấu hình ensemble được hỗ trợ.
BLEND_SELECTIONS: tuple[str, ...] = ("all_folds", "primary_fold")

#: Nhãn của cấu hình dùng cho dự báo cuối trong bảng ``blend_by_fold``.
FINAL_CONFIG_LABEL = "forecast"

SKILL_COLUMN = "skill_vs_naive_pct"


@dataclass(frozen=True)
class BacktestResult:
    """Kết quả backtest.

    Attributes
    ----------
    metrics:
        Một dòng cho mỗi (fold, target, model) với MAE, RMSE, R² và ``skill_vs_naive_pct`` —
        phần trăm MAE giảm được so với baseline "cùng ngày năm trước" (âm nghĩa là thua baseline).
    blend_config:
        Một dòng cho mỗi target: trọng số ba mô hình và hệ số hiệu chỉnh dùng cho dự báo cuối.
    blend_by_fold:
        Cấu hình ensemble đã dùng để chấm từng fold, kèm các fold nó được chọn trên đó và cờ
        ``out_of_sample``; dòng ``applied_to = "forecast"`` là cấu hình của dự báo cuối.
    oof:
        Dự báo out-of-fold theo ngày của baseline, từng mô hình và ensemble, kèm giá trị thực.
    selection:
        Cách chọn cấu hình ensemble đã dùng (``"all_folds"`` hoặc ``"primary_fold"``).
    """

    metrics: pd.DataFrame
    blend_config: pd.DataFrame
    blend_by_fold: pd.DataFrame
    oof: pd.DataFrame
    selection: str

    def blend_for(self, target: str) -> BlendConfig:
        row = self.blend_config[self.blend_config["target"] == target].iloc[0]
        return BlendConfig.from_row(row.to_dict())


def _predict_fold(
    sales: pd.DataFrame, features: pd.DataFrame, fold: Fold, random_state: int
) -> tuple[list[dict], list[pd.DataFrame]]:
    """Chấm baseline và ba mô hình trên một fold; trả về (thước đo, dự báo out-of-fold)."""
    train_mask = sales["Date"] <= fold.train_end
    valid_mask = sales["Date"].between(fold.valid_start, fold.valid_end)
    x_train, x_valid = features.loc[train_mask], features.loc[valid_mask]
    weights = sample_weights(sales.loc[train_mask, "Date"])
    valid_dates = sales.loc[valid_mask, "Date"]

    records: list[dict] = []
    parts: list[pd.DataFrame] = []
    for target in TARGETS:
        actual = sales.loc[valid_mask, target].to_numpy()
        predictions: dict[str, np.ndarray] = {
            BASELINE_NAME: seasonal_naive(sales.loc[train_mask], valid_dates, target)
        }
        records.append(
            metric_row(actual, predictions[BASELINE_NAME], target, fold.name, BASELINE_NAME)
        )
        y_log = np.log(sales.loc[train_mask, target].to_numpy())
        for name, model in make_models(random_state).items():
            fitted = fit_model(model, x_train, y_log, weights)
            predictions[name] = np.exp(fitted.predict(x_valid))
            records.append(metric_row(actual, predictions[name], target, fold.name, name))
        parts.append(
            pd.DataFrame(
                {
                    "Date": valid_dates.to_numpy(),
                    "fold": fold.name,
                    "target": target,
                    "actual": actual,
                    **predictions,
                }
            )
        )
    return records, parts


def tune_blend(oof: pd.DataFrame, fold_names: Sequence[str]) -> list[BlendConfig]:
    """Chọn trọng số và hệ số hiệu chỉnh cho từng target trên các fold đã cho (gộp lại)."""
    configs: list[BlendConfig] = []
    for target in TARGETS:
        rows = oof[(oof["target"] == target) & oof["fold"].isin(fold_names)]
        actual = rows["actual"].to_numpy()
        matrix = rows[list(MODEL_NAMES)].to_numpy()
        weights = optimize_blend(actual, matrix)
        calibration = median_ratio_calibration(actual, matrix @ weights)
        configs.append(
            BlendConfig(target, dict(zip(MODEL_NAMES, map(float, weights))), calibration)
        )
    return configs


def apply_configs(oof: pd.DataFrame, configs: Iterable[BlendConfig]) -> pd.Series:
    """Trộn các dự báo thành phần trong ``oof`` theo cấu hình của từng target.

    Trả về một Series cùng chỉ mục với ``oof``; dòng của target không có cấu hình mang ``NaN``.
    """
    blended = pd.Series(np.nan, index=oof.index, name=ENSEMBLE_NAME)
    for config in configs:
        mask = oof["target"] == config.target
        weights = np.array([config.weights[name] for name in MODEL_NAMES])
        blended.loc[mask] = apply_blend(
            oof.loc[mask, list(MODEL_NAMES)].to_numpy(), weights, config.calibration
        )
    return blended


def _selection_plan(
    fold_names: Sequence[str], selection: str
) -> tuple[dict[str, tuple[str, ...]], tuple[str, ...]]:
    """Trả về (fold đang chấm → các fold dùng để chọn cấu hình cho nó, các fold của cấu hình cuối).

    Với ``"all_folds"`` và chỉ một fold, không còn fold nào khác để chọn cấu hình nên fold đó
    buộc phải tự chấm mình (in-sample) — bảng ``blend_by_fold`` ghi rõ điều này.
    """
    if selection not in BLEND_SELECTIONS:
        raise ValueError(
            f"blend_selection phải là một trong {BLEND_SELECTIONS}, nhận được {selection!r}."
        )
    if selection == "primary_fold" or len(fold_names) == 1:
        primary = (fold_names[0],)
        return {name: primary for name in fold_names}, primary
    held_out = {
        name: tuple(other for other in fold_names if other != name) for name in fold_names
    }
    return held_out, tuple(fold_names)


def _add_skill(metrics: pd.DataFrame) -> pd.DataFrame:
    """Thêm cột skill: phần trăm MAE giảm được so với baseline trên cùng (fold, target)."""
    naive = metrics[metrics["model"] == BASELINE_NAME].set_index(["fold", "target"])["MAE"]
    keys = pd.MultiIndex.from_frame(metrics[["fold", "target"]])
    metrics[SKILL_COLUMN] = (1 - metrics["MAE"].to_numpy() / naive.reindex(keys).to_numpy()) * 100
    return metrics


def backtest(
    sales: pd.DataFrame,
    folds: tuple[Fold, ...] = DEFAULT_FOLDS,
    random_state: int = RANDOM_STATE,
    blend_selection: str = MODEL_SETTINGS.blend_selection,
) -> BacktestResult:
    """Chạy backtest nhiều fold, chọn cấu hình ensemble và chấm điểm ensemble trên mọi fold.

    Cột ``out_of_sample`` của ``blend_by_fold`` cho biết điểm ensemble của một fold có đáng tin
    hay không: ``True`` nghĩa là cấu hình được chọn mà không nhìn vào fold đó.
    """
    fold_names = [fold.name for fold in folds]
    scoring_plan, final_folds = _selection_plan(fold_names, blend_selection)

    features = build_features(sales["Date"])
    records: list[dict] = []
    oof_parts: list[pd.DataFrame] = []
    for fold in folds:
        fold_records, fold_parts = _predict_fold(sales, features, fold, random_state)
        records.extend(fold_records)
        oof_parts.extend(fold_parts)
    oof = pd.concat(oof_parts, ignore_index=True)

    ensemble = pd.Series(np.nan, index=oof.index, name=ENSEMBLE_NAME)
    blend_rows: list[dict] = []
    for fold_name, tuned_on in scoring_plan.items():
        configs = tune_blend(oof, tuned_on)
        fold_rows = oof[oof["fold"] == fold_name]
        blended = apply_configs(fold_rows, configs)
        ensemble.loc[fold_rows.index] = blended
        for config in configs:
            mask = fold_rows["target"] == config.target
            records.append(
                metric_row(
                    fold_rows.loc[mask, "actual"].to_numpy(),
                    blended[mask].to_numpy(),
                    config.target,
                    fold_name,
                    ENSEMBLE_NAME,
                )
            )
            blend_rows.append(
                {
                    "applied_to": fold_name,
                    "tuned_on": "+".join(tuned_on),
                    "out_of_sample": fold_name not in tuned_on,
                    **config.as_row(),
                }
            )
    oof[ENSEMBLE_NAME] = ensemble

    final_configs = tune_blend(oof, final_folds)
    blend_rows.extend(
        {
            "applied_to": FINAL_CONFIG_LABEL,
            "tuned_on": "+".join(final_folds),
            "out_of_sample": True,
            **config.as_row(),
        }
        for config in final_configs
    )

    return BacktestResult(
        metrics=_add_skill(pd.DataFrame(records)),
        blend_config=pd.DataFrame([config.as_row() for config in final_configs]),
        blend_by_fold=pd.DataFrame(blend_rows),
        oof=oof,
        selection=blend_selection,
    )
