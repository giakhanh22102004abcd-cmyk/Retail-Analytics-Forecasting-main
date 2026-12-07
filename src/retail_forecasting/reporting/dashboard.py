"""Đóng gói dữ liệu cho giao diện web.

Dashboard là trang tĩnh, không có máy chủ: toàn bộ dữ liệu được ghi thành **một** tệp
``web/data/dashboard-data.js`` gán biến toàn cục ``window.DASHBOARD_DATA``. Cách này cho phép mở
``web/index.html`` trực tiếp từ ổ đĩa (giao thức ``file://`` không cho ``fetch`` tệp JSON).

Chỉ dữ liệu đã tổng hợp được đưa lên web — không có dòng giao dịch hay thông tin khách hàng nào
(danh sách khách ưu tiên chỉ ghi ra ``data/processed/``; mã hàng thì được đưa lên vì không phải
dữ liệu cá nhân).
"""

from __future__ import annotations

import json
import math
from datetime import date
from pathlib import Path

import numpy as np
import pandas as pd

from retail_forecasting.analytics import AnalyticsMarts
from retail_forecasting.artifacts import ForecastArtifacts
from retail_forecasting.config import DEFAULT_FOLDS, MODEL_SETTINGS, PROMO_SCHEDULE, TARGETS
from retail_forecasting.evaluation import (
    ENSEMBLE_NAME,
    FINAL_CONFIG_LABEL,
    SKILL_COLUMN,
    interval_ratios,
    level_suffix,
)
from retail_forecasting.features import build_features
from retail_forecasting.models import BASELINE_NAME
from retail_forecasting.reporting.insights import build_insights
from retail_forecasting.reporting.labels import GROUP_LABELS

GLOBAL_NAME = "DASHBOARD_DATA"


# --------------------------------------------------------------------------- #
# Chuyển DataFrame → cấu trúc JSON gọn
# --------------------------------------------------------------------------- #


def _clean(value: object, decimals: int) -> object:
    """Chuẩn hoá một giá trị về kiểu JSON: làm tròn số thực, NaN → ``None``."""
    if isinstance(value, (bool, np.bool_)):
        return bool(value)
    if isinstance(value, (int, np.integer)):
        return int(value)
    if isinstance(value, (float, np.floating)):
        if math.isnan(value) or math.isinf(value):
            return None
        return round(float(value), decimals)
    if isinstance(value, (pd.Timestamp, date)):
        return value.strftime("%Y-%m-%d")
    if value is None or value is pd.NA:
        return None
    return str(value)


def _records(frame: pd.DataFrame, columns: list[str] | None = None, decimals: int = 10) -> list:
    """Danh sách bản ghi ``[{cột: giá trị}]`` — dùng cho các bảng nhỏ.

    Giữ 10 chữ số thập phân, chỉ để bỏ phần sai số dấu phẩy động: giao diện tự làm tròn khi hiển
    thị, nên làm tròn sớm ở đây sẽ thành làm tròn hai lần. Ví dụ 3,394993 giữ 4 chữ số thành 3,395
    rồi hiển thị 3,40 thay vì 3,39; giữ 2 chữ số, −3,3495 thành −3,35 rồi hiển thị −3,4 thay vì −3,3.
    """
    frame = frame if columns is None else frame[columns]
    return [
        {column: _clean(value, decimals) for column, value in zip(frame.columns, row)}
        for row in frame.itertuples(index=False, name=None)
    ]


def _sku_columns(plan: pd.DataFrame) -> dict[str, list]:
    """Danh sách mã cho năm tới ở dạng cột, làm tròn vừa đủ để hiển thị."""
    frame = plan[["rank", "product_id", "product_name", "category", "size", "color", "abc", "pattern",
                  "revenue", "revenue_share", "units", "selling_weeks", "stockout_days"]].copy()
    frame["revenue"] = frame["revenue"].round(0)
    frame["revenue_share"] = (frame["revenue_share"] * 100).round(4)
    return _columns(frame, decimals=4)


def _columns(frame: pd.DataFrame, decimals: int = 0) -> dict[str, list]:
    """Dạng cột ``{cột: [giá trị]}`` — gọn hơn nhiều cho chuỗi dài theo ngày."""
    return {
        column: [_clean(value, decimals) for value in frame[column]] for column in frame.columns
    }


# --------------------------------------------------------------------------- #
# Tóm tắt nhánh dự báo
# --------------------------------------------------------------------------- #


