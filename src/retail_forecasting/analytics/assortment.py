"""Mã hàng nên ưu tiên: phân nhóm ABC theo doanh thu và nhịp bán theo tuần.

* **ABC** (nguyên tắc Pareto trong quản trị tồn kho): xếp mã theo doanh thu trong năm, nhóm A là
  các mã tạo 80% doanh thu đầu tiên, B tới 95%, C phần còn lại. Teunter, Babai & Syntetos (2010,
  *Production and Operations Management* 19(3)) cho thấy xếp theo doanh thu rồi đặt một mức phục vụ
  chung cho cả nhóm không tối ưu chi phí, nên ở đây ABC chỉ dùng để chọn chỗ cần chú ý trước.
* **Nhịp bán** (Syntetos, Boylan & Croston, 2005, *Journal of the Operational Research Society*
  56(5)): ADI = số tuần trong năm / số tuần có bán, CV² = bình phương hệ số biến thiên của lượng
  bán ở các tuần có bán. Ngưỡng 1,32 và 0,49 chia bốn nhịp: đều, dao động mạnh, ngắt quãng, ngắt
  quãng và dao động mạnh. Bài báo dùng cách chia này để chọn phương pháp dự báo phù hợp.

Hai phép kiểm chứng ngoài mẫu: nhóm A chọn theo năm *y* giữ bao nhiêu doanh thu năm *y + 1*; và dự
báo đơn giản (trung bình tháng năm *y*) sai bao nhiêu ở năm *y + 1*, tách theo nhịp bán.
"""

from __future__ import annotations

import numpy as np
import pandas as pd

ADI_CUTOFF = 1.32
CV2_CUTOFF = 0.49
ABC_CUTOFFS = (0.80, 0.95)
PATTERNS = ("smooth", "erratic", "intermittent", "lumpy")


def _valid(order_lines: pd.DataFrame) -> pd.DataFrame:
    return order_lines[order_lines["order_status"] != "cancelled"]


def classify(order_lines: pd.DataFrame, year: int) -> pd.DataFrame:
    """Phân nhóm ABC và nhịp bán cho mọi mã có bán trong ``year``."""
    lines = _valid(order_lines)
    lines = lines[lines["order_year"] == year]
    revenue = lines.groupby("product_id")["line_revenue"].sum().sort_values(ascending=False)
    share = revenue / revenue.sum()
    before = share.cumsum().shift(fill_value=0.0)  # phần tích luỹ trước mã này: mã vượt ngưỡng vẫn thuộc nhóm trên
    abc = np.select([before < ABC_CUTOFFS[0], before < ABC_CUTOFFS[1]], ["A", "B"], "C")

    weeks = lines["order_date"].dt.to_period("W")
    weekly = lines.groupby(["product_id", weeks])["quantity"].sum()
    selling_weeks = weekly.groupby(level=0).size()
    adi = weeks.nunique() / selling_weeks
    stats = weekly.groupby(level=0).agg(["mean", "std", "size"])
    cv2 = ((stats["std"].fillna(0) * np.sqrt((stats["size"] - 1) / stats["size"])) / stats["mean"]) ** 2
    pattern = np.select(
        [(adi < ADI_CUTOFF) & (cv2 < CV2_CUTOFF), adi < ADI_CUTOFF, cv2 < CV2_CUTOFF],
        ["smooth", "erratic", "intermittent"],
        "lumpy",
    )
    table = pd.DataFrame({"revenue": revenue, "revenue_share": share, "abc": abc})
    table = table.join(pd.DataFrame({
        "units": lines.groupby("product_id")["quantity"].sum(),
        "selling_weeks": selling_weeks,
        "adi": adi,
        "cv2": cv2,
        "pattern": pd.Series(pattern, index=adi.index),
    }))
    table.index.name = "product_id"
    return table


def persistence(order_lines: pd.DataFrame, years: list[int]) -> pd.DataFrame:
    """Nhóm A chọn theo năm *y* tạo bao nhiêu phần doanh thu năm *y + 1*, và bao nhiêu mã vẫn là A."""
    rows = []
    for year in years:
        now, nxt = classify(order_lines, year), classify(order_lines, year + 1)
        a_items = now.index[now["abc"] == "A"]
        rows.append({
            "year": year,
            "next_year": year + 1,
            "skus": int(len(now)),
            "a_skus": int(len(a_items)),
            "a_sku_share": len(a_items) / len(now),
            "next_year_share": float(nxt["revenue"].reindex(a_items).fillna(0).sum() / nxt["revenue"].sum()),
            "still_a": float((nxt["abc"].reindex(a_items) == "A").mean()),
        })
    return pd.DataFrame(rows)


def forecastability(order_lines: pd.DataFrame, year: int) -> pd.DataFrame:
    """Sai số của dự báo đơn giản theo nhịp bán: lấy trung bình tháng năm ``year`` làm dự báo cho
    từng tháng năm sau, đo sai số tuyệt đối có trọng số (tổng |thực tế − dự báo| / tổng thực tế)."""
    lines = _valid(order_lines)
    monthly = lines.groupby(["product_id", lines["order_date"].dt.to_period("M")])["quantity"].sum()
    monthly = monthly.unstack(fill_value=0)
    months = monthly.columns
    this_year = monthly.loc[:, [m for m in months if m.year == year]]
    next_year = monthly.loc[:, [m for m in months if m.year == year + 1]]
    classes = classify(order_lines, year)
    forecast = this_year.reindex(classes.index).mean(axis=1)
    actual = next_year.reindex(classes.index).fillna(0)
    error = actual.sub(forecast, axis=0).abs().sum(axis=1)
    frame = pd.DataFrame({"pattern": classes["pattern"], "abc": classes["abc"],
                          "error": error, "actual": actual.sum(axis=1)})
    rows = []
    for key in ("pattern", "abc"):
        grouped = frame.groupby(key).agg(skus=("error", "size"), error=("error", "sum"), actual=("actual", "sum"))
        grouped["wape"] = grouped["error"] / grouped["actual"]
        rows.append(grouped.reset_index().rename(columns={key: "group"}).assign(by=key))
    return pd.concat(rows, ignore_index=True)[["by", "group", "skus", "wape"]]


def stockouts_by_class(classes: pd.DataFrame, inventory: pd.DataFrame, year: int) -> pd.DataFrame:
    """Số ngày hết hàng trong năm theo nhóm ABC (bảng kiểm kê cuối tháng)."""
    stock = inventory[inventory["year"] == year].groupby("product_id").agg(
        stockout_days=("stockout_days", "sum"), fill_rate=("fill_rate", "mean"))
    joined = classes.join(stock)
    return joined.groupby("abc").agg(
        skus=("revenue", "size"),
        revenue_share=("revenue_share", "sum"),
        stockout_days=("stockout_days", "mean"),
        fill_rate=("fill_rate", "mean"),
    ).reset_index()


def sku_plan(order_lines: pd.DataFrame, products: pd.DataFrame, inventory: pd.DataFrame, year: int) -> pd.DataFrame:
    """Danh sách mã cho năm sau ``year``: nhóm, nhịp bán, doanh thu và số ngày hết hàng năm ``year``."""
    classes = classify(order_lines, year)
    stock = inventory[inventory["year"] == year].groupby("product_id").agg(
        stockout_days=("stockout_days", "sum"), fill_rate=("fill_rate", "mean"))
    plan = (
        classes.join(stock)
        .join(products.set_index("product_id")[["product_name", "category", "segment", "size", "color"]])
        .reset_index()
    )
    plan["rank"] = np.arange(1, len(plan) + 1)
    return plan
