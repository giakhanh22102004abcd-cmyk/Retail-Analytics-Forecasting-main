"""Lớp SQL: mỗi truy vấn trong ``sql/`` phải cho cùng kết quả với bảng mart dựng bằng pandas.

Hai cách tính độc lập cùng trả lời một câu hỏi; nếu định nghĩa ở một bên lệch đi (đếm trùng do
nối sai grain, quên loại đơn huỷ, thiếu ô 0 trong lưới cohort…), test ở đây sẽ bắt được.
"""

from __future__ import annotations

import sqlite3

import numpy as np
import pandas as pd
import pytest

from retail_forecasting.config import PROJECT_ROOT, ProjectPaths
from retail_forecasting.sql import SQL_TABLES, build_database, load_queries, run_queries

SQL_DIRECTORY = ProjectPaths(root=PROJECT_ROOT).sql_queries
QUERY_NAMES = (
    "01_revenue_by_year",
    "02_promo_margin_by_year",
    "03_promo_campaigns",
    "04_customer_activity_by_year",
    "05_cohort_retention",
    "06_conversion_by_year",
    "07_loss_making_products",
    "08_delivery_by_region",
)


def _assert_same(result: pd.DataFrame, expected: pd.DataFrame, keys: list[str], values: list[str]):
    """So hai bảng theo khoá: cùng tập dòng, và mọi cột số khớp tới sai số làm tròn."""
    result = result.sort_values(keys).reset_index(drop=True)
    expected = expected.sort_values(keys).reset_index(drop=True)
    assert len(result) == len(expected)
    for key in keys:
        assert result[key].tolist() == expected[key].tolist(), f"khoá {key} không khớp"
    for column in values:
        np.testing.assert_allclose(
            result[column].to_numpy(dtype=float),
            expected[column].to_numpy(dtype=float),
            rtol=1e-9,
            atol=1e-6,
            equal_nan=True,
            err_msg=f"cột {column} không khớp",
        )


# --- Không cần dữ liệu thật ------------------------------------------------------------------- #


def test_every_query_file_is_documented_and_read_only():
    queries = load_queries(SQL_DIRECTORY)
    assert tuple(queries) == QUERY_NAMES
    for name, text in queries.items():
        header = [line for line in text.splitlines() if line.startswith("--")]
        assert any("Câu hỏi" in line for line in header), f"{name} thiếu câu hỏi kinh doanh"
        assert any("Đối chiếu" in line for line in header), f"{name} thiếu bảng đối chiếu"
        code_lines = [line.split("--", maxsplit=1)[0] for line in text.splitlines()]
        body = " ".join(code_lines).upper()
        statements = [part for part in body.split(";") if part.strip()]
        assert len(statements) == 1, f"{name} phải là đúng một câu lệnh"
        assert statements[0].lstrip().startswith("WITH")
        assert not any(word in body for word in ("INSERT ", "UPDATE ", "DELETE ", "DROP "))


def test_loading_queries_from_an_empty_folder_fails_clearly(tmp_path):
    with pytest.raises(FileNotFoundError, match=r"\.sql"):
        load_queries(tmp_path)


# --- Trên dữ liệu thật ------------------------------------------------------------------------ #


@pytest.fixture(scope="module")
def results(raw_tables) -> dict[str, pd.DataFrame]:
    return run_queries(raw_tables, SQL_DIRECTORY)


@pytest.mark.data
def test_database_keeps_row_counts_iso_dates_and_nulls(raw_tables):
    loaded = ("promotions", "returns")  # hai bảng nhỏ là đủ để kiểm tra cách nạp
    connection = build_database(raw_tables, table_names=loaded)
    try:
        counts = {
            name: connection.execute(f"SELECT COUNT(*) FROM {name}").fetchone()[0]
            for name in loaded
        }
        first_return, date_type = connection.execute(
            "SELECT MIN(return_date), typeof(return_date) FROM returns"
        ).fetchone()
        without_category = connection.execute(
            "SELECT COUNT(*) FROM promotions WHERE applicable_category IS NULL"
        ).fetchone()[0]
        with pytest.raises(sqlite3.OperationalError):
            connection.execute("SELECT COUNT(*) FROM customers")  # không nạp thì không có
    finally:
        connection.close()
    assert counts == {name: len(getattr(raw_tables, name)) for name in loaded}
    assert date_type == "text"
    assert first_return == raw_tables.returns["return_date"].min().strftime("%Y-%m-%d")
    assert without_category == int(raw_tables.promotions["applicable_category"].isna().sum()) > 0
    assert set(SQL_TABLES) == set(raw_tables.row_counts())


