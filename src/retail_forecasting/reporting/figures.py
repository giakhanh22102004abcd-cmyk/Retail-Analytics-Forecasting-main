"""Biểu đồ tĩnh (matplotlib) cho notebook báo cáo.

Dùng cùng ngôn ngữ thị giác với dashboard web: một trục tung cho mỗi biểu đồ, nét mảnh, lưới lùi
về sau, màu gắn với thực thể (doanh thu luôn là xanh, giá vốn luôn là cam, mỗi mô hình một màu) và
chữ luôn dùng màu mực. ``matplotlib`` chỉ được import khi gọi các hàm trong module này, nên pipeline không phụ
thuộc vào nó.
"""

from __future__ import annotations

from typing import TYPE_CHECKING

import pandas as pd

from retail_forecasting.reporting.formatting import compact, percent
from retail_forecasting.reporting.labels import group_label

if TYPE_CHECKING:  # pragma: no cover
    from matplotlib.axes import Axes
    from matplotlib.figure import Figure

#: Bảng màu phân loại — cùng thứ tự với ``--series-1..4`` trong ``web/assets/css/styles.css``.
SERIES = ("#257de0", "#f47230", "#00b894", "#f2a600")
POSITIVE, NEGATIVE = "#257de0", "#ec4647"
INK, INK_SECONDARY, GRID, AXIS = "#191919", "#666666", "#e7e7e7", "#c2c2c2"
#: Phông chữ ưu tiên (đều có đủ dấu tiếng Việt); phông đầu tiên đã cài sẽ được dùng.
FONT_PREFERENCE = ("Segoe UI", "Helvetica Neue", "Arial")

MODEL_LABELS = {
    "ridge": "Ridge",
    "lightgbm": "LightGBM",
    "seasonal": "Mùa vụ–lịch",
    "ensemble_calibrated": "Ensemble",
}
#: Mỗi mô hình giữ một màu ở mọi biểu đồ, như ``MODELS`` trong ``web/assets/js/pages.js``:
#: ensemble mang màu 2 (cam), cùng màu với đường "Ensemble" và đường "Dự báo".
MODEL_COLORS = {
    "ridge": SERIES[0],
    "lightgbm": SERIES[3],
    "seasonal": SERIES[2],
    "ensemble_calibrated": SERIES[1],
}
#: Baseline là mốc tham chiếu chứ không phải một mô hình → màu mực trung tính, không thuộc bảng màu.
BASELINE_KEY, BASELINE_LABEL, BASELINE_COLOR = "seasonal_naive", "Baseline năm trước", INK_SECONDARY


def apply_style() -> None:
    """Thiết lập kiểu chung cho mọi biểu đồ (gọi một lần ở đầu notebook)."""
    import matplotlib as mpl
    from matplotlib import font_manager

    # Chỉ chọn phông đã cài: liệt kê phông không có khiến matplotlib cảnh báo ở mỗi lần vẽ chữ.
    installed = {font.name for font in font_manager.fontManager.ttflist}
    family = next((name for name in FONT_PREFERENCE if name in installed), "DejaVu Sans")

    mpl.rcParams.update(
        {
            "figure.figsize": (10, 4.2),
            "figure.dpi": 110,
            "figure.facecolor": "white",
            "axes.facecolor": "white",
            "font.family": family,
            "font.size": 10,
            "text.color": INK,
            "axes.titlesize": 12,
            "axes.titleweight": "bold",
            "axes.titlelocation": "left",
            "axes.titlepad": 12,
            "axes.labelcolor": INK_SECONDARY,
            "axes.edgecolor": AXIS,
            "axes.linewidth": 0.8,
            "axes.spines.top": False,
            "axes.spines.right": False,
            "axes.spines.left": False,
            "axes.grid": True,
            "axes.grid.axis": "y",
            "axes.axisbelow": True,
            "grid.color": GRID,
            "grid.linewidth": 0.8,
            "xtick.color": INK_SECONDARY,
            "ytick.color": INK_SECONDARY,
            "xtick.major.size": 0,
            "ytick.major.size": 0,
            "lines.linewidth": 2,
            "lines.solid_capstyle": "round",
            "legend.frameon": False,
            "legend.fontsize": 9.5,
        }
    )


