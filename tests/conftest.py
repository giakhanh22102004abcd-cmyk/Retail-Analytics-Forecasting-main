"""Fixture dùng chung.

Hai nhóm test:

* test đơn vị chạy trên dữ liệu tổng hợp nhỏ, không cần tệp nào trên đĩa;
* test đánh dấu ``data`` chạy trên dữ liệu thật trong ``data/raw`` và tự bỏ qua nếu thiếu.
"""

from __future__ import annotations

import numpy as np
import pandas as pd
import pytest

from retail_forecasting.config import FORECAST_HORIZON_DAYS, PROJECT_ROOT, ProjectPaths


def make_sales(start: str = "2019-01-01", end: str = "2022-12-31", seed: int = 0) -> pd.DataFrame:
    """Chuỗi doanh thu ngày tổng hợp: mùa vụ năm + chu kỳ tuần + nhiễu, luôn dương."""
    dates = pd.date_range(start, end, freq="D")
    rng = np.random.default_rng(seed)
    yearly = 1 + 0.4 * np.sin(2 * np.pi * (dates.day_of_year.to_numpy() - 60) / 365.25)
    weekly = 1 + 0.1 * (dates.day_of_week.to_numpy() >= 5)
    revenue = 3_000_000 * yearly * weekly * rng.lognormal(0, 0.08, len(dates))
    return pd.DataFrame({"Date": dates, "Revenue": revenue, "COGS": revenue * 0.85})


@pytest.fixture(scope="session")
def sales_history() -> pd.DataFrame:
    return make_sales()


@pytest.fixture
def sales(sales_history) -> pd.DataFrame:
    """Bản sao riêng cho từng test — test được phép sửa mà không ảnh hưởng test khác."""
    return sales_history.copy()


@pytest.fixture
def template() -> pd.DataFrame:
    dates = pd.date_range("2023-01-01", periods=FORECAST_HORIZON_DAYS, freq="D")
    return pd.DataFrame({"Date": dates, "Revenue": 0.0, "COGS": 0.0})


@pytest.fixture(scope="session")
def project_paths() -> ProjectPaths:
    paths = ProjectPaths(root=PROJECT_ROOT)
    if not (paths.raw / "sales.csv").exists():
        pytest.skip("Không có dữ liệu thật trong data/raw.")
    return paths


@pytest.fixture(scope="session")
def raw_tables(project_paths):
    from retail_forecasting.data import load_raw_tables

    return load_raw_tables(project_paths.raw)


@pytest.fixture(scope="session")
def marts(raw_tables):
    from retail_forecasting.analytics import build_marts

    return build_marts(raw_tables)
