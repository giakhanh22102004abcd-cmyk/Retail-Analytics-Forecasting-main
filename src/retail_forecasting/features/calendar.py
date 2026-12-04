"""Đặc trưng thuần lịch (calendar-only) — không lag, không rò rỉ mục tiêu.

Với horizon 548 ngày, giá trị ``Revenue``/``COGS`` của "hôm qua" trong tương lai là không biết,
nên mọi đặc trưng ở đây đều tính được trực tiếp từ cột ``Date``. Nhờ vậy ma trận đặc trưng của
train, validation và giai đoạn dự báo được tạo bởi cùng một hàm, cùng một thứ tự cột.

Sáu nhóm đặc trưng, theo đúng thứ tự xuất hiện trong ma trận:

1. vị trí trong lịch (năm, tháng, ngày, thứ, quý, đầu/cuối tháng);
2. xu hướng và regime kinh doanh (trước 2019, 2019, từ 2020), cờ năm chẵn/lẻ;
3. Fourier theo năm, tuần và tháng;
4. ngày lễ cố định và Black Friday;
5. khoảng cách tới Tết Âm lịch;
6. cửa sổ khuyến mãi lặp lại hằng năm.
"""

from __future__ import annotations

from typing import Iterable

import numpy as np
import pandas as pd

from retail_forecasting.config import (
    FIXED_HOLIDAYS,
    PROMO_SCHEDULE,
    TET_DATES,
    TET_FAR_VALUE,
    TET_WINDOW_DAYS,
    TREND_ANCHOR,
    PromoWindow,
)

_TAU = 2 * np.pi

#: Nhóm nghiệp vụ dùng khi giải thích mô hình (thứ tự là thứ tự ưu tiên khi so khớp).
FEATURE_GROUPS: tuple[str, ...] = (
    "Annual seasonality",
    "Weekly pattern",
    "Intra-month",
    "Tet",
    "Holidays",
    "Promotions",
    "Trend & regime",
    "Year parity",
    "Basic calendar",
)


def _add_calendar_position(feat: pd.DataFrame, d: pd.Series) -> None:
    feat["year"] = d.dt.year
    feat["month"] = d.dt.month
    feat["day"] = d.dt.day
    feat["dow"] = d.dt.day_of_week
    feat["doy"] = d.dt.day_of_year
    feat["quarter"] = d.dt.quarter
    feat["is_weekend"] = (feat["dow"] >= 5).astype("int8")
    feat["days_to_eom"] = d.dt.days_in_month - feat["day"]
    feat["days_from_som"] = feat["day"] - 1
    feat["days_in_month"] = d.dt.days_in_month

    # Doanh thu tăng vọt ở 1–3 ngày đầu và cuối tháng → cờ riêng cho từng độ rộng.
    for k in (1, 2, 3):
        feat[f"is_first_{k}"] = (feat["days_from_som"] < k).astype("int8")
        feat[f"is_last_{k}"] = (feat["days_to_eom"] < k).astype("int8")


def _add_trend_and_regime(feat: pd.DataFrame, d: pd.Series) -> None:
    feat["t_years"] = (d - pd.Timestamp(TREND_ANCHOR)).dt.days / 365.25
    feat["regime_pre2019"] = (feat["year"] <= 2018).astype("int8")
    feat["regime_2019"] = (feat["year"] == 2019).astype("int8")
    feat["regime_post2019"] = (feat["year"] >= 2020).astype("int8")
    # Hai chiến dịch (Urban Blowout, Rural Special) chỉ chạy vào năm lẻ.
    feat["is_odd_year"] = (feat["year"] % 2).astype("int8")


def _add_fourier(feat: pd.DataFrame) -> None:
    for k in range(1, 6):
        feat[f"sin_year_{k}"] = np.sin(_TAU * k * feat["doy"] / 365.25)
        feat[f"cos_year_{k}"] = np.cos(_TAU * k * feat["doy"] / 365.25)
    for k in (1, 2):
        feat[f"sin_week_{k}"] = np.sin(_TAU * k * feat["dow"] / 7)
        feat[f"cos_week_{k}"] = np.cos(_TAU * k * feat["dow"] / 7)
        # Vị trí trong tháng chuẩn hoá theo số ngày thực của tháng (28–31).
        feat[f"sin_month_{k}"] = np.sin(_TAU * k * (feat["day"] - 1) / feat["days_in_month"])
        feat[f"cos_month_{k}"] = np.cos(_TAU * k * (feat["day"] - 1) / feat["days_in_month"])


def _add_holidays(feat: pd.DataFrame) -> None:
    for name, (month, day) in FIXED_HOLIDAYS.items():
        feat[f"holiday_{name}"] = ((feat["month"] == month) & (feat["day"] == day)).astype("int8")
    # Thứ Sáu cuối cùng của tháng 11 (tháng 11 có 30 ngày nên rơi vào ngày 24–30).
    feat["holiday_black_friday"] = (
        (feat["month"] == 11) & (feat["dow"] == 4) & (feat["day"] >= 24)
    ).astype("int8")


