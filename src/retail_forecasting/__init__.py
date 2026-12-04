"""Fashion Retail Forecasting.

Gói mã nguồn gồm hai phần bổ trợ cho nhau:

* **Phân tích kinh doanh** (``analytics``): biến 13 bảng dữ liệu thô thành các bảng tổng hợp
  cho năm góc nhìn — doanh thu, khách hàng, sản phẩm, marketing, vận hành.
* **Dự báo** (``features`` → ``models`` → ``evaluation`` → ``ensemble`` → ``forecasting``):
  dự báo đồng thời ``Revenue`` và ``COGS`` cho 548 ngày bằng đặc trưng thuần lịch.

Điểm vào chính là :func:`retail_forecasting.pipeline.run_pipeline` hoặc lệnh
``python -m retail_forecasting``.
"""

from retail_forecasting.config import TARGETS, ProjectPaths

__version__ = "2.0.0"

__all__ = ["TARGETS", "ProjectPaths", "__version__"]
