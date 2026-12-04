"""Biểu đồ tĩnh cho notebook: mỗi hàm vẽ được một hình từ dữ liệu thật.

Cần ``matplotlib`` (gói tuỳ chọn) và ``data/raw``; tự bỏ qua nếu thiếu một trong hai.
"""

from __future__ import annotations

import pytest

matplotlib = pytest.importorskip("matplotlib")
matplotlib.use("Agg")  # vẽ ra bộ nhớ, không mở cửa sổ

from matplotlib.figure import Figure  # noqa: E402

from retail_forecasting.artifacts import ForecastArtifacts  # noqa: E402
from retail_forecasting.reporting import figures  # noqa: E402

pytestmark = pytest.mark.data


@pytest.fixture(scope="module")
def artifacts(project_paths):
    try:
        return ForecastArtifacts.load(project_paths)
    except FileNotFoundError:
        pytest.skip("Chưa có kết quả dự báo trong outputs/ (chạy `retail_forecasting forecast`).")


@pytest.fixture(autouse=True)
def _style_and_cleanup():
    import matplotlib.pyplot as plt

    figures.apply_style()
    yield
    plt.close("all")


def _series_labels(figure: Figure) -> list[str]:
    _, labels = figure.axes[0].get_legend_handles_labels()
    return labels


def test_revenue_and_cogs_draws_both_series(marts):
    figure = figures.revenue_and_cogs(marts.tables["revenue_monthly"])
    assert _series_labels(figure) == ["Doanh thu", "Giá vốn"]
    assert figure.axes[0].get_title(loc="left")  # tiêu đề còn nguyên sau khi đặt chú giải


def test_gross_margin_by_promo_keeps_entity_colours(marts):
    figure = figures.gross_margin_by_promo(marts.tables["marketing_promo_margin_by_year"])
    lines = {line.get_label(): line.get_color() for line in figure.axes[0].get_lines()}
    assert lines["Không khuyến mãi"] == figures.SERIES[0]
    assert lines["Có khuyến mãi"] == figures.SERIES[1]


def test_campaign_margin_marks_losses_in_the_negative_colour(marts):
    campaigns = marts.tables["marketing_promo_campaigns"]
    figure = figures.campaign_margin(campaigns)
    bars = figure.axes[0].patches
    assert len(bars) == len(campaigns)
    negative = matplotlib.colors.to_rgba(figures.NEGATIVE)
    assert sum(bar.get_facecolor() == negative for bar in bars) == (campaigns["gross_margin_pct"] < 0).sum()


def test_backtest_figures(artifacts):
    overlay = figures.backtest_overlay(artifacts.oof, "A_2022_primary", "Revenue", "doanh thu")
    assert _series_labels(overlay) == ["Thực tế", "Ensemble"]
    errors = figures.model_errors(artifacts.metrics, "COGS", "giá vốn")
    assert _series_labels(errors) == [figures.BASELINE_LABEL, *figures.MODEL_LABELS.values()]
    baseline_bar = errors.axes[0].patches[0]
    assert baseline_bar.get_facecolor() == matplotlib.colors.to_rgba(figures.BASELINE_COLOR)
    # Mỗi mô hình giữ một màu ở mọi biểu đồ: cột Ensemble cùng màu với đường Ensemble.
    handles, labels = errors.axes[0].get_legend_handles_labels()
    ensemble_bar = handles[labels.index("Ensemble")].patches[0]
    ensemble_line = overlay.axes[0].get_lines()[1]
    assert ensemble_bar.get_facecolor() == matplotlib.colors.to_rgba(ensemble_line.get_color())


def test_forecast_band_draws_the_interval_behind_the_point_forecast(artifacts):
    figure = figures.forecast_band(artifacts.intervals, "Revenue", "doanh thu")
    assert _series_labels(figure) == ["Khoảng dự báo 80%", "Dự báo"]
    axes = figure.axes[0]
    assert len(axes.collections) == 1  # đúng một vùng tô
    assert len(axes.get_lines()[0].get_xdata()) == (artifacts.intervals["target"] == "Revenue").sum()


def test_forecast_outlook_only_plots_full_months(marts, artifacts):
    figure = figures.forecast_outlook(
        marts.tables["revenue_monthly"], artifacts.submission, "Revenue", "Doanh thu"
    )
    forecast_line = figure.axes[0].get_lines()[1]
    # 548 ngày dự báo = 18 tháng đủ + ngày 01/07/2024 (tháng thiếu, không được vẽ).
    assert len(forecast_line.get_xdata()) == 18


def test_feature_groups_shows_every_group(artifacts):
    importance = artifacts.importance
    figure = figures.feature_groups(importance, "Revenue", "doanh thu")
    assert len(figure.axes[0].patches) == (importance["target"] == "Revenue").sum()
