"""Góc nhìn 2 — Khách hàng: "Ai là khách hàng giá trị? Ai đang rời đi?".

Hai kỹ thuật chính: phân khúc **RFM** (Recency, Frequency, Monetary) và ma trận
**cohort retention** (tỷ lệ khách quay lại theo tháng kể từ lần mua đầu).
"""

from __future__ import annotations

import numpy as np
import pandas as pd

#: Phân khúc được coi là đang hoạt động / đang rời bỏ khi tính KPI.
ACTIVE_SEGMENTS = ("Champions", "Loyal Customers", "New Customers", "Potential Loyalists")
CHURN_SEGMENTS = ("Lost", "At Risk")
NEVER_PURCHASED = "Never Purchased"


def _rfm_segment(r: pd.Series, f: pd.Series, m: pd.Series) -> np.ndarray:
    """Gán nhãn phân khúc từ ba điểm R, F, M (1–5); điều kiện được xét theo thứ tự ưu tiên."""
    conditions = [
        (r >= 4) & (f >= 4),
        (r >= 3) & (f >= 3),
        (r >= 4) & (f <= 2),
        (r >= 3) & (m >= 3),
        (r <= 2) & (f >= 3),
        (r <= 2) & (f <= 2),
        (r == 3) & (f <= 2),
    ]
    labels = [
        "Champions",
        "Loyal Customers",
        "New Customers",
        "Potential Loyalists",
        "At Risk",
        "Lost",
        "About To Sleep",
    ]
    return np.select(conditions, labels, default="Need Attention")


def rfm_table(orders: pd.DataFrame) -> pd.DataFrame:
    """Bảng RFM theo khách hàng (không tính đơn huỷ).

    ``orders`` là fact đơn hàng đã có ``payment_value``. Mỗi chiều được chia thành 5 nhóm
    ngũ phân vị; điểm 5 luôn là tốt nhất (mua gần nhất, thường xuyên nhất, giá trị cao nhất).
    """
    valid = orders[orders["order_status"] != "cancelled"]
    reference_date = orders["order_date"].max() + pd.Timedelta(days=1)
    rfm = (
        valid.groupby("customer_id")
        .agg(
            last_order_date=("order_date", "max"),
            first_order_date=("order_date", "min"),
            frequency=("order_id", "nunique"),
            monetary=("payment_value", "sum"),
            avg_order_value=("payment_value", "mean"),
        )
        .reset_index()
    )
    rfm["recency_days"] = (reference_date - rfm["last_order_date"]).dt.days
    rfm["R_score"] = pd.qcut(rfm["recency_days"], q=5, labels=[5, 4, 3, 2, 1]).astype(int)
    for column, score in (("frequency", "F_score"), ("monetary", "M_score")):
        # rank(method="first") phá thế hoà để mỗi nhóm có số khách bằng nhau.
        rfm[score] = pd.qcut(rfm[column].rank(method="first"), q=5, labels=[1, 2, 3, 4, 5]).astype(int)
    rfm["rfm_segment"] = _rfm_segment(rfm["R_score"], rfm["F_score"], rfm["M_score"])
    return rfm


def customer_dimension(customers: pd.DataFrame, rfm: pd.DataFrame) -> pd.DataFrame:
    """Hồ sơ khách hàng + RFM; khách đăng ký nhưng chưa mua nhận nhãn ``Never Purchased``."""
    dim = customers.merge(rfm, on="customer_id", how="left")
    dim["frequency"] = dim["frequency"].fillna(0).astype(int)
    dim["monetary"] = dim["monetary"].fillna(0.0)
    dim["rfm_segment"] = dim["rfm_segment"].fillna(NEVER_PURCHASED)
    return dim


def segment_summary(dim: pd.DataFrame) -> pd.DataFrame:
    """Quy mô và giá trị của từng phân khúc RFM, sắp theo số khách giảm dần."""
    summary = (
        dim.groupby("rfm_segment")
        .agg(
            customers=("customer_id", "count"),
            avg_recency_days=("recency_days", "mean"),
            avg_frequency=("frequency", "mean"),
            avg_monetary=("monetary", "mean"),
            total_monetary=("monetary", "sum"),
        )
        .reset_index()
        .sort_values("customers", ascending=False)
    )
    summary["customer_share_pct"] = summary["customers"] / summary["customers"].sum() * 100
    summary["revenue_share_pct"] = summary["total_monetary"] / summary["total_monetary"].sum() * 100
    return summary.reset_index(drop=True)


def customer_kpis(dim: pd.DataFrame) -> dict[str, float | int]:
    """Bốn KPI của trang khách hàng."""
    total = len(dim)
    segment = dim["rfm_segment"]
    buyers = dim[segment != NEVER_PURCHASED]
    return {
        "total_customers": int(total),
        "active_customers": int(segment.isin(ACTIVE_SEGMENTS).sum()),
        "active_pct": float(segment.isin(ACTIVE_SEGMENTS).mean() * 100),
        "churn_rate_pct": float(segment.isin(CHURN_SEGMENTS).mean() * 100),
        "never_purchased_pct": float((segment == NEVER_PURCHASED).mean() * 100),
        "lost_pct": float((segment == "Lost").mean() * 100),
        "avg_ltv": float(buyers["monetary"].mean()),
        "repeat_buyer_pct": float((buyers["frequency"] >= 2).mean() * 100),
    }