def _axes(title: str, figsize: tuple[float, float] | None = None) -> tuple[Figure, Axes]:
    import matplotlib.pyplot as plt

    figure, axes = plt.subplots(figsize=figsize)
    axes.set_title(title, loc="left")
    return figure, axes


def _money_axis(axes: Axes, axis: str = "y") -> None:
    from matplotlib.ticker import FuncFormatter

    def tick(value: float, _position: int) -> str:
        # Nhãn trục gọn: "250 triệu" thay vì "250,0 triệu".
        return compact(value, 1).replace(",0 ", " ") if value else "0"

    target = axes.yaxis if axis == "y" else axes.xaxis
    target.set_major_formatter(FuncFormatter(tick))


def _percent_axis(axes: Axes, axis: str = "y") -> None:
    from matplotlib.ticker import FuncFormatter

    target = axes.yaxis if axis == "y" else axes.xaxis
    target.set_major_formatter(FuncFormatter(lambda value, _: percent(value, 0)))


def _legend_above(axes: Axes) -> None:
    """Chú giải nằm ngang ngay trên vùng vẽ, tiêu đề lùi lên phía trên chú giải."""
    axes.legend(loc="lower left", bbox_to_anchor=(0, 1.0), ncols=5, borderaxespad=0, handlelength=1.4)
    axes.set_title(axes.get_title(loc="left"), loc="left", pad=30)


def revenue_and_cogs(monthly: pd.DataFrame) -> Figure:
    """Doanh thu và giá vốn theo tháng — khoảng cách giữa hai đường là lợi nhuận gộp."""
    figure, axes = _axes("Doanh thu và giá vốn theo tháng")
    months = pd.to_datetime(monthly["year_month"])
    axes.plot(months, monthly["revenue"], color=SERIES[0], label="Doanh thu")
    axes.plot(months, monthly["cogs"], color=SERIES[1], label="Giá vốn")
    axes.set_ylim(bottom=0)
    _money_axis(axes)
    _legend_above(axes)
    return figure


def gross_margin_by_promo(promo_margin: pd.DataFrame) -> Figure:
    """Biên lợi nhuận gộp theo năm, tách dòng hàng có và không có khuyến mãi."""
    figure, axes = _axes("Biên lợi nhuận gộp: có và không khuyến mãi")
    wide = promo_margin.pivot(index="year", columns="promo_label", values="gross_margin_pct")
    for color, label in zip(SERIES, ("Không khuyến mãi", "Có khuyến mãi")):
        axes.plot(wide.index, wide[label], color=color, label=label, marker="o", markersize=5,
                  markeredgecolor="white", markeredgewidth=1.2)
    axes.axhline(0, color=AXIS, linewidth=0.8)
    axes.set_xticks(wide.index)
    _percent_axis(axes)
    _legend_above(axes)
    return figure


def campaign_margin(campaigns: pd.DataFrame) -> Figure:
    """Biên lợi nhuận gộp của từng chương trình khuyến mãi (gộp mọi lần tổ chức)."""
    ordered = campaigns.sort_values("gross_margin_pct", ascending=False)
    labels = [
        f"{row.campaign} (−{row.discount_value:.0f}%)" for row in ordered.itertuples()
    ]
    figure, axes = _axes("Biên lợi nhuận gộp theo chương trình khuyến mãi", figsize=(10, 3.2))
    colors = [NEGATIVE if value < 0 else POSITIVE for value in ordered["gross_margin_pct"]]
    bars = axes.barh(labels, ordered["gross_margin_pct"], color=colors, height=0.55)
    axes.bar_label(bars, labels=[percent(v) for v in ordered["gross_margin_pct"]], padding=4, color=INK)
    axes.axvline(0, color=AXIS, linewidth=0.8)
    axes.invert_yaxis()
    axes.grid(False)
    axes.xaxis.set_visible(False)
    axes.margins(x=0.08)
    return figure