def _forecast_monthly(submission: pd.DataFrame) -> pd.DataFrame:
    monthly = (
        submission.assign(year_month=submission["Date"].dt.to_period("M"))
        .groupby("year_month")
        .agg(revenue=("Revenue", "sum"), cogs=("COGS", "sum"), days=("Revenue", "count"))
        .reset_index()
    )
    monthly["avg_daily_revenue"] = monthly["revenue"] / monthly["days"]
    monthly["gross_margin_pct"] = (monthly["revenue"] - monthly["cogs"]) / monthly["revenue"] * 100
    monthly["is_full_month"] = monthly["days"] == monthly["year_month"].dt.days_in_month
    monthly["year_month"] = monthly["year_month"].astype(str)
    return monthly


def _month_label(year_month: str) -> str:
    year, month = year_month.split("-")
    return f"{int(month)}/{year}"


def _evaluation_summary(artifacts: ForecastArtifacts) -> dict:
    """Tóm tắt backtest qua các fold: sai số ensemble, mức thắng baseline và thắng LightGBM.

    ``out_of_sample`` cho biết điểm ensemble của mọi fold có được chấm bằng cấu hình chọn trên
    các fold khác hay không (leave-one-fold-out); nếu không, phần nhận định phải nói rõ.
    """
    metrics, oof = artifacts.metrics, artifacts.oof
    scored = artifacts.blend_by_fold[artifacts.blend_by_fold["applied_to"] != FINAL_CONFIG_LABEL]
    summary: dict = {
        "folds": int(metrics["fold"].nunique()),
        "out_of_sample": bool(scored["out_of_sample"].all()),
    }
    for target in TARGETS:
        scope = metrics[metrics["target"] == target]
        mae = scope.pivot(index="fold", columns="model", values="MAE")
        ensemble = scope[scope["model"] == ENSEMBLE_NAME].set_index("fold")
        actual_mean = oof[oof["target"] == target].groupby("fold")["actual"].mean()
        summary[target] = {
            "mae_min": float(ensemble["MAE"].min()),
            "mae_max": float(ensemble["MAE"].max()),
            "mae_mean": float(ensemble["MAE"].mean()),
            "mae_pct_of_mean": float((ensemble["MAE"] / actual_mean).mean() * 100),
            "r2_min": float(ensemble["R2"].min()),
            "r2_max": float(ensemble["R2"].max()),
            "skill_min": float(ensemble[SKILL_COLUMN].min()),
            "skill_max": float(ensemble[SKILL_COLUMN].max()),
            "skill_mean": float(ensemble[SKILL_COLUMN].mean()),
            "naive_mae_mean": float(mae[BASELINE_NAME].mean()),
            "lightgbm_mae_mean": float(mae["lightgbm"].mean()),
            "ensemble_wins": int((mae[ENSEMBLE_NAME] < mae["lightgbm"]).sum()),
        }
    return summary


def _interval_summary(artifacts: ForecastArtifacts) -> dict:
    """Độ rộng của khoảng dự báo (phần trăm quanh dự báo điểm) và độ phủ đo được trên các fold."""
    ratios = interval_ratios(artifacts.oof, artifacts.blend_config)
    coverage = artifacts.interval_coverage
    summary: dict = {
        "levels": [int(level_suffix(level)) for level in sorted(ratios["level"].unique())],
        "out_of_sample": bool(coverage["out_of_sample"].all()),
        "coverage": {},
    }
    for level, part in coverage.groupby("level"):
        summary["coverage"][level_suffix(level)] = {
            "min": float(part["coverage_pct"].min()),
            "max": float(part["coverage_pct"].max()),
        }
    for target in TARGETS:
        summary[target] = {
            level_suffix(row.level): {
                "lower_pct": float((row.lower_ratio - 1) * 100),
                "upper_pct": float((row.upper_ratio - 1) * 100),
            }
            for row in ratios[ratios["target"] == target].itertuples()
        }
    return summary


def _daily_payload(artifacts: ForecastArtifacts) -> dict[str, list]:
    """Dự báo theo ngày kèm cận dưới/cận trên của từng mức tin cậy, dạng cột."""
    daily = artifacts.submission.rename(
        columns={"Date": "date", "Revenue": "revenue", "COGS": "cogs"}
    )[["date", "revenue", "cogs"]]
    for target, part in artifacts.intervals.groupby("target", sort=False):
        bounds = part.drop(columns=["Date", "target", "forecast"])
        for column in bounds.columns:
            daily[f"{target.lower()}_{column}"] = bounds[column].to_numpy()
    return _columns(daily)