def cohort_retention(orders: pd.DataFrame, max_period: int = 24) -> pd.DataFrame:
    """Ma trận retention: % khách của mỗi cohort (tháng mua đầu) còn mua ở tháng thứ N."""
    valid = orders.loc[orders["order_status"] != "cancelled", ["customer_id", "order_date"]].copy()
    # Chỉ số tháng liên tục (năm × 12 + tháng) để phép trừ cho ra đúng số tháng chênh lệch.
    valid["month_index"] = valid["order_date"].dt.year * 12 + valid["order_date"].dt.month - 1
    valid["cohort_index"] = valid.groupby("customer_id")["month_index"].transform("min")
    valid["period_number"] = valid["month_index"] - valid["cohort_index"]

    active = valid.groupby(["cohort_index", "period_number"])["customer_id"].nunique()
    cohort_size = active.xs(0, level="period_number")
    # Lưới đầy đủ (cohort × tháng quan sát được): ô không có khách quay lại phải là 0, không
    # phải thiếu dòng — nếu không trung bình theo năm sẽ bị đẩy lên.
    last_index = int(valid["month_index"].max())
    grid = pd.MultiIndex.from_tuples(
        [
            (cohort, period)
            for cohort in cohort_size.index
            for period in range(min(max_period, last_index - cohort) + 1)
        ],
        names=["cohort_index", "period_number"],
    )
    retention = active.reindex(grid, fill_value=0).rename("active_customers").reset_index()
    retention["cohort_size"] = retention["cohort_index"].map(cohort_size)
    retention["retention_rate"] = retention["active_customers"] / retention["cohort_size"] * 100
    retention["cohort_year"] = retention["cohort_index"] // 12
    month = retention["cohort_index"] % 12 + 1
    retention["cohort_month"] = (
        retention["cohort_year"].astype(str) + "-" + month.astype(str).str.zfill(2)
    )
    columns = [
        "cohort_month",
        "cohort_year",
        "period_number",
        "cohort_size",
        "active_customers",
        "retention_rate",
    ]
    return retention[columns].reset_index(drop=True)


def cohort_retention_by_year(retention: pd.DataFrame, max_period: int = 12) -> pd.DataFrame:
    """Gộp cohort theo năm để đọc xu hướng; chỉ giữ ô mà mọi cohort tháng của năm đều quan sát được.

    Retention của năm = tổng khách còn hoạt động / tổng quy mô các cohort tháng (trung bình có
    trọng số theo quy mô cohort). Cohort cuối chuỗi chưa đủ tháng theo dõi nên bị loại khỏi các
    ô tương ứng thay vì được tính như "không ai quay lại".
    """
    scope = retention[retention["period_number"].between(1, max_period)]
    months_per_year = retention.groupby("cohort_year")["cohort_month"].nunique()
    yearly = (
        scope.groupby(["cohort_year", "period_number"])
        .agg(
            active_customers=("active_customers", "sum"),
            cohort_size=("cohort_size", "sum"),
            cohorts=("cohort_month", "nunique"),
        )
        .reset_index()
    )
    yearly = yearly[yearly["cohorts"] == yearly["cohort_year"].map(months_per_year)]
    yearly["retention_rate"] = yearly["active_customers"] / yearly["cohort_size"] * 100
    return yearly.drop(columns="cohorts").reset_index(drop=True)


def activity_by_year(orders: pd.DataFrame) -> pd.DataFrame:
    """Khách mua hàng mỗi năm, tách khách mới (năm mua đầu tiên) và khách quay lại.

    Phân rã này trả lời câu hỏi "doanh thu giảm vì ít khách hơn hay vì mỗi khách mua ít đi".
    """
    valid = orders[orders["order_status"] != "cancelled"]
    first_year = valid.groupby("customer_id")["order_year"].transform("min")
    yearly = (
        valid.assign(is_new=valid["order_year"] == first_year)
        .groupby("order_year")
        .agg(
            active_customers=("customer_id", "nunique"),
            orders=("order_id", "count"),
            aov=("payment_value", "mean"),
        )
    )
    new_customers = (
        valid[valid["order_year"] == first_year]
        .groupby("order_year")["customer_id"]
        .nunique()
        .rename("new_customers")
    )
    yearly = yearly.join(new_customers).fillna({"new_customers": 0})
    yearly["new_customers"] = yearly["new_customers"].astype(int)
    yearly["returning_customers"] = yearly["active_customers"] - yearly["new_customers"]
    yearly["orders_per_customer"] = yearly["orders"] / yearly["active_customers"]
    return yearly.reset_index(names="year")


def channel_value(dim: pd.DataFrame) -> pd.DataFrame:
    """Giá trị khách hàng theo kênh thu hút: số khách, tỷ lệ chuyển đổi và LTV trung bình."""
    channel = (
        dim.assign(is_buyer=dim["rfm_segment"] != NEVER_PURCHASED)
        .groupby("acquisition_channel")
        .agg(
            customers=("customer_id", "count"),
            buyers=("is_buyer", "sum"),
            total_revenue=("monetary", "sum"),
        )
        .reset_index()
    )
    channel["conversion_pct"] = channel["buyers"] / channel["customers"] * 100
    channel["avg_ltv_per_buyer"] = channel["total_revenue"] / channel["buyers"]
    return channel.sort_values("avg_ltv_per_buyer", ascending=False).reset_index(drop=True)
