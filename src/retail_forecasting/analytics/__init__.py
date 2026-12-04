"""Tầng phân tích kinh doanh (Part A của bài đọc): năm góc nhìn, một điểm vào duy nhất.

:func:`build_marts` biến 13 bảng thô thành các *mart* — bảng tổng hợp nhỏ, mỗi bảng trả lời đúng
một câu hỏi. Mart được ghi ra ``data/processed/`` để kiểm tra bằng mắt; phần lớn được đóng gói cho
dashboard (biểu đồ, KPI, nhận định), số còn lại là bảng trung gian hoặc bảng phụ để đối chiếu.
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path

import pandas as pd

from retail_forecasting.analytics import customers, marketing, operations, products, revenue
from retail_forecasting.analytics.facts import build_order_lines, build_orders
from retail_forecasting.data import RawTables

__all__ = ["AnalyticsMarts", "build_marts", "build_order_lines", "build_orders"]


@dataclass(frozen=True)
class AnalyticsMarts:
    """Kết quả của tầng phân tích: các bảng mart và KPI theo từng góc nhìn."""

    tables: dict[str, pd.DataFrame]
    kpis: dict[str, dict[str, float | int | str]]
    row_counts: dict[str, int]

    def save(self, directory: Path) -> list[Path]:
        """Ghi mỗi mart thành một tệp CSV và toàn bộ KPI thành ``kpis.json``."""
        directory.mkdir(parents=True, exist_ok=True)
        written = []
        for name, table in self.tables.items():
            path = directory / f"{name}.csv"
            table.to_csv(path, index=False, float_format="%.4f", date_format="%Y-%m-%d")
            written.append(path)
        kpi_path = directory / "kpis.json"
        kpi_path.write_text(json.dumps(self.kpis, ensure_ascii=False, indent=2), encoding="utf-8")
        written.append(kpi_path)
        return written


def build_marts(tables: RawTables) -> AnalyticsMarts:
    """Chạy toàn bộ năm góc nhìn phân tích trên dữ liệu thô."""
    order_lines = build_order_lines(tables)
    orders = build_orders(tables, order_lines)

    # 1. Doanh thu & lợi nhuận
    daily = revenue.daily_sales(tables.sales)
    annual = revenue.annual_summary(daily)
    seasonality = revenue.seasonality_profile(daily)

    # 2. Khách hàng
    rfm = customers.rfm_table(orders)
    customer_dim = customers.customer_dimension(tables.customers, rfm)
    retention = customers.cohort_retention(orders)

    # 5. Vận hành
    shipment_facts = operations.shipment_facts(tables.shipments, orders, tables.geography)

    marts = {
        "revenue_daily": daily,
        "revenue_monthly": revenue.monthly_summary(daily),
        "revenue_annual": annual,
        "revenue_category_share": revenue.category_share_by_year(order_lines),
        "seasonality_month": seasonality["month"],
        "seasonality_dow": seasonality["dow"],
        "seasonality_day": seasonality["day"],
        "customer_segments": customers.segment_summary(customer_dim),
        "customer_cohort_retention": retention,
        "customer_cohort_by_year": customers.cohort_retention_by_year(retention),
        "customer_activity_by_year": customers.activity_by_year(orders),
        "customer_channel_value": customers.channel_value(customer_dim),
        "product_category_performance": products.category_performance(order_lines),
        "product_return_matrix": products.return_rate_matrix(order_lines, tables.returns),
        "product_return_reasons": products.return_reasons(tables.returns),
        "product_rating_trend": products.rating_trend(tables.reviews, tables.products),
        "product_ranking": products.product_ranking(order_lines),
        "marketing_source_share": marketing.source_share_by_year(orders),
        "marketing_promo_aov": marketing.promo_aov_by_category(orders),
        "marketing_channel_aov": marketing.channel_aov(orders),
        "marketing_promo_margin_by_year": marketing.promo_margin_by_year(order_lines),
        "marketing_promo_campaigns": marketing.promo_campaigns(order_lines, tables.promotions),
        "marketing_web_traffic_monthly": marketing.web_traffic_monthly(tables.web_traffic),
        "marketing_conversion_by_year": marketing.conversion_by_year(orders, tables.web_traffic),
        "operations_delivery_buckets": operations.delivery_buckets(shipment_facts),
        "operations_delivery_days": operations.delivery_days_distribution(shipment_facts),
        "operations_delivery_by_region": operations.delivery_by_region(shipment_facts),
        "operations_lead_time_by_year": operations.lead_time_by_year(shipment_facts),
        "operations_inventory_health": operations.inventory_health_by_year(tables.inventory),
        "operations_inventory_by_year": operations.inventory_by_year(tables.inventory),
        "operations_inventory_by_category": operations.inventory_by_category(tables.inventory),
        "operations_stockout_impact": operations.stockout_impact(tables.inventory),
    }
    kpis = {
        "revenue": revenue.revenue_kpis(annual),
        "customers": customers.customer_kpis(customer_dim),
        "products": products.product_kpis(order_lines, tables.returns, tables.reviews),
        "marketing": marketing.marketing_kpis(orders),
        "operations": operations.operations_kpis(shipment_facts, tables.inventory),
    }
    return AnalyticsMarts(tables=marts, kpis=kpis, row_counts=tables.row_counts())