def forecast_summary(sales: pd.DataFrame, artifacts: ForecastArtifacts) -> dict:
    """Các con số tóm tắt của nhánh dự báo, dùng cho thẻ KPI và phần nhận định."""
    submission = artifacts.submission
    monthly = _forecast_monthly(submission)
    full_months = monthly[monthly["is_full_month"]]
    peak = full_months.loc[full_months["avg_daily_revenue"].idxmax()]
    trough = full_months.loc[full_months["avg_daily_revenue"].idxmin()]

    latest_year = int(sales["Date"].dt.year.max())
    latest_revenue = sales.loc[sales["Date"].dt.year == latest_year, "Revenue"].sum()
    first_forecast_year = submission[submission["Date"].dt.year == latest_year + 1]
    revenue_next = first_forecast_year["Revenue"].sum()
    cogs_next = first_forecast_year["COGS"].sum()

    # Tháng nằm trọn trong chương trình giảm sâu nhất của năm lẻ (nếu giai đoạn dự báo có).
    deepest = max(PROMO_SCHEDULE, key=lambda promo: promo.discount)
    blowout_month = None
    if deepest.recurrence == "odd":
        candidates = monthly[
            monthly["year_month"].str.endswith(f"-{deepest.start_month + 1:02d}")
            & (monthly["year_month"].str[:4].astype(int) % 2 == 1)
        ]
        if not candidates.empty:
            row = candidates.iloc[0]
            blowout_month = {
                "year_month": row["year_month"],
                "label": _month_label(row["year_month"]),
                "gross_margin_pct": float(row["gross_margin_pct"]),
            }

    return {
        "horizon_days": int(len(submission)),
        "n_features": int(build_features(submission["Date"].head(1)).shape[1]),
        "start": submission["Date"].min().strftime("%Y-%m-%d"),
        "end": submission["Date"].max().strftime("%Y-%m-%d"),
        "total_revenue": float(submission["Revenue"].sum()),
        "total_cogs": float(submission["COGS"].sum()),
        "total_margin_pct": float(
            (submission["Revenue"].sum() - submission["COGS"].sum())
            / submission["Revenue"].sum()
            * 100
        ),
        "forecast_year": latest_year + 1,
        "revenue_2023": float(revenue_next),
        "cogs_2023": float(cogs_next),
        "margin_2023_pct": float((revenue_next - cogs_next) / revenue_next * 100),
        "revenue_2023_vs_latest_pct": float((revenue_next / latest_revenue - 1) * 100),
        "peak_month": _month_label(peak["year_month"]),
        "trough_month": _month_label(trough["year_month"]),
        "peak_to_trough": float(peak["avg_daily_revenue"] / trough["avg_daily_revenue"]),
        "blowout_month": blowout_month,
        "evaluation": _evaluation_summary(artifacts),
        "intervals": _interval_summary(artifacts),
    }


def _oof_payload(oof: pd.DataFrame) -> dict:
    """Dự báo out-of-fold theo cấu trúc ``{fold: {date: [...], target: {chuỗi: [...]}}}``.

    Chỉ gồm hai chuỗi mà biểu đồ backtest vẽ: thực tế và ensemble. Dự báo theo ngày của từng mô
    hình không được vẽ (sai số của chúng nằm trong ``metrics``), còn chuỗi baseline chép đúng giá
    trị thực của năm trước, nên cả hai không được đưa lên web.
    """
    series = ["actual", ENSEMBLE_NAME]
    payload: dict = {}
    for fold, fold_frame in oof.groupby("fold", sort=False):
        entry: dict = {}
        for target, frame in fold_frame.groupby("target", sort=False):
            entry.setdefault("date", [day.strftime("%Y-%m-%d") for day in frame["Date"]])
            entry[target] = {name: [_clean(v, 0) for v in frame[name]] for name in series}
        payload[fold] = entry
    return payload


# --------------------------------------------------------------------------- #
# Payload
# --------------------------------------------------------------------------- #


