"""Baseline ngây thơ theo mùa vụ — thước đo "mô hình có đáng công không".

Một mô hình học máy chỉ có giá trị khi thắng được cách dự báo mà ai cũng làm được không cần
huấn luyện: *lấy lại giá trị của cùng ngày năm trước*. Mọi sai số trong backtest đều được so
với baseline này (xem ``skill_vs_naive_pct`` trong ``backtest_metrics.csv``).
"""

from __future__ import annotations

import numpy as np
import pandas as pd

BASELINE_NAME = "seasonal_naive"

#: Số năm tối đa lùi về quá khứ để tìm một ngày có trong lịch sử.
_MAX_YEARS_BACK = 5


def seasonal_naive(history: pd.DataFrame, dates: pd.Series, target: str) -> np.ndarray:
    """Dự báo mỗi ngày bằng giá trị của cùng ngày dương lịch ở năm gần nhất có trong lịch sử.

    Với horizon dài hơn một năm, các ngày vượt quá một năm kể từ cuối lịch sử lùi thêm một năm
    nữa (dự báo tháng 3/2024 từ lịch sử kết thúc 12/2022 dùng tháng 3/2022). Ngày 29/2 dùng
    ngày 28/2 của năm tham chiếu.

    Parameters
    ----------
    history:
        Chuỗi lịch sử có cột ``Date`` và cột mục tiêu; chỉ phần này được phép nhìn thấy.
    dates:
        Các ngày cần dự báo, đều nằm sau ngày cuối của ``history``.
    target:
        Tên cột mục tiêu (``Revenue`` hoặc ``COGS``).
    """
    lookup = history.set_index("Date")[target]
    last_known = lookup.index.max()
    dates = pd.Series(pd.to_datetime(np.asarray(dates))).reset_index(drop=True)
    if (dates <= last_known).any():
        raise ValueError("Baseline chỉ dự báo các ngày nằm sau ngày cuối của lịch sử.")

    values = pd.Series(np.nan, index=dates.index, dtype=float)
    for years_back in range(1, _MAX_YEARS_BACK + 1):
        reference = dates - pd.DateOffset(years=years_back)
        pending = values.isna() & (reference <= last_known)
        values[pending] = lookup.reindex(reference[pending]).to_numpy()
        if not values.isna().any():
            break
    if values.isna().any():
        raise ValueError("Lịch sử không đủ dài để dựng baseline cho toàn bộ các ngày cần dự báo.")
    return values.to_numpy()
