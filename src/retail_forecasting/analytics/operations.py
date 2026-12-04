"""Góc nhìn 5 — Vận hành: "Giao hàng và tồn kho có vấn đề gì?"."""

from __future__ import annotations

import numpy as np
import pandas as pd

DELIVERY_BUCKETS = ("1-2 ngày", "3-5 ngày", "6-7 ngày", "8-14 ngày", "15+ ngày")
INVENTORY_STATES = ("Stockout", "Overstock", "Reorder Needed", "Healthy")


def shipment_facts(
    shipments: pd.DataFrame, orders: pd.DataFrame, geography: pd.DataFrame
) -> pd.DataFrame:
    """Fact giao hàng: thời gian xử lý (đặt → xuất kho), thời gian giao (xuất kho → nhận) và vùng."""
    region = geography.drop_duplicates("zip").set_index("zip")["region"]
    facts = shipments.merge(orders[["order_id", "order_date", "zip"]], on="order_id", how="left")
    facts["processing_days"] = (facts["ship_date"] - facts["order_date"]).dt.days
    facts["delivery_days"] = (facts["delivery_date"] - facts["ship_date"]).dt.days
    facts["total_lead_time"] = facts["processing_days"] + facts["delivery_days"]
    facts["region"] = facts["zip"].map(region)
    facts["delivery_bucket"] = pd.cut(
        facts["delivery_days"], bins=[-1, 2, 5, 7, 14, np.inf], labels=list(DELIVERY_BUCKETS)
    )
    facts["order_year"] = facts["order_date"].dt.year
    return facts


def delivery_buckets(facts: pd.DataFrame) -> pd.DataFrame:
    """Phân bố thời gian giao hàng theo nhóm ngày."""
    buckets = (
        facts.groupby("delivery_bucket", observed=False)
        .size()
        .rename("shipments")
        .reset_index()
    )
    buckets["share_pct"] = buckets["shipments"] / buckets["shipments"].sum() * 100
    return buckets


def delivery_days_distribution(facts: pd.DataFrame) -> pd.DataFrame:
    """Phân bố số ngày giao hàng (xuất kho → nhận), mỗi giá trị ngày một dòng."""
    distribution = (
        facts.groupby("delivery_days").size().rename("shipments").reset_index()
    )
    distribution["share_pct"] = distribution["shipments"] / distribution["shipments"].sum() * 100
    return distribution


def delivery_by_region(facts: pd.DataFrame) -> pd.DataFrame:
    """Thời gian xử lý và giao hàng trung bình theo vùng."""
    return (
        facts.groupby("region")
        .agg(
            shipments=("order_id", "count"),
            processing_days=("processing_days", "mean"),
            delivery_days=("delivery_days", "mean"),
            total_lead_time=("total_lead_time", "mean"),
            shipping_fee=("shipping_fee", "mean"),
        )
        .reset_index()
        .sort_values("total_lead_time", ascending=False)
        .reset_index(drop=True)
    )


def lead_time_by_year(facts: pd.DataFrame) -> pd.DataFrame:
    """Tổng thời gian từ đặt đến nhận hàng, trung bình theo năm."""
    return (
        facts.groupby("order_year")
        .agg(
            shipments=("order_id", "count"),
            processing_days=("processing_days", "mean"),
            delivery_days=("delivery_days", "mean"),
            total_lead_time=("total_lead_time", "mean"),
        )
        .reset_index()
        .rename(columns={"order_year": "year"})
    )


def _inventory_health(inventory: pd.DataFrame) -> np.ndarray:
    """Nhãn sức khoẻ tồn kho; một snapshot có thể bật nhiều cờ nên xét theo mức độ nghiêm trọng."""
    return np.select(
        [
            inventory["stockout_flag"] == 1,
            inventory["overstock_flag"] == 1,
            inventory["reorder_flag"] == 1,
        ],
        list(INVENTORY_STATES[:3]),
        default=INVENTORY_STATES[3],
    )