def build_payload(
    marts: AnalyticsMarts, sales: pd.DataFrame, artifacts: ForecastArtifacts
) -> dict:
    """Ghép toàn bộ dữ liệu của dashboard thành một cấu trúc JSON-serializable."""
    tables = marts.tables
    summary = forecast_summary(sales, artifacts)

    return {
        "meta": {
            "generated_on": date.today().isoformat(),
            "history_start": sales["Date"].min().strftime("%Y-%m-%d"),
            "history_end": sales["Date"].max().strftime("%Y-%m-%d"),
            "row_counts": marts.row_counts,
        },
        "kpis": marts.kpis,
        "revenue": {
            "monthly": _records(
                tables["revenue_monthly"],
                ["year_month", "revenue", "cogs", "gross_profit", "gross_margin_pct"],
            ),
            "annual": _records(tables["revenue_annual"]),
            "category_share": _records(tables["revenue_category_share"]),
            "seasonality": {
                key: _records(tables[f"seasonality_{key}"]) for key in ("month", "dow", "day")
            },
        },
        "customers": {
            "segments": _records(tables["customer_segments"]),
            "cohort_by_year": _records(tables["customer_cohort_by_year"]),
            "activity_by_year": _records(tables["customer_activity_by_year"]),
            "channel_value": _records(tables["customer_channel_value"]),
        },
        "products": {
            "category_performance": _records(tables["product_category_performance"]),
            "return_matrix": _records(tables["product_return_matrix"]),
            "return_reasons": _records(tables["product_return_reasons"]),
            "rating_trend": _records(tables["product_rating_trend"]),
            "ranking": _records(tables["product_ranking"]),
        },
        "marketing": {
            "promo_margin_by_year": _records(tables["marketing_promo_margin_by_year"]),
            "promo_campaigns": _records(tables["marketing_promo_campaigns"]),
            "promo_aov": _records(tables["marketing_promo_aov"]),
            "channel_aov": _records(tables["marketing_channel_aov"]),
            "source_share": _records(tables["marketing_source_share"]),
            "conversion_by_year": _records(tables["marketing_conversion_by_year"]),
        },
        "operations": {
            "delivery_days": _records(tables["operations_delivery_days"]),
            "delivery_by_region": _records(tables["operations_delivery_by_region"]),
            "inventory_by_year": _records(tables["operations_inventory_by_year"]),
            "inventory_by_category": _records(tables["operations_inventory_by_category"]),
            "stockout_impact": _records(tables["operations_stockout_impact"]),
        },
        "priority": {
            "backtest": _records(tables["customer_priority_backtest"]),
            "check": _records(tables["customer_priority_check"]),
            "plan": _records(tables["customer_priority_plan"]),
        },
        "assortment": {
            "persistence": _records(tables["product_abc_persistence"]),
            "forecastability": _records(tables["product_forecastability"]),
            "stockouts": _records(tables["product_stockout_by_class"]),
            "skus": _sku_columns(tables["product_sku_plan"]),
        },
        "forecast": {
            "summary": summary,
            "daily": _daily_payload(artifacts),
            "monthly": _records(_forecast_monthly(artifacts.submission)),
            "metrics": _records(artifacts.metrics),
            "weights": _records(artifacts.blend_config),
            "blend_by_fold": _records(artifacts.blend_by_fold),
            "coverage": _records(artifacts.interval_coverage),
            "oof": _oof_payload(artifacts.oof),
            "importance": _records(artifacts.importance),
            "group_labels": GROUP_LABELS,
            "folds": [
                {
                    "name": fold.name,
                    "train_end": fold.train_end,
                    "valid_start": fold.valid_start,
                    "valid_end": fold.valid_end,
                    "purpose": fold.purpose,
                }
                for fold in DEFAULT_FOLDS
            ],
            "models": {
                BASELINE_NAME: (
                    "Baseline không cần huấn luyện: lấy lại giá trị của cùng ngày năm trước"
                ),
                "ridge": f"Ridge (alpha = {MODEL_SETTINGS.ridge_alpha:g}) trên đặc trưng chuẩn hoá",
                "lightgbm": (
                    f"LightGBM, {MODEL_SETTINGS.lightgbm['n_estimators']} cây, "
                    "hàm mất mát L1, có trọng số theo giai đoạn"
                ),
                "seasonal": (
                    f"Hồi quy mùa vụ–lịch (alpha = {MODEL_SETTINGS.seasonal_alpha:g}), "
                    "chỉ dùng nhóm đặc trưng chu kỳ"
                ),
                ENSEMBLE_NAME: "Trộn có trọng số ba mô hình + hiệu chỉnh mức",
            },
        },
        "insights": build_insights(marts, summary),
    }


def write_payload(payload: dict, path: Path) -> Path:
    """Ghi payload thành tệp JavaScript gán ``window.DASHBOARD_DATA``."""
    path.parent.mkdir(parents=True, exist_ok=True)
    body = json.dumps(payload, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
    path.write_text(
        "// Tệp sinh tự động bởi `python -m retail_forecasting dashboard` — không sửa tay.\n"
        f"window.{GLOBAL_NAME} = {body};\n",
        encoding="utf-8",
    )
    return path
