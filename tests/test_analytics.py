"""Tầng phân tích trên dữ liệu thật: các đẳng thức kế toán phải khớp giữa các bảng mart.

Những test này cần ``data/raw`` và tự bỏ qua nếu không có.
"""

from __future__ import annotations

import numpy as np
import pytest

from retail_forecasting.analytics import build_order_lines, build_orders

pytestmark = pytest.mark.data


def test_payment_equals_line_value_minus_discount(raw_tables):
    """``payment_value = Σ quantity × unit_price − Σ discount_amount`` trên từng đơn."""
    items = raw_tables.order_items
    expected = (
        (items["quantity"] * items["unit_price"] - items["discount_amount"])
        .groupby(items["order_id"])
        .sum()
    )
    paid = raw_tables.payments.set_index("order_id")["payment_value"]
    np.testing.assert_allclose(paid.reindex(expected.index), expected, atol=0.01)


def test_fact_tables_keep_every_order_and_line(raw_tables):
    order_lines = build_order_lines(raw_tables)
    orders = build_orders(raw_tables, order_lines)
    assert len(order_lines) == len(raw_tables.order_items)
    assert len(orders) == len(raw_tables.orders)
    assert orders["order_id"].is_unique


def test_every_mart_is_non_empty(marts):
    assert len(marts.tables) == 32
    for name, table in marts.tables.items():
        assert len(table) > 0, f"mart {name} rỗng"


def test_annual_revenue_reconciles_with_daily_sales(raw_tables, marts):
    annual = marts.tables["revenue_annual"]
    assert annual["revenue"].sum() == pytest.approx(raw_tables.sales["Revenue"].sum())
    assert annual["cogs"].sum() == pytest.approx(raw_tables.sales["COGS"].sum())
    assert annual["days"].sum() == len(raw_tables.sales)
    # Năm đầu chỉ có nửa cuối năm nên không được coi là năm đủ.
    assert not annual.iloc[0]["is_full_year"]
    assert annual.iloc[1:]["is_full_year"].all()


def test_category_shares_sum_to_100_each_year(marts):
    totals = marts.tables["revenue_category_share"].groupby("year")["share_pct"].sum()
    np.testing.assert_allclose(totals, 100.0, atol=0.01)


def test_rfm_segments_cover_every_customer(raw_tables, marts):
    segments = marts.tables["customer_segments"]
    assert segments["customers"].sum() == len(raw_tables.customers)
    assert segments["customer_share_pct"].sum() == pytest.approx(100.0, abs=0.01)
    assert segments["revenue_share_pct"].sum() == pytest.approx(100.0, abs=0.01)
    assert segments["rfm_segment"].is_unique


def test_new_plus_returning_equals_active_customers(marts):
    activity = marts.tables["customer_activity_by_year"]
    assert (
        activity["new_customers"] + activity["returning_customers"] == activity["active_customers"]
    ).all()


def test_cohort_retention_is_a_rate(marts):
    retention = marts.tables["customer_cohort_by_year"]
    assert retention["retention_rate"].between(0, 100).all()
    assert (retention["active_customers"] <= retention["cohort_size"]).all()
    assert retention["period_number"].between(1, 12).all()


def test_promo_and_no_promo_revenue_shares_sum_to_100(marts):
    totals = marts.tables["marketing_promo_margin_by_year"].groupby("year")["revenue_share_pct"].sum()
    np.testing.assert_allclose(totals, 100.0, atol=0.01)


def test_delivery_day_shares_sum_to_100(marts):
    assert marts.tables["operations_delivery_days"]["share_pct"].sum() == pytest.approx(100, abs=0.01)


def test_return_rates_are_plausible(marts):
    matrix = marts.tables["product_return_matrix"]
    assert (matrix["units_returned"] <= matrix["units_sold"]).all()
    assert matrix["return_rate_pct"].between(0, 100).all()


def test_kpis_cover_the_five_perspectives(marts):
    assert set(marts.kpis) == {"revenue", "customers", "products", "marketing", "operations"}
    revenue = marts.kpis["revenue"]
    assert revenue["latest_year"] == revenue["prior_year"] + 1
    assert revenue["gross_margin_pct"] == pytest.approx(
        revenue["gross_profit"] / revenue["revenue"] * 100
    )


def test_marts_are_written_as_csv_and_json(marts, tmp_path):
    written = marts.save(tmp_path)
    assert len(written) == len(marts.tables) + 1
    assert (tmp_path / "kpis.json").exists()
    assert (tmp_path / "revenue_annual.csv").read_text(encoding="utf-8").startswith("year,")


def test_promotions_are_recorded_twice(marts):
    """Giá bán đã thấp hơn giá niêm yết đúng bằng mức giảm, và ``discount_amount`` còn trừ thêm.

    Đây là đặc điểm của dữ liệu mà mọi phép đo "mức giảm giá" phải tính tới: mức giảm suy từ
    ``discount_amount`` chỉ là một phần của mức giảm thật so với ``products.price``.
    """
    campaigns = marts.tables["marketing_promo_campaigns"]
    np.testing.assert_allclose(campaigns["price_cut_pct"], campaigns["discount_value"], atol=0.1)
    assert (campaigns["paid_vs_list_pct"] > campaigns["price_cut_pct"]).all()
    assert (campaigns["cash_margin_pct"] < campaigns["gross_margin_pct"]).all()
    kpi = marts.kpis["marketing"]
    assert kpi["avg_price_cut_pct"] < kpi["avg_discount_pct"]
