"""Nhãn hiển thị tiếng Việt cho các mã kỹ thuật dùng trong báo cáo."""

from __future__ import annotations

#: Nhóm đặc trưng (xem ``features.calendar.FEATURE_GROUPS``) → tên hiển thị.
GROUP_LABELS: dict[str, str] = {
    "Annual seasonality": "Mùa vụ năm",
    "Weekly pattern": "Chu kỳ tuần",
    "Intra-month": "Vị trí trong tháng",
    "Tet": "Tết Âm lịch",
    "Holidays": "Ngày lễ",
    "Promotions": "Khuyến mãi",
    "Trend & regime": "Xu hướng và giai đoạn",
    "Year parity": "Năm chẵn/lẻ",
    "Basic calendar": "Lịch cơ bản",
}


def group_label(group: str) -> str:
    """Tên hiển thị của một nhóm đặc trưng (giữ nguyên nếu chưa có bản dịch)."""
    return GROUP_LABELS.get(group, group)