def inventory_health_by_year(inventory: pd.DataFrame) -> pd.DataFrame:
    """Tỷ trọng snapshot tồn kho theo trạng thái trong mỗi năm."""
    health = inventory.assign(inventory_health=_inventory_health(inventory))
    yearly = health.groupby(["year", "inventory_health"]).size().rename("snapshots").reset_index()
    yearly["share_pct"] = (
        yearly["snapshots"] / yearly.groupby("year")["snapshots"].transform("sum") * 100
    )
    return yearly


def inventory_by_year(inventory: pd.DataFrame) -> pd.DataFrame:
    """Chỉ số tồn kho theo năm. Số ngày tồn dùng trung vị vì phân phối lệch phải rất mạnh."""
    return (
        inventory.groupby("year")
        .agg(
            snapshots=("product_id", "count"),
            stockout_rate_pct=("stockout_flag", lambda flag: flag.mean() * 100),
            overstock_rate_pct=("overstock_flag", lambda flag: flag.mean() * 100),
            fill_rate_pct=("fill_rate", lambda rate: rate.mean() * 100),
            sell_through_pct=("sell_through_rate", lambda rate: rate.mean() * 100),
            median_days_of_supply=("days_of_supply", "median"),
        )
        .reset_index()
    )


def inventory_by_category(inventory: pd.DataFrame) -> pd.DataFrame:
    """Chỉ số tồn kho theo danh mục: tần suất hết hàng, tồn dư, fill rate, sell-through."""
    return (
        inventory.groupby("category")
        .agg(
            snapshots=("product_id", "count"),
            stockout_rate_pct=("stockout_flag", lambda flag: flag.mean() * 100),
            overstock_rate_pct=("overstock_flag", lambda flag: flag.mean() * 100),
            avg_stockout_days=("stockout_days", "mean"),
            fill_rate_pct=("fill_rate", lambda rate: rate.mean() * 100),
            sell_through_pct=("sell_through_rate", lambda rate: rate.mean() * 100),
        )
        .reset_index()
        .sort_values("stockout_rate_pct", ascending=False)
        .reset_index(drop=True)
    )


def stockout_impact(inventory: pd.DataFrame) -> pd.DataFrame:
    """Quan hệ giữa số ngày hết hàng trong tháng và sell-through / fill rate.

    Đây là tương quan, không phải nhân quả: sản phẩm bán chạy vừa có sell-through cao vừa dễ
    hết hàng hơn.
    """
    bins = [-1, 0, 1, 2, 4, 7, np.inf]
    labels = ["0", "1", "2", "3-4", "5-7", "8+"]
    impact = (
        inventory.assign(stockout_bucket=pd.cut(inventory["stockout_days"], bins=bins, labels=labels))
        .groupby("stockout_bucket", observed=False)
        .agg(
            snapshots=("product_id", "count"),
            sell_through_pct=("sell_through_rate", lambda rate: rate.mean() * 100),
            fill_rate_pct=("fill_rate", lambda rate: rate.mean() * 100),
            avg_units_sold=("units_sold", "mean"),
        )
        .reset_index()
    )
    impact["share_pct"] = impact["snapshots"] / impact["snapshots"].sum() * 100
    return impact


def operations_kpis(facts: pd.DataFrame, inventory: pd.DataFrame) -> dict[str, float | int]:
    """Bốn KPI của trang vận hành."""
    return {
        "shipments": int(len(facts)),
        "avg_delivery_days": float(facts["delivery_days"].mean()),
        "avg_processing_days": float(facts["processing_days"].mean()),
        "avg_lead_time_days": float(facts["total_lead_time"].mean()),
        "slow_delivery_pct": float((facts["delivery_days"] >= 6).mean() * 100),
        "stockout_snapshot_pct": float(inventory["stockout_flag"].mean() * 100),
        "overstock_snapshot_pct": float(inventory["overstock_flag"].mean() * 100),
        "both_flags_pct": float(
            ((inventory["stockout_flag"] == 1) & (inventory["overstock_flag"] == 1)).mean() * 100
        ),
        "fill_rate_pct": float(inventory["fill_rate"].mean() * 100),
    }