def tet_days_diff(dates: pd.Series) -> np.ndarray:
    """Số ngày có dấu tính từ mồng 1 Tết gần nhất (âm = trước Tết).

    Ngày cách Tết hơn ``TET_WINDOW_DAYS`` nhận giá trị ``TET_FAR_VALUE`` để mô hình cây
    tách riêng "ngoài mùa Tết" bằng một ngưỡng duy nhất.
    """
    tet = pd.to_datetime(sorted(TET_DATES.values())).to_numpy()
    days = pd.to_datetime(dates).to_numpy()
    diff = (days[:, None] - tet[None, :]).astype("timedelta64[D]").astype(int)
    nearest = diff[np.arange(len(days)), np.abs(diff).argmin(axis=1)]
    return np.where(np.abs(nearest) <= TET_WINDOW_DAYS, nearest, TET_FAR_VALUE)


def _add_tet(feat: pd.DataFrame, d: pd.Series) -> None:
    feat["tet_days_diff"] = tet_days_diff(d)
    feat["tet_in_7"] = (feat["tet_days_diff"].abs() <= 7).astype("int8")
    feat["tet_in_14"] = (feat["tet_days_diff"].abs() <= 14).astype("int8")
    feat["tet_before_7"] = feat["tet_days_diff"].between(-7, -1).astype("int8")
    feat["tet_after_7"] = feat["tet_days_diff"].between(1, 7).astype("int8")
    feat["tet_on"] = (feat["tet_days_diff"] == 0).astype("int8")


def _add_promo_window(feat: pd.DataFrame, d: pd.Series, promo: PromoWindow) -> None:
    active = np.zeros(len(d), dtype=np.int8)
    since = np.full(len(d), -1, dtype=np.int16)
    until = np.full(len(d), -1, dtype=np.int16)
    # Mở rộng ±1 năm để bắt chiến dịch vắt qua năm (ví dụ Year-End Sale kéo sang tháng 1).
    for year in range(int(feat["year"].min()) - 1, int(feat["year"].max()) + 2):
        if promo.recurrence == "odd" and year % 2 == 0:
            continue
        start = pd.Timestamp(year, promo.start_month, promo.start_day)
        end = start + pd.Timedelta(days=promo.duration_days - 1)
        mask = ((d >= start) & (d <= end)).to_numpy()
        active[mask] = 1
        since[mask] = (d[mask] - start).dt.days
        until[mask] = (end - d[mask]).dt.days
    feat[f"promo_{promo.name}"] = active
    feat[f"promo_{promo.name}_since"] = since
    feat[f"promo_{promo.name}_until"] = until
    feat[f"promo_{promo.name}_discount"] = active * promo.discount


def build_features(dates: Iterable[pd.Timestamp]) -> pd.DataFrame:
    """Tạo ma trận đặc trưng lịch cho một dãy ngày bất kỳ (quá khứ hoặc tương lai).

    Parameters
    ----------
    dates:
        Dãy ngày cần tạo đặc trưng; thứ tự được giữ nguyên.

    Returns
    -------
    pandas.DataFrame
        Ma trận ``float`` với chỉ số 0..n-1, không chứa giá trị thiếu.
    """
    d = pd.Series(pd.to_datetime(list(dates)), name="Date")
    feat = pd.DataFrame(index=np.arange(len(d)))

    _add_calendar_position(feat, d)
    _add_trend_and_regime(feat, d)
    _add_fourier(feat)
    _add_holidays(feat)
    _add_tet(feat, d)
    for promo in PROMO_SCHEDULE:
        _add_promo_window(feat, d, promo)

    return feat.astype(float)


def feature_group(column: str) -> str:
    """Ánh xạ tên đặc trưng sang nhóm nghiệp vụ để tổng hợp độ quan trọng."""
    if column.startswith(("sin_year", "cos_year")):
        return "Annual seasonality"
    if column.startswith(("sin_week", "cos_week")) or column in {"dow", "is_weekend"}:
        return "Weekly pattern"
    if column.startswith(("sin_month", "cos_month", "is_first", "is_last")) or column in {
        "day",
        "days_to_eom",
        "days_from_som",
        "days_in_month",
    }:
        return "Intra-month"
    if column.startswith("tet_"):
        return "Tet"
    if column.startswith("holiday_"):
        return "Holidays"
    if column.startswith("promo_"):
        return "Promotions"
    if column in {"t_years", "year"} or column.startswith("regime_"):
        return "Trend & regime"
    if column == "is_odd_year":
        return "Year parity"
    return "Basic calendar"
