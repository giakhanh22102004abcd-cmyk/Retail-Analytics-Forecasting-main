"""Mô hình, backtest và dự báo cuối — chạy trên chuỗi tổng hợp nhỏ để giữ test nhanh."""

from __future__ import annotations

import numpy as np
import pandas as pd
import pytest

from retail_forecasting.config import TARGETS, Fold
from retail_forecasting.data import validate_submission
from retail_forecasting.evaluation import (
    ENSEMBLE_NAME,
    FINAL_CONFIG_LABEL,
    SKILL_COLUMN,
    backtest,
    forecast_intervals,
    interval_coverage,
    interval_ratios,
    ratio_quantiles,
    tune_blend,
)
from retail_forecasting.evaluation.metrics import regression_metrics
from retail_forecasting.features import build_features
from retail_forecasting.forecasting import fit_predict_submission
from retail_forecasting.models import BASELINE_NAME, MODEL_NAMES, make_models, seasonal_naive
from retail_forecasting.models.factory import fit_model, sample_weights
from retail_forecasting.models.seasonal import SeasonalCalendarRegressor

FOLDS = (
    Fold("primary", "2021-12-31", "2022-01-01", "2022-12-31"),
    Fold("stability", "2020-12-31", "2021-01-01", "2021-12-31"),
)


@pytest.fixture(scope="module")
def backtest_result(sales_history):
    return backtest(sales_history, folds=FOLDS)


def test_regression_metrics_on_a_known_case():
    metrics = regression_metrics(np.array([1.0, 2.0, 3.0]), np.array([1.0, 2.0, 6.0]))
    assert metrics["MAE"] == pytest.approx(1.0)
    assert metrics["RMSE"] == pytest.approx(3 ** 0.5)
    assert metrics["R2"] == pytest.approx(1 - 9 / 2)


def test_sample_weights_follow_the_business_eras():
    dates = pd.Series(pd.to_datetime(["2013-06-01", "2016-06-01", "2019-06-01", "2021-06-01"]))
    assert sample_weights(dates).tolist() == [1.0, 1.35, 0.65, 1.75]


def test_model_factory_order_matches_the_weights_file():
    assert tuple(make_models()) == MODEL_NAMES == ("ridge", "lightgbm", "seasonal")


def test_seasonal_model_ignores_trend_features(sales):
    features = build_features(sales["Date"])
    model = SeasonalCalendarRegressor(alpha=8.0).fit(features, np.log(sales["Revenue"].to_numpy()))
    assert not {"year", "t_years"} & set(model.columns_)
    assert not any(column.startswith("regime") for column in model.columns_)
    assert model.predict(features).shape == (len(sales),)


def test_fit_model_leaves_the_template_model_unfitted(sales):
    features = build_features(sales["Date"])
    template_model = make_models()["ridge"]
    fitted = fit_model(
        template_model, features, np.log(sales["Revenue"].to_numpy()), np.ones(len(sales))
    )
    assert fitted is not template_model
    assert not hasattr(template_model[-1], "coef_")
    assert np.isfinite(fitted.predict(features)).all()


def _daily_history(start: str, end: str) -> pd.DataFrame:
    """Chuỗi mà giá trị mã hoá chính ngày của nó (yyyymmdd) — dễ kiểm tra baseline lấy ngày nào."""
    dates = pd.date_range(start, end, freq="D")
    code = (dates.year * 10_000 + dates.month * 100 + dates.day).astype(float)
    return pd.DataFrame({"Date": dates, "Revenue": code, "COGS": code})


def test_seasonal_naive_repeats_the_same_calendar_date_of_the_latest_known_year():
    history = _daily_history("2020-01-01", "2021-12-31")
    dates = pd.Series(pd.to_datetime(["2022-01-01", "2022-07-15", "2022-12-31"]))
    assert seasonal_naive(history, dates, "Revenue").tolist() == [20210101, 20210715, 20211231]


def test_seasonal_naive_steps_back_another_year_beyond_a_12_month_horizon():
    history = _daily_history("2020-01-01", "2021-12-31")
    dates = pd.Series(pd.to_datetime(["2022-12-31", "2023-01-01", "2023-06-30"]))
    # 2023 chưa có "năm trước" trong lịch sử (2022 là tương lai) → dùng 2021.
    assert seasonal_naive(history, dates, "COGS").tolist() == [20211231, 20210101, 20210630]


def test_seasonal_naive_maps_leap_day_to_28_february():
    history = _daily_history("2022-01-01", "2023-12-31")
    leap_day = pd.Series(pd.to_datetime(["2024-02-29"]))
    assert seasonal_naive(history, leap_day, "Revenue").tolist() == [20230228]