@pytest.mark.data
def test_revenue_by_year_rebuilds_the_sales_table_from_transactions(results, marts):
    _assert_same(
        results["01_revenue_by_year"],
        marts.tables["revenue_annual"],
        keys=["year"],
        values=["revenue", "cogs", "gross_profit", "gross_margin_pct", "avg_daily_revenue",
                "days", "yoy_growth_pct"],
    )


@pytest.mark.data
def test_promo_margin_by_year_matches_pandas(results, marts):
    expected = marts.tables["marketing_promo_margin_by_year"].assign(
        has_promo=lambda frame: (frame["promo_label"] == "Có khuyến mãi").astype(int)
    )
    assert set(expected["promo_label"]) == {"Có khuyến mãi", "Không khuyến mãi"}
    _assert_same(
        results["02_promo_margin_by_year"],
        expected,
        keys=["year", "has_promo"],
        values=["revenue", "gross_profit", "gross_margin_pct", "revenue_share_pct"],
    )


@pytest.mark.data
def test_promo_campaigns_match_pandas(results, marts):
    result = results["03_promo_campaigns"]
    _assert_same(
        result,
        marts.tables["marketing_promo_campaigns"],
        keys=["campaign"],
        values=["discount_value", "editions", "orders", "revenue", "gross_profit",
                "gross_margin_pct", "price_cut_pct", "paid_vs_list_pct", "cash_margin_pct"],
    )
    assert result["margin_rank"].tolist() == list(range(1, len(result) + 1))
    assert result["gross_margin_pct"].is_monotonic_increasing


@pytest.mark.data
def test_customer_activity_by_year_matches_pandas(results, marts):
    _assert_same(
        results["04_customer_activity_by_year"],
        marts.tables["customer_activity_by_year"],
        keys=["year"],
        values=["active_customers", "new_customers", "returning_customers", "orders", "aov",
                "orders_per_customer"],
    )


@pytest.mark.data
def test_cohort_retention_matches_pandas_including_empty_cells(results, marts):
    result = results["05_cohort_retention"]
    _assert_same(
        result,
        marts.tables["customer_cohort_retention"],
        keys=["cohort_month", "period_number"],
        values=["cohort_year", "cohort_size", "active_customers", "retention_rate"],
    )
    assert (result["active_customers"] == 0).any(), "lưới phải giữ cả các ô không có khách quay lại"
    assert (result.loc[result["period_number"] == 0, "retention_rate"] == 100).all()


@pytest.mark.data
def test_conversion_by_year_matches_pandas(results, marts):
    _assert_same(
        results["06_conversion_by_year"],
        marts.tables["marketing_conversion_by_year"],
        keys=["year"],
        values=["sessions", "unique_visitors", "orders", "orders_per_100_sessions",
                "sessions_yoy_pct"],
    )


@pytest.mark.data
def test_loss_making_products_match_the_ranking_and_kpi(results, marts):
    result = results["07_loss_making_products"]
    assert len(result) == marts.kpis["products"]["loss_making_products"]
    assert (result["gross_profit"] < 0).all()
    assert result["cumulative_loss_share_pct"].is_monotonic_increasing
    assert result["cumulative_loss_share_pct"].iloc[-1] == pytest.approx(100.0)

    bottom = marts.tables["product_ranking"].query("rank_group == 'bottom'")
    _assert_same(
        result.head(len(bottom)),
        bottom,
        keys=["product_id"],
        values=["units", "revenue", "gross_profit", "gross_margin_pct"],
    )


@pytest.mark.data
def test_delivery_by_region_matches_pandas(results, marts):
    _assert_same(
        results["08_delivery_by_region"],
        marts.tables["operations_delivery_by_region"],
        keys=["region"],
        values=["shipments", "processing_days", "delivery_days", "total_lead_time",
                "shipping_fee"],
    )
