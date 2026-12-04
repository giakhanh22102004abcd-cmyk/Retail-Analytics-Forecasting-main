"""Sản phẩm đầu ra của nhánh dự báo và quy ước lưu trên đĩa.

Gom mọi tệp kết quả vào một lớp duy nhất giúp các bước sau (dashboard, notebook, kiểm thử) đọc
lại kết quả mà không cần biết tên tệp hay chạy lại mô hình.

==========================================  ===============================================
Tệp                                         Nội dung
==========================================  ===============================================
``outputs/backtest/backtest_metrics.csv``    MAE, RMSE, R², skill so với baseline
``outputs/backtest/ensemble_weights.csv``    Trọng số ba mô hình và hệ số hiệu chỉnh (dự báo cuối)
``outputs/backtest/blend_by_fold.csv``       Cấu hình ensemble đã dùng để chấm từng fold
``outputs/backtest/oof_predictions.csv``     Dự báo out-of-fold theo ngày
``outputs/backtest/interval_coverage.csv``   Độ phủ đo được của khoảng dự báo trên từng fold
``outputs/forecast/submission_*.csv``        Tệp nộp bài ``Date, Revenue, COGS``
``outputs/forecast/forecast_intervals.csv``  Dự báo kèm cận dưới/cận trên 80% và 95%
``outputs/forecast/forecast_components.csv`` Dự báo của từng mô hình thành phần
``outputs/explain/feature_group_importance`` Tỷ trọng gain và SHAP theo nhóm đặc trưng
==========================================  ===============================================
"""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

import pandas as pd

from retail_forecasting.config import ProjectPaths


def _layout(paths: ProjectPaths) -> dict[str, Path]:
    return {
        "metrics": paths.backtest / "backtest_metrics.csv",
        "blend_config": paths.backtest / "ensemble_weights.csv",
        "blend_by_fold": paths.backtest / "blend_by_fold.csv",
        "oof": paths.backtest / "oof_predictions.csv",
        "interval_coverage": paths.backtest / "interval_coverage.csv",
        "submission": paths.submission_file,
        "intervals": paths.forecast / "forecast_intervals.csv",
        "components": paths.forecast / "forecast_components.csv",
        "importance": paths.explain / "feature_group_importance.csv",
    }


#: Bảng nào có cột ``Date`` cần parse khi đọc lại.
_DATED = ("oof", "submission", "intervals", "components")


@dataclass(frozen=True)
class ForecastArtifacts:
    """Toàn bộ kết quả của nhánh dự báo (backtest → dự báo cuối → giải thích)."""

    metrics: pd.DataFrame
    blend_config: pd.DataFrame
    blend_by_fold: pd.DataFrame
    oof: pd.DataFrame
    interval_coverage: pd.DataFrame
    submission: pd.DataFrame
    intervals: pd.DataFrame
    components: pd.DataFrame
    importance: pd.DataFrame

    def save(self, paths: ProjectPaths) -> list[Path]:
        """Ghi các bảng kết quả ra ``outputs/``; trả về danh sách tệp đã ghi."""
        paths.ensure()
        written = []
        for name, path in _layout(paths).items():
            getattr(self, name).to_csv(path, index=False, date_format="%Y-%m-%d")
            written.append(path)
        return written

    @classmethod
    def load(cls, paths: ProjectPaths) -> ForecastArtifacts:
        """Đọc lại kết quả đã lưu; báo lỗi rõ ràng nếu nhánh dự báo chưa được chạy."""
        layout = _layout(paths)
        missing = [str(path) for path in layout.values() if not path.exists()]
        if missing:
            raise FileNotFoundError(
                "Chưa có kết quả dự báo. Hãy chạy `python -m retail_forecasting forecast` trước. "
                f"Thiếu: {missing}"
            )
        return cls(
            **{
                name: pd.read_csv(path, parse_dates=["Date"] if name in _DATED else None)
                for name, path in layout.items()
            }
        )