def test_seasonal_naive_refuses_to_peek_or_to_guess():
    history = _daily_history("2021-07-01", "2021-12-31")
    with pytest.raises(ValueError, match="sau ngày cuối"):
        seasonal_naive(history, pd.Series(pd.to_datetime(["2021-12-31"])), "Revenue")
    with pytest.raises(ValueError, match="không đủ dài"):
        seasonal_naive(history, pd.Series(pd.to_datetime(["2022-03-01"])), "Revenue")


def test_backtest_scores_every_fold_target_and_model(backtest_result):
    metrics = backtest_result.metrics
    expected_rows = len(FOLDS) * len(TARGETS) * (len(MODEL_NAMES) + 2)
    assert len(metrics) == expected_rows
    assert not metrics.duplicated(["fold", "target", "model"]).any()
    assert set(metrics["model"]) == {BASELINE_NAME, *MODEL_NAMES, ENSEMBLE_NAME}
    assert (metrics["MAE"] > 0).all()
    assert (metrics["RMSE"] >= metrics["MAE"]).all()


def test_skill_is_the_mae_reduction_against_the_naive_baseline(backtest_result):
    metrics = backtest_result.metrics.set_index(["fold", "target", "model"])
    assert (metrics.xs(BASELINE_NAME, level="model")[SKILL_COLUMN] == 0).all()
    ensemble = metrics.loc[("primary", "Revenue", ENSEMBLE_NAME)]
    naive = metrics.loc[("primary", "Revenue", BASELINE_NAME)]
    assert ensemble[SKILL_COLUMN] == pytest.approx((1 - ensemble["MAE"] / naive["MAE"]) * 100)
    # Chuỗi tổng hợp có mùa vụ trơn + nhiễu độc lập: mô hình phải thắng "cùng ngày năm trước".
    assert (metrics.xs(ENSEMBLE_NAME, level="model")[SKILL_COLUMN] > 0).all()


def test_ensemble_scores_are_leave_one_fold_out(backtest_result):
    """Không fold nào được chấm bằng cấu hình ensemble đã nhìn thấy chính nó."""
    by_fold = backtest_result.blend_by_fold
    scored = by_fold[by_fold["applied_to"] != FINAL_CONFIG_LABEL]
    assert backtest_result.selection == "all_folds"
    assert scored["out_of_sample"].all()
    assert set(scored.loc[scored["applied_to"] == "primary", "tuned_on"]) == {"stability"}
    assert set(scored.loc[scored["applied_to"] == "stability", "tuned_on"]) == {"primary"}

    final = by_fold[by_fold["applied_to"] == FINAL_CONFIG_LABEL]
    assert set(final["tuned_on"]) == {"primary+stability"}
    columns = ["target", *MODEL_NAMES, "calibration"]
    pd.testing.assert_frame_equal(
        final[columns].reset_index(drop=True), backtest_result.blend_config[columns]
    )


def test_primary_fold_selection_keeps_the_original_procedure(sales_history, backtest_result):
    legacy = backtest(sales_history, folds=FOLDS, blend_selection="primary_fold")
    assert set(legacy.blend_by_fold["tuned_on"]) == {"primary"}
    scored = legacy.blend_by_fold.set_index(["applied_to", "target"])["out_of_sample"]
    assert not scored.loc[("primary", "Revenue")]  # fold chính tự chấm mình: in-sample
    assert scored.loc[("stability", "Revenue")]
    expected = pd.DataFrame([config.as_row() for config in tune_blend(legacy.oof, ["primary"])])
    pd.testing.assert_frame_equal(legacy.blend_config, expected)
    # Mô hình nền không phụ thuộc cách chọn ensemble.
    pd.testing.assert_frame_equal(
        legacy.oof[[BASELINE_NAME, *MODEL_NAMES]], backtest_result.oof[[BASELINE_NAME, *MODEL_NAMES]]
    )


def test_unknown_blend_selection_is_rejected(sales_history):
    with pytest.raises(ValueError, match="blend_selection"):
        backtest(sales_history, folds=FOLDS, blend_selection="best_fold")


def test_backtest_predictions_stay_inside_the_validation_window(backtest_result):
    """Không rò rỉ: mỗi fold chỉ chấm trên những ngày sau mốc kết thúc huấn luyện."""
    oof = backtest_result.oof
    for fold in FOLDS:
        dates = pd.to_datetime(oof.loc[oof["fold"] == fold.name, "Date"])
        assert dates.min() == pd.Timestamp(fold.valid_start)
        assert dates.max() == pd.Timestamp(fold.valid_end)
        assert dates.min() > pd.Timestamp(fold.train_end)
    assert oof[[BASELINE_NAME, *MODEL_NAMES, ENSEMBLE_NAME]].notna().all().all()


