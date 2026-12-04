"""Góc nhìn 3 — Sản phẩm: "Bán gì hiệu quả? Vì sao hàng bị trả?"."""

from __future__ import annotations

import pandas as pd

SIZE_ORDER = ("S", "M", "L", "XL")


def category_performance(order_lines: pd.DataFrame) -> pd.DataFrame:
    """Doanh thu, lợi nhuận gộp và biên lợi nhuận của từng danh mục trên toàn giai đoạn."""
    perf = (
        order_lines.groupby("category")
        .agg(
            revenue=("line_revenue", "sum"),
            gross_profit=("line_gross_profit", "sum"),
            units=("quantity", "sum"),
            products=("product_id", "nunique"),
        )
        .reset_index()
    )
    perf["gross_margin_pct"] = perf["gross_profit"] / perf["revenue"] * 100
    perf["revenue_share_pct"] = perf["revenue"] / perf["revenue"].sum() * 100
    return perf.sort_values("revenue", ascending=False).reset_index(drop=True)


def return_rate_matrix(order_lines: pd.DataFrame, returns: pd.DataFrame) -> pd.DataFrame:
    """Tỷ lệ trả hàng (số lượng trả / số lượng bán) theo danh mục × kích cỡ."""
    keys = ["category", "size"]
    sold = order_lines.groupby(keys)["quantity"].sum().rename("units_sold")
    product_keys = order_lines.drop_duplicates("product_id").set_index("product_id")[keys]
    returned = (
        returns.join(product_keys, on="product_id")
        .groupby(keys)["return_quantity"]
        .sum()
        .rename("units_returned")
    )
    matrix = pd.concat([sold, returned], axis=1).fillna(0).reset_index()
    matrix["return_rate_pct"] = matrix["units_returned"] / matrix["units_sold"] * 100
    matrix["size"] = pd.Categorical(matrix["size"], categories=SIZE_ORDER, ordered=True)
    return matrix.sort_values(keys).reset_index(drop=True)


def return_reasons(returns: pd.DataFrame) -> pd.DataFrame:
    """Phân bố lý do trả hàng theo số lượt trả và số tiền hoàn."""
    reasons = (
        returns.groupby("return_reason")
        .agg(returns=("return_id", "count"), refund_amount=("refund_amount", "sum"))
        .reset_index()
        .sort_values("returns", ascending=False)
    )
    reasons["share_pct"] = reasons["returns"] / reasons["returns"].sum() * 100
    return reasons.reset_index(drop=True)


def rating_trend(reviews: pd.DataFrame, products: pd.DataFrame) -> pd.DataFrame:
    """Điểm đánh giá trung bình theo năm × danh mục."""
    enriched = reviews.merge(products[["product_id", "category"]], on="product_id", how="left")
    trend = (
        enriched.assign(year=enriched["review_date"].dt.year)
        .groupby(["year", "category"])
        .agg(
            avg_rating=("rating", "mean"),
            reviews=("review_id", "count"),
            low_rating_pct=("rating", lambda rating: (rating <= 2).mean() * 100),
        )
        .reset_index()
    )
    return trend


def product_ranking(order_lines: pd.DataFrame, top_n: int = 10) -> pd.DataFrame:
    """Top và bottom sản phẩm theo lợi nhuận gộp — nên đẩy mạnh hay xem xét loại bỏ."""
    ranking = (
        order_lines.groupby(["product_id", "product_name", "category"])
        .agg(
            revenue=("line_revenue", "sum"),
            gross_profit=("line_gross_profit", "sum"),
            units=("quantity", "sum"),
        )
        .reset_index()
    )
    ranking["gross_margin_pct"] = ranking["gross_profit"] / ranking["revenue"] * 100
    ranking = ranking.sort_values("gross_profit", ascending=False)
    top = ranking.head(top_n).assign(rank_group="top")
    bottom = ranking.tail(top_n).sort_values("gross_profit").assign(rank_group="bottom")
    return pd.concat([top, bottom], ignore_index=True)


def product_kpis(
    order_lines: pd.DataFrame, returns: pd.DataFrame, reviews: pd.DataFrame
) -> dict[str, float | int]:
    """Bốn KPI của trang sản phẩm."""
    by_product = order_lines.groupby("product_id")["line_gross_profit"].sum()
    top_category = category_performance(order_lines).iloc[0]
    return {
        "products_sold": int(order_lines["product_id"].nunique()),
        "loss_making_products": int((by_product < 0).sum()),
        "return_rate_pct": float(
            returns["return_quantity"].sum() / order_lines["quantity"].sum() * 100
        ),
        "avg_rating": float(reviews["rating"].mean()),
        "low_rating_pct": float((reviews["rating"] <= 2).mean() * 100),
        "top_category": str(top_category["category"]),
        "top_category_share_pct": float(top_category["revenue_share_pct"]),
    }
