"""Lớp SQL: chạy lại các phân tích chính bằng SQL thuần để đối chiếu với tầng pandas.

Cùng một câu hỏi kinh doanh được trả lời hai lần bằng hai công cụ độc lập — pandas trong
:mod:`retail_forecasting.analytics` và SQL trong thư mục ``sql/``. Hai kết quả phải khớp nhau
(``tests/test_sql.py`` kiểm tra điều đó), nên một lỗi định nghĩa ở bên này sẽ lộ ra ở bên kia.

Dữ liệu thô được nạp vào một cơ sở dữ liệu SQLite **trong bộ nhớ**; không tệp nào được ghi cho
tới khi kết quả truy vấn được lưu ra ``outputs/sql/``. SQLite có sẵn trong Python nên lớp này
không cần cài thêm gì, và cú pháp dùng trong ``sql/`` (CTE, CTE đệ quy, hàm cửa sổ) chạy được
gần như nguyên vẹn trên PostgreSQL hay BigQuery.
"""

from __future__ import annotations

import sqlite3
from pathlib import Path

import numpy as np
import pandas as pd

from retail_forecasting.data import RawTables

#: Các bảng được nạp vào SQLite: toàn bộ 13 bảng thô, tên bảng giữ nguyên tên tệp CSV.
SQL_TABLES: tuple[str, ...] = tuple(RawTables.__dataclass_fields__)

#: Chỉ mục trên các khoá nối — không đổi kết quả, chỉ giúp truy vấn chạy nhanh.
_INDEXES: tuple[tuple[str, str], ...] = (
    ("orders", "order_id"),
    ("orders", "customer_id"),
    ("order_items", "order_id"),
    ("order_items", "product_id"),
    ("payments", "order_id"),
    ("products", "product_id"),
    ("shipments", "order_id"),
)


def _column_type(series: pd.Series) -> str:
    """Kiểu cột SQLite tương ứng với kiểu của một cột pandas."""
    if pd.api.types.is_bool_dtype(series) or pd.api.types.is_integer_dtype(series):
        return "INTEGER"
    if pd.api.types.is_float_dtype(series):
        return "REAL"
    return "TEXT"


def _load_table(connection: sqlite3.Connection, name: str, table: pd.DataFrame) -> None:
    """Tạo bảng ``name`` và nạp dữ liệu; ngày thành chuỗi ISO ``YYYY-MM-DD``, thiếu thành ``NULL``."""
    prepared = pd.DataFrame(index=table.index)
    for column in table.columns:
        values = table[column]
        if pd.api.types.is_datetime64_any_dtype(values):
            # numpy định dạng cả cột trong một lần gọi, nhanh hơn nhiều so với strftime từng dòng.
            text = np.datetime_as_string(values.to_numpy(), unit="D").astype(object)
            values = pd.Series(text, index=values.index).where(values.notna(), None)
        elif _column_type(values) == "TEXT":
            values = values.astype(object).where(values.notna(), None)
        prepared[column] = values

    columns = ", ".join(f'"{column}" {_column_type(prepared[column])}' for column in prepared)
    placeholders = ", ".join("?" * prepared.shape[1])
    connection.execute(f'CREATE TABLE "{name}" ({columns})')
    connection.executemany(
        f'INSERT INTO "{name}" VALUES ({placeholders})',
        prepared.itertuples(index=False, name=None),
    )


def build_database(
    tables: RawTables, table_names: tuple[str, ...] = SQL_TABLES
) -> sqlite3.Connection:
    """Nạp các bảng thô vào một cơ sở dữ liệu SQLite trong bộ nhớ và trả về kết nối."""
    connection = sqlite3.connect(":memory:")
    for name in table_names:
        _load_table(connection, name, getattr(tables, name))
    for table, column in _INDEXES:
        if table in table_names:
            connection.execute(f"CREATE INDEX idx_{table}_{column} ON {table} ({column})")
    connection.commit()
    return connection


def load_queries(directory: Path) -> dict[str, str]:
    """Đọc mọi tệp ``.sql`` trong thư mục, theo thứ tự tên tệp; khoá là tên tệp không đuôi."""
    queries = {
        path.stem: path.read_text(encoding="utf-8") for path in sorted(directory.glob("*.sql"))
    }
    if not queries:
        raise FileNotFoundError(f"Không tìm thấy tệp .sql nào trong {directory}.")
    return queries


def run_queries(tables: RawTables, directory: Path) -> dict[str, pd.DataFrame]:
    """Chạy toàn bộ truy vấn trong ``directory`` trên dữ liệu thô; trả về ``{tên: kết quả}``."""
    queries = load_queries(directory)
    connection = build_database(tables)
    try:
        return {name: pd.read_sql_query(query, connection) for name, query in queries.items()}
    finally:
        connection.close()
