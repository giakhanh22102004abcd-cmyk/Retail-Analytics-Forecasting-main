"""Góc nhìn 4 — Marketing: "Kênh nào hiệu quả? Khuyến mãi có đáng không?"."""

from __future__ import annotations

import pandas as pd

PROMO_LABEL = "Có khuyến mãi"
NO_PROMO_LABEL = "Không khuyến mãi"


def marketing_kpis(orders: pd.DataFrame) -> dict[str, float | int]:
    """KPI của trang marketing (tính trên mọi đơn, kể cả đơn huỷ — cùng phạm vi ``sales.csv``).

    Hai KPI về độ sâu khuyến mãi tính trên các đơn có khuyến mãi, so với giá niêm yết và có trọng
    số theo giá trị đơn: ``avg_price_cut_pct`` là mức giá bán thấp hơn giá niêm yết;
    ``avg_discount_pct`` là mức số tiền thực trả thấp hơn giá niêm yết (gồm cả ``discount_amount``).
    """
    promo = orders[orders["has_promo"] == 1]
    paid = promo.dropna(subset=["payment_value"])
    return {
        "total_orders": int(orders["order_id"].nunique()),
        "promo_orders_pct": float(orders["has_promo"].mean() * 100),
        "avg_price_cut_pct": float(
            (1 - promo["line_revenue"].sum() / promo["list_value"].sum()) * 100
        ),
        "avg_discount_pct": float(
            (1 - paid["payment_value"].sum() / paid["list_value"].sum()) * 100
        ),
        "aov": float(orders["payment_value"].mean()),
        "aov_promo": float(promo["payment_value"].mean()),
        "aov_no_promo": float(orders.loc[orders["has_promo"] == 0, "payment_value"].mean()),
    }


def source_share_by_year(orders: pd.DataFrame) -> pd.DataFrame:
    """Tỷ trọng doanh thu (giá trị thanh toán) của từng kênh đặt hàng trong mỗi năm."""
    share = (
        orders.groupby(["order_year", "order_source"], as_index=False)
        .agg(revenue=("payment_value", "sum"), orders=("order_id", "count"))
        .rename(columns={"order_year": "year"})
    )
    share["share_pct"] = share["revenue"] / share.groupby("year")["revenue"].transform("sum") * 100
    return share


def promo_aov_by_category(orders: pd.DataFrame) -> pd.DataFrame:
    """AOV của đơn có và không có khuyến mãi, theo danh mục chính của đơn."""
    aov = (
        orders.dropna(subset=["primary_category"])
        .assign(
            promo_label=lambda frame: frame["has_promo"].map({1: PROMO_LABEL, 0: NO_PROMO_LABEL})
        )
        .groupby(["primary_category", "promo_label"])
        .agg(aov=("payment_value", "mean"), orders=("order_id", "count"))
        .reset_index()
        .rename(columns={"primary_category": "category"})
    )
    return aov


def channel_aov(orders: pd.DataFrame) -> pd.DataFrame:
    """Xếp hạng kênh theo AOV, kèm cờ trên/dưới AOV chung và tỷ trọng doanh thu."""
    overall = orders["payment_value"].mean()
    channel = (
        orders.groupby("order_source")
        .agg(
            orders=("order_id", "count"),
            revenue=("payment_value", "sum"),
            aov=("payment_value", "mean"),
        )
        .reset_index()
    )
    channel["revenue_share_pct"] = channel["revenue"] / channel["revenue"].sum() * 100
    channel["aov_vs_overall_pct"] = (channel["aov"] / overall - 1) * 100
    channel["above_average"] = channel["aov"] >= overall
    return channel.sort_values("aov", ascending=False).reset_index(drop=True)


def promo_margin_by_year(order_lines: pd.DataFrame) -> pd.DataFrame:
    """Biên lợi nhuận gộp của dòng hàng có và không có khuyến mãi trong mỗi năm."""
    margin = (
        order_lines.assign(
            promo_label=order_lines["has_promo"].map({1: PROMO_LABEL, 0: NO_PROMO_LABEL})
        )
        .groupby(["order_year", "promo_label"], as_index=False)
        .agg(revenue=("line_revenue", "sum"), gross_profit=("line_gross_profit", "sum"))
        .rename(columns={"order_year": "year"})
    )
    margin["gross_margin_pct"] = margin["gross_profit"] / margin["revenue"] * 100
    margin["revenue_share_pct"] = (
        margin["revenue"] / margin.groupby("year")["revenue"].transform("sum") * 100
    )
    return margin


