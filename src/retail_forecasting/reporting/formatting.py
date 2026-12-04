"""Định dạng số theo quy ước tiếng Việt (dấu chấm ngăn nghìn, dấu phẩy thập phân)."""

from __future__ import annotations

_UNITS = ((1e9, "tỷ"), (1e6, "triệu"), (1e3, "nghìn"))


def number(value: float, decimals: int = 0) -> str:
    """``1234567.8`` → ``"1.234.568"``; ``decimals=1`` → ``"1.234.567,8"``."""
    text = f"{value:,.{decimals}f}"
    return text.replace(",", " ").replace(".", ",").replace(" ", ".")


def compact(value: float, decimals: int = 2) -> str:
    """Rút gọn theo đơn vị đọc số tiếng Việt: ``1169748831`` → ``"1,17 tỷ"``."""
    magnitude = abs(value)
    for threshold, unit in _UNITS:
        if magnitude >= threshold:
            return f"{number(value / threshold, decimals)} {unit}"
    return number(value, 0)


def percent(value: float, decimals: int = 1, signed: bool = False) -> str:
    """``12.148`` → ``"12,1%"``; ``signed=True`` thêm dấu ``+`` cho giá trị dương."""
    sign = "+" if signed and value > 0 else ""
    return f"{sign}{number(value, decimals)}%"
