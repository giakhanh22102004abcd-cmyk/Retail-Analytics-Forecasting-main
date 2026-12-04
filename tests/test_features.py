"""Đặc trưng lịch: xác định hoàn toàn bởi ngày tháng, không rò rỉ, không giá trị thiếu."""

from __future__ import annotations

import numpy as np
import pandas as pd

from retail_forecasting.config import TET_DATES, TET_FAR_VALUE
from retail_forecasting.features import FEATURE_GROUPS, build_features, feature_group
from retail_forecasting.features.calendar import tet_days_diff

HISTORY = pd.date_range("2012-07-04", "2022-12-31", freq="D")
FUTURE = pd.date_range("2023-01-01", "2024-07-01", freq="D")


def at(features: pd.DataFrame, dates: pd.DatetimeIndex, day: str) -> pd.Series:
    return features.iloc[dates.get_loc(pd.Timestamp(day))]


def test_feature_matrix_shape_and_completeness():
    features = build_features(HISTORY)
    assert features.shape == (len(HISTORY), 80)
    assert not features.isna().any().any()
    assert all(dtype == float for dtype in features.dtypes)


def test_future_dates_use_the_same_columns():
    assert build_features(FUTURE).columns.tolist() == build_features(HISTORY).columns.tolist()


def test_features_depend_only_on_the_date():
    """Một ngày nhận cùng đặc trưng dù nằm trong dãy nào — điều kiện để không rò rỉ tương lai."""
    whole = build_features(HISTORY)
    window = HISTORY[1000:1100]
    alone = build_features(window)
    # ``is_odd_year``, ``t_years``… đều tính từ chính ngày đó nên phải trùng khít.
    pd.testing.assert_frame_equal(
        alone.reset_index(drop=True), whole.iloc[1000:1100].reset_index(drop=True)
    )


def test_input_order_is_preserved():
    shuffled = HISTORY[:30][::-1]
    features = build_features(shuffled)
    assert features["day"].tolist() == [date.day for date in shuffled]


def test_tet_features():
    features = build_features(FUTURE)
    tet_2023 = TET_DATES[2023]
    assert at(features, FUTURE, tet_2023)["tet_on"] == 1
    assert at(features, FUTURE, tet_2023)["tet_days_diff"] == 0
    assert at(features, FUTURE, "2023-01-21")["tet_days_diff"] == -1
    assert at(features, FUTURE, "2023-01-21")["tet_before_7"] == 1
    assert at(features, FUTURE, "2023-01-25")["tet_after_7"] == 1
    # Giữa năm: xa Tết → giá trị "ngoài mùa".
    assert at(features, FUTURE, "2023-07-15")["tet_days_diff"] == TET_FAR_VALUE
    assert at(features, FUTURE, "2023-07-15")["tet_in_14"] == 0


def test_tet_days_diff_picks_the_nearest_tet():
    diff = tet_days_diff(pd.Series(pd.to_datetime(["2022-01-31", "2022-02-01", "2022-02-02"])))
    assert diff.tolist() == [-1, 0, 1]


def test_annual_promo_window():
    features = build_features(HISTORY)
    for year in (2015, 2020, 2022):
        first_day = at(features, HISTORY, f"{year}-03-18")
        assert first_day["promo_spring_sale"] == 1
        assert first_day["promo_spring_sale_since"] == 0
        assert first_day["promo_spring_sale_until"] == 30
        assert first_day["promo_spring_sale_discount"] == 12.0
        assert at(features, HISTORY, f"{year}-03-17")["promo_spring_sale"] == 0
        assert at(features, HISTORY, f"{year}-04-18")["promo_spring_sale"] == 0


def test_odd_year_promo_only_runs_in_odd_years():
    features = build_features(HISTORY)
    assert at(features, HISTORY, "2021-08-10")["promo_urban_blowout"] == 1
    assert at(features, HISTORY, "2022-08-10")["promo_urban_blowout"] == 0
    assert at(features, HISTORY, "2021-08-10")["is_odd_year"] == 1
    assert at(features, HISTORY, "2022-08-10")["is_odd_year"] == 0


def test_promo_window_can_cross_the_new_year():
    """Year-End Sale bắt đầu 18/11 và kéo dài 46 ngày nên còn hiệu lực đầu tháng 1."""
    features = build_features(HISTORY)
    assert at(features, HISTORY, "2021-12-31")["promo_year_end"] == 1
    assert at(features, HISTORY, "2022-01-02")["promo_year_end"] == 1
    assert at(features, HISTORY, "2022-01-03")["promo_year_end"] == 0


def test_fixed_holidays():
    features = build_features(HISTORY)
    assert at(features, HISTORY, "2020-09-02")["holiday_national_day"] == 1
    assert at(features, HISTORY, "2020-09-03")["holiday_national_day"] == 0
    assert at(features, HISTORY, "2020-11-11")["holiday_double_11"] == 1


def test_every_feature_belongs_to_a_known_group():
    features = build_features(HISTORY[:400])
    groups = {feature_group(column) for column in features.columns}
    assert groups <= set(FEATURE_GROUPS)
    # Mọi nhóm nghiệp vụ đều có ít nhất một đặc trưng.
    assert groups == set(FEATURE_GROUPS)


def test_fourier_terms_are_bounded():
    features = build_features(HISTORY)
    fourier = features.filter(regex=r"^(sin|cos)_")
    assert fourier.shape[1] > 0
    assert np.all(np.abs(fourier.to_numpy()) <= 1 + 1e-12)