def promo_campaigns(order_lines: pd.DataFrame, promotions: pd.DataFrame) -> pd.DataFrame:
    """Hiệu quả của từng dòng chương trình khuyến mãi, gộp mọi năm tổ chức.

    Tên chương trình trong ``promotions.csv`` có dạng ``"Spring Sale 2013"``; bỏ hậu tố năm để
    gộp các lần tổ chức của cùng một chương trình.

    Ngoài biên gộp trên doanh thu ghi nhận (định nghĩa của ``sales.csv``), bảng có ba cột đo độ
    sâu thật của khuyến mãi: ``price_cut_pct`` (giá bán so với giá niêm yết), ``paid_vs_list_pct``
    (số tiền thực trả so với giá niêm yết) và ``cash_margin_pct`` (biên gộp tính trên tiền thực
    thu, tức doanh thu đã trừ ``discount_amount``).
    """
    campaign = promotions.assign(
        campaign=promotions["promo_name"].str.replace(r"\s+\d{4}$", "", regex=True)
    )[["promo_id", "campaign", "discount_value"]]
    lines = order_lines.dropna(subset=["promo_id"]).merge(campaign, on="promo_id", how="left")
    summary = (
        lines.groupby("campaign")
        .agg(
            discount_value=("discount_value", "median"),
            editions=("promo_id", "nunique"),
            orders=("order_id", "nunique"),
            revenue=("line_revenue", "sum"),
            gross_profit=("line_gross_profit", "sum"),
            list_value=("line_list_value", "sum"),
            discount_amount=("discount_amount", "sum"),
        )
        .reset_index()
    )
    cash = summary["revenue"] - summary["discount_amount"]
    summary["gross_margin_pct"] = summary["gross_profit"] / summary["revenue"] * 100
    summary["price_cut_pct"] = (1 - summary["revenue"] / summary["list_value"]) * 100
    summary["paid_vs_list_pct"] = (1 - cash / summary["list_value"]) * 100
    summary["cash_margin_pct"] = (summary["gross_profit"] - summary["discount_amount"]) / cash * 100
    return summary.sort_values("gross_margin_pct").reset_index(drop=True)


def web_traffic_monthly(web_traffic: pd.DataFrame) -> pd.DataFrame:
    """Lưu lượng web theo tháng: tổng phiên, khách truy cập, số trang mỗi phiên."""
    monthly = (
        web_traffic.assign(year_month=web_traffic["date"].dt.to_period("M").astype(str))
        .groupby("year_month")
        .agg(
            sessions=("sessions", "sum"),
            unique_visitors=("unique_visitors", "sum"),
            page_views=("page_views", "sum"),
            avg_session_duration_sec=("avg_session_duration_sec", "mean"),
        )
        .reset_index()
    )
    monthly["pages_per_session"] = monthly["page_views"] / monthly["sessions"]
    return monthly


def conversion_by_year(orders: pd.DataFrame, web_traffic: pd.DataFrame) -> pd.DataFrame:
    """Phiên truy cập, số đơn và số đơn trên 100 phiên theo năm (chỉ các năm có dữ liệu web).

    Đây là tỷ lệ chuyển đổi xấp xỉ ở mức toàn site: ``web_traffic`` không gắn phiên với đơn hàng.
    """
    sessions = (
        web_traffic.assign(year=web_traffic["date"].dt.year)
        .groupby("year")
        .agg(sessions=("sessions", "sum"), unique_visitors=("unique_visitors", "sum"))
    )
    order_count = orders.groupby("order_year")["order_id"].count().rename("orders")
    yearly = sessions.join(order_count, how="inner").reset_index(names="year")
    yearly["orders_per_100_sessions"] = yearly["orders"] / yearly["sessions"] * 100
    yearly["sessions_yoy_pct"] = yearly["sessions"].pct_change() * 100
    return yearly