def test_blend_weights_form_a_valid_configuration(backtest_result):
    config = backtest_result.blend_config.set_index("target")
    assert set(config.index) == set(TARGETS)
    weights = config[list(MODEL_NAMES)]
    assert (weights >= 0).all().all()
    np.testing.assert_allclose(weights.sum(axis=1), 1.0)
    assert config["calibration"].between(0.80, 1.25).all()
    assert backtest_result.blend_for("Revenue").weights.keys() == set(MODEL_NAMES)


def test_models_learn_the_seasonal_signal(backtest_result):
    """Trên chuỗi tổng hợp có mùa vụ rõ, ensemble phải giải thích phần lớn phương sai."""
    metrics = backtest_result.metrics.set_index(["fold", "target", "model"])
    assert metrics.loc[("primary", "Revenue", ENSEMBLE_NAME), "R2"] > 0.7


def test_final_forecast_is_a_valid_submission(sales, template, backtest_result):
    result = fit_predict_submission(sales, template, backtest_result.blend_config)
    validate_submission(result.submission, template)
    assert (result.submission[list(TARGETS)] > 0).all().all()
    assert len(result.components) == len(template) * len(TARGETS) * len(MODEL_NAMES)
    assert set(result.fitted_models) == set(TARGETS)
    assert result.test_features.shape == (len(template), 80)


def test_final_forecast_is_reproducible(sales, template, backtest_result):
    first = fit_predict_submission(sales, template, backtest_result.blend_config).submission
    second = fit_predict_submission(sales, template, backtest_result.blend_config).submission
    pd.testing.assert_frame_equal(first, second)


def test_ratio_quantiles_on_a_known_distribution():
    predicted = np.full(101, 100.0)
    actual = np.linspace(50, 150, 101)  # tỷ số trải đều từ 0,5 đến 1,5
    assert ratio_quantiles(actual, predicted, 0.80) == pytest.approx((0.6, 1.4))
    assert ratio_quantiles(actual, predicted, 0.95) == pytest.approx((0.525, 1.475))
    with pytest.raises(ValueError):
        ratio_quantiles(actual, predicted, 1.0)


def test_interval_ratios_widen_with_the_confidence_level(backtest_result):
    ratios = interval_ratios(backtest_result.oof, backtest_result.blend_config, levels=(0.8, 0.95))
    assert len(ratios) == len(TARGETS) * 2
    assert (ratios["lower_ratio"] < 1).all() and (ratios["upper_ratio"] > 1).all()
    for _, part in ratios.groupby("target"):
        narrow, wide = part.sort_values("level").itertuples()
        assert wide.lower_ratio < narrow.lower_ratio < narrow.upper_ratio < wide.upper_ratio


def test_interval_coverage_is_measured_on_the_held_out_fold(backtest_result):
    coverage = interval_coverage(backtest_result.oof, levels=(0.8, 0.95))
    assert len(coverage) == len(FOLDS) * len(TARGETS) * 2
    assert coverage["out_of_sample"].all()
    assert (coverage["fold"] != coverage["calibrated_on"]).all()
    assert (coverage["n_days"] == 365).all()
    # Nhiễu của chuỗi tổng hợp ổn định qua các năm nên độ phủ đo được phải gần mức danh nghĩa.
    for row in coverage.itertuples():
        assert row.coverage_pct == pytest.approx(row.level * 100, abs=8)


def test_forecast_intervals_bracket_the_point_forecast(sales, template, backtest_result):
    submission = fit_predict_submission(sales, template, backtest_result.blend_config).submission
    ratios = interval_ratios(backtest_result.oof, backtest_result.blend_config)
    intervals = forecast_intervals(submission, ratios)
    assert list(intervals.columns) == [
        "Date", "target", "forecast", "lower_80", "upper_80", "lower_95", "upper_95",
    ]
    assert len(intervals) == len(template) * len(TARGETS)
    ordered = intervals[["lower_95", "lower_80", "forecast", "upper_80", "upper_95"]].to_numpy()
    assert (np.diff(ordered, axis=1) > 0).all()
    revenue = intervals.loc[intervals["target"] == "Revenue", "forecast"].to_numpy()
    np.testing.assert_allclose(revenue, submission["Revenue"].to_numpy())
