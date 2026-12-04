"""Góc nhìn 1 — Doanh thu & lợi nhuận: "10 năm kinh doanh ra sao? Lợi nhuận có bền vững?"."""

from __future__ import annotations

import numpy as np
import pandas as pd


def daily_sales(sales: pd.DataFrame) -> pd.DataFrame:
    """Chuỗi ngày kèm lợi nhuận gộp, biên lợi nhuận, trung bình trượt và tăng trưởng YoY."""
    daily = sales.rename(columns={"Date": "date", "Revenue": "revenue", "COGS": "cogs"}).copy()
    daily = daily.sort_values("date").reset_index(drop=True)
    daily["gross_profit"] = daily["revenue"] - daily["cogs"]
    daily["gross_margin_pct"] = daily["gross_profit"] / daily["revenue"] * 100
    daily["revenue_ma7"] = daily["revenue"].rolling(7, min_periods=1).mean()
    daily["revenue_ma30"] = daily["revenue"].rolling(30, min_periods=1).mean()
    last_year = daily["revenue"].shift(365)
    daily["yoy_growth_pct"] = np.where(
        last_year > 0, (daily["revenue"] - last_year) / last_year * 100, np.nan
    )
    return daily


def monthly_summary(daily: pd.DataFrame) -> pd.DataFrame:
    """KPI theo tháng: doanh thu, giá vốn, biên lợi nhuận và tăng trưởng so với tháng trước."""
    monthly = (
        daily.assign(year_month=daily["date"].dt.to_period("M"))
        .groupby("year_month")
        .agg(
            revenue=("revenue", "sum"),
            cogs=("cogs", "sum"),
            gross_profit=("gross_profit", "sum"),
            avg_daily_revenue=("revenue", "mean"),
            days_in_month=("revenue", "count"),
        )
        .reset_index()
    )
    monthly["year"] = monthly["year_month"].dt.year
    monthly["month"] = monthly["year_month"].dt.month
    monthly["gross_margin_pct"] = monthly["gross_profit"] / monthly["revenue"] * 100
    # So sánh theo doanh thu trung bình ngày để tháng thiếu ngày (07/2012) không méo tăng trưởng.
    previous = monthly["avg_daily_revenue"].shift(1)
    monthly["mom_growth_pct"] = (monthly["avg_daily_revenue"] - previous) / previous * 100
    monthly["year_month"] = monthly["year_month"].astype(str)
    return monthly


def annual_summary(daily: pd.DataFrame) -> pd.DataFrame:
    """KPI theo năm; ``is_full_year`` đánh dấu năm đủ dữ liệu (2012 chỉ có nửa năm)."""
    annual = (
        daily.assign(year=daily["date"].dt.year)
        .groupby("year")
        .agg(
            revenue=("revenue", "sum"),
            cogs=("cogs", "sum"),
            gross_profit=("gross_profit", "sum"),
            avg_daily_revenue=("revenue", "mean"),
            days=("revenue", "count"),
        )
        .reset_index()
    )
    annual["gross_margin_pct"] = annual["gross_profit"] / annual["revenue"] * 100
    annual["is_full_year"] = annual["days"] >= 365
    annual["yoy_growth_pct"] = annual["revenue"].pct_change() * 100
    annual.loc[~annual["is_full_year"].shift(1, fill_value=False), "yoy_growth_pct"] = np.nan
    return annual


def revenue_kpis(annual: pd.DataFrame) -> dict[str, float | int]:
    """Bốn KPI của trang doanh thu, so sánh năm gần nhất với năm liền trước."""
    full = annual[annual["is_full_year"]].reset_index(drop=True)
    first, prior, latest = full.iloc[0], full.iloc[-2], full.iloc[-1]
    periods = int(latest["year"] - first["year"])
    cagr = ((latest["revenue"] / first["revenue"]) ** (1 / periods) - 1) * 100
    peak = full.loc[full["revenue"].idxmax()]
    return {
        "latest_year": int(latest["year"]),
        "prior_year": int(prior["year"]),
        "revenue": float(latest["revenue"]),
        "revenue_yoy_pct": float((latest["revenue"] / prior["revenue"] - 1) * 100),
        "gross_profit": float(latest["gross_profit"]),
        "gross_profit_yoy_pct": float((latest["gross_profit"] / prior["gross_profit"] - 1) * 100),
        "gross_margin_pct": float(latest["gross_margin_pct"]),
        "gross_margin_pp_delta": float(latest["gross_margin_pct"] - prior["gross_margin_pct"]),
        "cagr_pct": float(cagr),
        "cagr_from_year": int(first["year"]),
        "cagr_periods": periods,
        "peak_year": int(peak["year"]),
        "peak_revenue": float(peak["revenue"]),
        "decline_from_peak_pct": float((latest["revenue"] / peak["revenue"] - 1) * 100),
    }


def category_share_by_year(order_lines: pd.DataFrame) -> pd.DataFrame:
    """Tỷ trọng doanh thu của từng danh mục trong mỗi năm (tổng mỗi năm = 100%)."""
    share = (
        order_lines.groupby(["order_year", "category"], as_index=False)
        .agg(revenue=("line_revenue", "sum"), gross_profit=("line_gross_profit", "sum"))
        .rename(columns={"order_year": "year"})
    )
    share["share_pct"] = share["revenue"] / share.groupby("year")["revenue"].transform("sum") * 100
    share["gross_margin_pct"] = share["gross_profit"] / share["revenue"] * 100
    return share


def seasonality_profile(daily: pd.DataFrame) -> dict[str, pd.DataFrame]:
    """Hồ sơ mùa vụ: doanh thu trung bình ngày theo tháng, thứ trong tuần và ngày trong tháng."""
    frame = daily.assign(
        month=daily["date"].dt.month,
        dow=daily["date"].dt.day_of_week,
        day=daily["date"].dt.day,
    )
    return {
        key: frame.groupby(key, as_index=False).agg(
            avg_revenue=("revenue", "mean"), avg_cogs=("cogs", "mean")
        )
        for key in ("month", "dow", "day")
    }
