"""Đọc dữ liệu thô từ ``data/raw``.

Hai nhóm hàm:

* :func:`load_sales` / :func:`load_submission_template` — đầu vào của pipeline dự báo;
* :func:`load_raw_tables` — 13 bảng giao dịch/tham chiếu dùng cho phân tích kinh doanh.

Dữ liệu thô được coi là chỉ-đọc: không hàm nào ở đây ghi ngược lại ``data/raw``.
"""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

import pandas as pd

from retail_forecasting.data.validation import validate_sales, validate_submission_template

#: Cột ngày cần parse của từng bảng thô.
_DATE_COLUMNS: dict[str, list[str]] = {
    "orders": ["order_date"],
    "order_items": [],
    "payments": [],
    "products": [],
    "customers": ["signup_date"],
    "geography": [],
    "promotions": ["start_date", "end_date"],
    "shipments": ["ship_date", "delivery_date"],
    "returns": ["return_date"],
    "reviews": ["review_date"],
    "inventory": ["snapshot_date"],
    "web_traffic": ["date"],
}

#: Kiểu dữ liệu tường minh cho các cột dễ bị suy diễn sai.
_DTYPES: dict[str, dict[str, str]] = {
    "order_items": {"promo_id": "string", "promo_id_2": "string"},
}


@dataclass(frozen=True)
class RawTables:
    """Tập 13 bảng thô đã parse kiểu ngày, sẵn sàng cho tầng phân tích."""

    sales: pd.DataFrame
    orders: pd.DataFrame
    order_items: pd.DataFrame
    payments: pd.DataFrame
    products: pd.DataFrame
    customers: pd.DataFrame
    geography: pd.DataFrame
    promotions: pd.DataFrame
    shipments: pd.DataFrame
    returns: pd.DataFrame
    reviews: pd.DataFrame
    inventory: pd.DataFrame
    web_traffic: pd.DataFrame

    def row_counts(self) -> dict[str, int]:
        """Số dòng của từng bảng — dùng cho báo cáo dữ liệu."""
        return {name: len(table) for name, table in self.__dict__.items()}


def load_sales(data_dir: str | Path) -> pd.DataFrame:
    """Đọc và kiểm định ``sales.csv`` (chuỗi Revenue/COGS theo ngày)."""
    sales = pd.read_csv(Path(data_dir) / "sales.csv", parse_dates=["Date"])
    return validate_sales(sales)


def load_submission_template(data_dir: str | Path) -> pd.DataFrame:
    """Đọc và kiểm định ``sample_submission.csv`` (các ngày cần dự báo)."""
    template = pd.read_csv(Path(data_dir) / "sample_submission.csv", parse_dates=["Date"])
    return validate_submission_template(template)


def load_raw_tables(data_dir: str | Path) -> RawTables:
    """Đọc toàn bộ bảng thô phục vụ phân tích kinh doanh."""
    data_dir = Path(data_dir)
    tables = {
        name: pd.read_csv(
            data_dir / f"{name}.csv",
            parse_dates=date_columns or None,
            dtype=_DTYPES.get(name),
        )
        for name, date_columns in _DATE_COLUMNS.items()
    }
    return RawTables(sales=load_sales(data_dir), **tables)