def backtest_overlay(oof: pd.DataFrame, fold: str, target: str, target_label: str) -> Figure:
    """Thực tế so với dự báo của ensemble trên một fold kiểm định, theo ngày."""
    part = oof[(oof["fold"] == fold) & (oof["target"] == target)]
    figure, axes = _axes(f"Kiểm định trên dữ liệu chưa thấy — {target_label}, fold {fold}")
    dates = pd.to_datetime(part["Date"])
    axes.plot(dates, part["actual"], color=SERIES[0], linewidth=1.4, label="Thực tế")
    axes.plot(dates, part["ensemble_calibrated"], color=MODEL_COLORS["ensemble_calibrated"], linewidth=1.8,
              label="Ensemble")
    axes.set_ylim(bottom=0)
    _money_axis(axes)
    _legend_above(axes)
    return figure


def model_errors(metrics: pd.DataFrame, target: str, target_label: str) -> Figure:
    """MAE của baseline và bốn mô hình trên ba fold (thấp hơn là tốt hơn)."""
    import numpy as np

    labels = {BASELINE_KEY: BASELINE_LABEL, **MODEL_LABELS}
    colors = {BASELINE_KEY: BASELINE_COLOR, **MODEL_COLORS}
    part = metrics[metrics["target"] == target]
    wide = part.pivot(index="fold", columns="model", values="MAE")[list(labels)]
    figure, axes = _axes(f"Sai số MAE theo mô hình — {target_label}")
    positions = np.arange(len(wide))
    width = 0.15
    middle = (len(labels) - 1) / 2
    for order, model in enumerate(labels):
        axes.bar(positions + (order - middle) * (width + 0.01), wide[model], width=width,
                 color=colors[model], label=labels[model])
    axes.set_xticks(positions, wide.index)
    _money_axis(axes)
    _legend_above(axes)
    return figure


def forecast_band(intervals: pd.DataFrame, target: str, target_label: str, level: int = 80) -> Figure:
    """Dự báo theo ngày kèm khoảng dự báo ở mức ``level`` phần trăm."""
    part = intervals[intervals["target"] == target]
    dates = pd.to_datetime(part["Date"])
    figure, axes = _axes(f"Dự báo theo ngày và khoảng dự báo {level}% — {target_label}")
    axes.fill_between(dates, part[f"lower_{level}"], part[f"upper_{level}"], color=SERIES[1],
                      alpha=0.18, linewidth=0, label=f"Khoảng dự báo {level}%")
    axes.plot(dates, part["forecast"], color=SERIES[1], linewidth=1.6, label="Dự báo")
    axes.set_ylim(bottom=0)
    _money_axis(axes)
    _legend_above(axes)
    return figure


def forecast_outlook(history: pd.DataFrame, submission: pd.DataFrame, column: str, label: str) -> Figure:
    """Lịch sử và dự báo theo tháng (chỉ các tháng đủ ngày)."""
    figure, axes = _axes(f"{label}: lịch sử và dự báo theo tháng")
    past = history.set_index(pd.to_datetime(history["year_month"]))[column.lower()]
    future = submission.set_index(pd.to_datetime(submission["Date"]))[column].resample("MS").agg(["sum", "count"])
    future = future[future["count"] == future.index.days_in_month]["sum"]
    axes.plot(past.index, past, color=SERIES[0], label="Thực tế")
    axes.plot(future.index, future, color=SERIES[1], label="Dự báo")
    axes.axvline(future.index[0], color=AXIS, linewidth=0.8)
    axes.annotate("Bắt đầu dự báo", (future.index[0], axes.get_ylim()[1]), xytext=(6, -12),
                  textcoords="offset points", color=INK_SECONDARY, fontsize=9)
    axes.set_ylim(bottom=0)
    _money_axis(axes)
    _legend_above(axes)
    return figure


def feature_groups(importance: pd.DataFrame, target: str, target_label: str) -> Figure:
    """Tỷ trọng đóng góp (SHAP) của từng nhóm đặc trưng trong LightGBM."""
    part = importance[importance["target"] == target].sort_values("shap_share_pct", ascending=False)
    figure, axes = _axes(f"Mô hình dựa vào nhóm đặc trưng nào — {target_label}", figsize=(10, 3.8))
    labels = [group_label(group) for group in part["group"]]
    bars = axes.barh(labels, part["shap_share_pct"], color=SERIES[0], height=0.55)
    axes.bar_label(bars, labels=[percent(v) for v in part["shap_share_pct"]], padding=4, color=INK)
    axes.invert_yaxis()
    axes.grid(False)
    axes.xaxis.set_visible(False)
    axes.margins(x=0.08)
    return figure
