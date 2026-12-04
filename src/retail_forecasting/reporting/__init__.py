"""Tầng trình bày: đóng gói kết quả cho dashboard web và sinh nhận định từ số liệu."""

from retail_forecasting.reporting.dashboard import build_payload, forecast_summary, write_payload
from retail_forecasting.reporting.insights import build_insights
from retail_forecasting.reporting.references import DESIGN_PRINCIPLES

__all__ = [
    "DESIGN_PRINCIPLES",
    "build_insights",
    "build_payload",
    "forecast_summary",
    "write_payload",
]
