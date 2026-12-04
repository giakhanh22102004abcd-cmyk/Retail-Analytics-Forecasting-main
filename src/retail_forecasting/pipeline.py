"""Điều phối pipeline: bốn giai đoạn độc lập, chạy riêng lẻ hoặc nối tiếp.

==============  ==========================================  =============================
Giai đoạn       Việc làm                                    Đầu ra
==============  ==========================================  =============================
``validate``    Đọc và kiểm định dữ liệu thô                (báo cáo trên màn hình)
``analytics``   13 bảng thô → bảng mart năm góc nhìn        ``data/processed/``
``forecast``    Backtest → dự báo cuối → giải thích mô hình ``outputs/``
``dashboard``   Đóng gói mart + kết quả dự báo cho web      ``web/data/dashboard-data.js``
==============  ==========================================  =============================

Ngoài bốn giai đoạn trên còn lệnh ``sql``: chạy lại các phân tích chính bằng SQL thuần trên
SQLite để đối chiếu độc lập với các bảng mart (kết quả ghi vào ``outputs/sql/``).

Mỗi giai đoạn chỉ phụ thuộc vào dữ liệu thô và các tệp do giai đoạn trước ghi ra, nên có thể
chạy lại một giai đoạn mà không phải chạy lại toàn bộ.
"""

from __future__ import annotations

import logging
import time
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path

import pandas as pd

from retail_forecasting.analytics import AnalyticsMarts, build_marts
from retail_forecasting.artifacts import ForecastArtifacts
from retail_forecasting.config import MODEL_SETTINGS, ProjectPaths
from retail_forecasting.data import (
    RawTables,
    load_raw_tables,
    load_sales,
    load_submission_template,
    validate_submission,
)
from retail_forecasting.evaluation import (
    ENSEMBLE_NAME,
    SKILL_COLUMN,
    backtest,
    forecast_intervals,
    interval_coverage,
    interval_ratios,
)
from retail_forecasting.explain import explain_models
from retail_forecasting.forecasting import fit_predict_submission
from retail_forecasting.reporting import build_payload, write_payload
from retail_forecasting.sql import run_queries

LOGGER = logging.getLogger("retail_forecasting")


@contextmanager
def _stage(name: str) -> Iterator[None]:
    """Ghi log lúc bắt đầu/kết thúc một giai đoạn kèm thời gian chạy."""
    LOGGER.info("▶ %s", name)
    started = time.perf_counter()
    yield
    LOGGER.info("✔ %s — %.1f giây", name, time.perf_counter() - started)


def _relative(path: Path, paths: ProjectPaths) -> str:
    try:
        return path.relative_to(paths.root).as_posix()
    except ValueError:
        return path.as_posix()


def run_validation(paths: ProjectPaths) -> tuple[pd.DataFrame, pd.DataFrame]:
    """Giai đoạn 1 — đọc và kiểm định ``sales.csv`` cùng tệp mẫu nộp bài."""
    with _stage("Kiểm định dữ liệu"):
        sales = load_sales(paths.raw)
        template = load_submission_template(paths.raw)
        LOGGER.info(
            "  Lịch sử: %s → %s (%d ngày, liên tục, không thiếu giá trị)",
            sales["Date"].min().date(),
            sales["Date"].max().date(),
            len(sales),
        )
        LOGGER.info(
            "  Cần dự báo: %s → %s (%d ngày)",
            template["Date"].min().date(),
            template["Date"].max().date(),
            len(template),
        )
    return sales, template


def run_analytics(paths: ProjectPaths, tables: RawTables | None = None) -> AnalyticsMarts:
    """Giai đoạn 2 — dựng các bảng mart phân tích và ghi ra ``data/processed/``."""
    with _stage("Phân tích kinh doanh"):
        tables = tables or load_raw_tables(paths.raw)
        marts = build_marts(tables)
        written = marts.save(paths.processed)
        LOGGER.info(
            "  %d bảng mart + KPI → %s/", len(written) - 1, _relative(paths.processed, paths)
        )
    return marts


