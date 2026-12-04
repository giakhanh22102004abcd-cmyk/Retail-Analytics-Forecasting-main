"""Bảng fact dùng chung cho mọi góc nhìn phân tích.

Hiểu đúng *grain* (mức chi tiết của một dòng) là điều kiện để không đếm trùng:

* :func:`build_order_lines` — grain = **một sản phẩm trong một đơn** (cộng doanh thu, giá vốn);
* :func:`build_orders` — grain = **một đơn hàng** (đếm đơn, tính AOV).

``payment_value`` chỉ được gắn ở grain đơn hàng: nếu join xuống grain dòng sản phẩm, giá trị
thanh toán sẽ bị nhân lên theo số dòng của đơn.

Quan hệ giữa các cột tiền (đã kiểm chứng trên dữ liệu thô):

* ``sales.Revenue`` của một ngày = tổng ``quantity × unit_price`` của mọi đơn trong ngày;
* ``payment_value`` của đơn = ``Σ line_revenue − Σ discount_amount``;
* khuyến mãi được ghi ở **hai nơi**. Trên dòng có khuyến mãi, ``unit_price`` đã thấp hơn giá
  niêm yết ``products.price`` đúng bằng mức giảm của chương trình, và ``discount_amount`` còn
  trừ thêm một lần nữa vào số tiền thanh toán. Vì vậy mức giảm phải đo so với
  ``quantity × products.price`` (``line_list_value``), không suy được từ ``discount_amount``.
"""

from __future__ import annotations

import numpy as np
import pandas as pd

from retail_forecasting.data import RawTables


def build_order_lines(tables: RawTables) -> pd.DataFrame:
    """Fact dòng sản phẩm: ``order_items`` + thông tin đơn + thông tin sản phẩm."""
    lines = tables.order_items.merge(
        tables.orders[["order_id", "order_date", "customer_id", "order_status", "order_source"]],
        on="order_id",
        how="left",
    ).merge(
        tables.products[
            ["product_id", "product_name", "category", "segment", "size", "cogs", "price"]
        ].rename(columns={"price": "list_price"}),
        on="product_id",
        how="left",
    )
    lines["line_revenue"] = lines["quantity"] * lines["unit_price"]
    lines["line_list_value"] = lines["quantity"] * lines["list_price"]
    lines["line_cost"] = lines["quantity"] * lines["cogs"]
    lines["line_gross_profit"] = lines["line_revenue"] - lines["line_cost"]
    lines["has_promo"] = lines["promo_id"].notna().astype("int8")
    lines["order_year"] = lines["order_date"].dt.year
    return lines


def build_orders(tables: RawTables, order_lines: pd.DataFrame) -> pd.DataFrame:
    """Fact đơn hàng: mỗi đơn một dòng, kèm giá trị thanh toán và tóm tắt các dòng sản phẩm.

    ``primary_category`` là danh mục của dòng có doanh thu lớn nhất trong đơn (phần lớn đơn chỉ
    có một dòng), giúp so sánh AOV theo danh mục mà không nhân bản đơn hàng.

    Hai cột đo độ sâu khuyến mãi của một đơn, đều so với giá niêm yết ``list_value``:
    ``price_cut_pct`` (giá bán thấp hơn bao nhiêu) và ``discount_pct`` (số tiền thực trả thấp hơn
    bao nhiêu, tức đã tính cả ``discount_amount``).
    """
    per_order = order_lines.groupby("order_id").agg(
        line_revenue=("line_revenue", "sum"),
        list_value=("line_list_value", "sum"),
        discount_amount=("discount_amount", "sum"),
        has_promo=("has_promo", "max"),
    )
    primary = (
        order_lines.sort_values("line_revenue", ascending=False)
        .drop_duplicates("order_id")
        .set_index("order_id")["category"]
        .rename("primary_category")
    )
    orders = (
        tables.orders.merge(tables.payments[["order_id", "payment_value"]], on="order_id", how="left")
        .merge(per_order, on="order_id", how="left")
        .merge(primary, on="order_id", how="left")
    )
    orders["order_year"] = orders["order_date"].dt.year
    orders["has_promo"] = orders["has_promo"].fillna(0).astype("int8")
    priced = orders["list_value"] > 0
    orders["price_cut_pct"] = np.where(
        priced, (1 - orders["line_revenue"] / orders["list_value"]) * 100, np.nan
    )
    orders["discount_pct"] = np.where(
        priced, (1 - orders["payment_value"] / orders["list_value"]) * 100, np.nan
    )
    return orders
