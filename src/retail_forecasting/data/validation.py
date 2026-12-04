"""Kiểm định dữ liệu đầu vào và tệp dự báo đầu ra.

Pipeline dừng ngay (fail-fast) khi dữ liệu vi phạm giả định, thay vì âm thầm tạo ra dự báo sai.
"""

from __future__ import annotations

import pandas as pd

from retail_forecasting.config import FORECAST_HORIZON_DAYS, TARGETS

EXPECTED_COLUMNS = ["Date", *TARGETS]


class DataValidationError(ValueError):
    """Dữ liệu không thoả giả định của pipeline."""


def _check_columns(frame: pd.DataFrame, name: str) -> None:
    if frame.columns.tolist() != EXPECTED_COLUMNS:
        raise DataValidationError(
            f"{name} phải có đúng các cột {EXPECTED_COLUMNS}, nhận được {frame.columns.tolist()}."
        )


def validate_sales(sales: pd.DataFrame) -> pd.DataFrame:
    """Kiểm định chuỗi doanh thu ngày và trả về bản đã sắp xếp theo thời gian.

    Các giả định được kiểm tra:

    * đúng schema ``Date, Revenue, COGS``;
    * không trùng ngày, không thiếu giá trị;
    * mục tiêu dương tuyệt đối (mô hình học trên ``log(y)``);
    * chuỗi liên tục từng ngày, không có khoảng trống.
    """
    _check_columns(sales, "sales.csv")
    if sales["Date"].duplicated().any():
        raise DataValidationError("sales.csv chứa ngày bị trùng.")
    if sales[list(TARGETS)].isna().any().any():
        raise DataValidationError("sales.csv thiếu giá trị ở biến mục tiêu.")
    if (sales[list(TARGETS)] <= 0).any().any():
        raise DataValidationError("Mô hình log-target yêu cầu Revenue và COGS dương tuyệt đối.")

    sales = sales.sort_values("Date").reset_index(drop=True)
    expected_dates = pd.date_range(sales["Date"].min(), sales["Date"].max(), freq="D")
    if not sales["Date"].equals(pd.Series(expected_dates, name="Date")):
        raise DataValidationError("sales.csv phải là một chuỗi ngày liên tục, không khoảng trống.")
    return sales


def validate_submission_template(template: pd.DataFrame) -> pd.DataFrame:
    """Kiểm định tệp mẫu nộp bài: đúng schema và đủ số ngày dự báo."""
    _check_columns(template, "sample_submission.csv")
    if len(template) != FORECAST_HORIZON_DAYS:
        raise DataValidationError(
            f"Cần {FORECAST_HORIZON_DAYS} dòng dự báo, nhận được {len(template)}."
        )
    if template["Date"].duplicated().any():
        raise DataValidationError("sample_submission.csv chứa ngày bị trùng.")
    return template


def validate_submission(submission: pd.DataFrame, template: pd.DataFrame) -> None:
    """Kiểm tra tệp dự báo cuối: đúng schema, đúng ngày, không NaN, không giá trị âm."""
    _check_columns(submission, "submission")
    if len(submission) != len(template):
        raise DataValidationError(
            f"Submission có {len(submission)} dòng, mẫu yêu cầu {len(template)} dòng."
        )
    same_dates = pd.to_datetime(submission["Date"]).reset_index(drop=True).equals(
        pd.to_datetime(template["Date"]).reset_index(drop=True)
    )
    if not same_dates:
        raise DataValidationError("Ngày trong submission không khớp tệp mẫu.")
    values = submission[list(TARGETS)]
    if values.isna().any().any():
        raise DataValidationError("Submission chứa giá trị NaN.")
    if (values < 0).any().any():
        raise DataValidationError("Submission chứa giá trị âm.")