def run_forecast(
    paths: ProjectPaths,
    sales: pd.DataFrame | None = None,
    template: pd.DataFrame | None = None,
    blend_selection: str = MODEL_SETTINGS.blend_selection,
) -> ForecastArtifacts:
    """Giai đoạn 3 — backtest, huấn luyện lại trên toàn bộ lịch sử, dự báo và giải thích."""
    if sales is None or template is None:
        sales, template = run_validation(paths)

    with _stage(f"Backtest theo thời gian (chọn ensemble: {blend_selection})"):
        result = backtest(sales, blend_selection=blend_selection)
        ensemble = result.metrics[result.metrics["model"] == ENSEMBLE_NAME]
        for row in ensemble.itertuples():
            LOGGER.info(
                "  %-18s %-8s MAE %12s   R² %.3f   so với baseline %+.1f%%",
                row.fold,
                row.target,
                f"{row.MAE:,.0f}",
                row.R2,
                -getattr(row, SKILL_COLUMN),
            )

    with _stage("Dự báo cuối và khoảng dự báo"):
        forecast = fit_predict_submission(sales, template, result.blend_config)
        validate_submission(forecast.submission, template)
        coverage = interval_coverage(result.oof)
        intervals = forecast_intervals(
            forecast.submission, interval_ratios(result.oof, result.blend_config)
        )
        for level, part in coverage.groupby("level"):
            LOGGER.info(
                "  Khoảng %.0f%%: độ phủ đo được %.1f%% – %.1f%% trên các fold",
                level * 100,
                part["coverage_pct"].min(),
                part["coverage_pct"].max(),
            )

    with _stage("Giải thích mô hình"):
        importance = explain_models(forecast.fitted_models, forecast.test_features)

    artifacts = ForecastArtifacts(
        metrics=result.metrics,
        blend_config=result.blend_config,
        blend_by_fold=result.blend_by_fold,
        oof=result.oof,
        interval_coverage=coverage,
        submission=forecast.submission,
        intervals=intervals,
        components=forecast.components,
        importance=importance,
    )
    for path in artifacts.save(paths):
        LOGGER.info("  → %s", _relative(path, paths))
    return artifacts


def run_dashboard(
    paths: ProjectPaths,
    marts: AnalyticsMarts | None = None,
    artifacts: ForecastArtifacts | None = None,
    sales: pd.DataFrame | None = None,
) -> Path:
    """Giai đoạn 4 — đóng gói dữ liệu cho giao diện web."""
    artifacts = artifacts or ForecastArtifacts.load(paths)
    sales = sales if sales is not None else load_sales(paths.raw)
    marts = marts or run_analytics(paths)
    with _stage("Đóng gói dữ liệu dashboard"):
        target = write_payload(
            build_payload(marts, sales, artifacts), paths.web_data / "dashboard-data.js"
        )
        LOGGER.info(
            "  → %s (%.0f KB)", _relative(target, paths), target.stat().st_size / 1024
        )
    return target


def run_sql(paths: ProjectPaths, tables: RawTables | None = None) -> list[Path]:
    """Lệnh phụ — chạy các truy vấn trong ``sql/`` trên SQLite và ghi kết quả ra ``outputs/sql/``."""
    with _stage("Phân tích bằng SQL"):
        tables = tables or load_raw_tables(paths.raw)
        paths.ensure()
        written = []
        for name, frame in run_queries(tables, paths.sql_queries).items():
            target = paths.sql_results / f"{name}.csv"
            frame.to_csv(target, index=False)
            written.append(target)
            LOGGER.info("  %-28s %5d dòng → %s", name, len(frame), _relative(target, paths))
    return written


def run_pipeline(
    paths: ProjectPaths | None = None,
    blend_selection: str = MODEL_SETTINGS.blend_selection,
) -> ForecastArtifacts:
    """Chạy trọn bốn giai đoạn theo thứ tự và trả về kết quả dự báo."""
    paths = paths or ProjectPaths()
    paths.ensure()
    sales, template = run_validation(paths)
    marts = run_analytics(paths)
    artifacts = run_forecast(paths, sales, template, blend_selection=blend_selection)
    run_dashboard(paths, marts, artifacts, sales)
    LOGGER.info("Hoàn tất. Mở web/index.html để xem dashboard.")
    return artifacts
