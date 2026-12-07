"""Tầng trình bày: định dạng số, tài liệu tham khảo và gói dữ liệu cho dashboard."""

from __future__ import annotations

import json
import math
import re
from pathlib import Path

import pytest

from retail_forecasting.artifacts import ForecastArtifacts
from retail_forecasting.config import FORECAST_HORIZON_DAYS, ProjectPaths
from retail_forecasting.reporting import DESIGN_PRINCIPLES, build_payload, write_payload
from retail_forecasting.reporting.formatting import compact, number, percent
from retail_forecasting.reporting.references import METHOD_REFERENCES
from retail_forecasting.reporting.labels import GROUP_LABELS, group_label
from retail_forecasting.features import FEATURE_GROUPS


@pytest.mark.parametrize(
    ("value", "decimals", "expected"),
    [(1234567.8, 0, "1.234.568"), (1234567.8, 1, "1.234.567,8"), (0.5, 2, "0,50"), (-1500, 0, "-1.500")],
)
def test_number_uses_vietnamese_separators(value, decimals, expected):
    assert number(value, decimals) == expected


@pytest.mark.parametrize(
    ("value", "expected"),
    [(1_169_748_831, "1,17 tỷ"), (149_328_667, "149,33 triệu"), (24_238, "24,24 nghìn"), (950, "950")],
)
def test_compact_picks_the_reading_unit(value, expected):
    assert compact(value) == expected


def test_percent_can_show_the_sign():
    assert percent(12.148) == "12,1%"
    assert percent(12.148, signed=True) == "+12,1%"
    assert percent(-3.796, signed=True) == "-3,8%"


def test_every_feature_group_has_a_vietnamese_label():
    assert set(GROUP_LABELS) == set(FEATURE_GROUPS)
    assert group_label("Tet") == "Tết Âm lịch"


def test_method_references_match_the_readme():
    assert METHOD_REFERENCES
    for reference in METHOD_REFERENCES:
        assert reference.url.startswith("https://")
        assert reference.title and reference.venue and reference.used_for
    # README liệt kê cùng các tài liệu, cùng thứ tự: so họ tác giả đầu và năm của từng dòng.
    readme = (Path(__file__).resolve().parents[1] / "README.md").read_text(encoding="utf-8")
    listed = re.findall(r"^\d+\. (\S+) .*?\((\d{4})\)", readme, flags=re.MULTILINE)
    expected = [(ref.authors.split()[0], str(ref.year)) for ref in METHOD_REFERENCES]
    assert listed[: len(expected)] == expected


def test_design_principles_cite_their_sources():
    assert len(DESIGN_PRINCIPLES) >= 5
    for principle in DESIGN_PRINCIPLES:
        assert principle.name and principle.applied
        assert principle.sources, f"nguyên tắc '{principle.name}' không có nguồn"
        for source in principle.sources:
            assert source.url.startswith("https://")
            assert source.title and source.publisher
    # docs/06 viết tay theo cùng danh sách: cùng tên và thứ tự nguyên tắc, cùng địa chỉ nguồn.
    doc = (Path(__file__).resolve().parents[1] / "docs" / "06-thiet-ke-dashboard.md").read_text(
        encoding="utf-8"
    )
    section = doc.split("\n## 6.2 ", 1)[1].split("\n## ", 1)[0]
    documented = [
        (block.splitlines()[0].strip(), re.findall(r"\]\((https://[^)\s]+)\)", block))
        for block in re.split(r"^### \d+\. ", section, flags=re.MULTILINE)[1:]
    ]
    assert documented == [
        (principle.name, [source.url for source in principle.sources])
        for principle in DESIGN_PRINCIPLES
    ]


def _walk(node):
    if isinstance(node, dict):
        for value in node.values():
            yield from _walk(value)
    elif isinstance(node, list):
        for value in node:
            yield from _walk(value)
    else:
        yield node


@pytest.fixture(scope="module")
def payload(project_paths, raw_tables, marts):
    try:
        artifacts = ForecastArtifacts.load(project_paths)
    except FileNotFoundError:
        pytest.skip("Chưa có kết quả dự báo trong outputs/ (chạy `retail_forecasting forecast`).")
    return build_payload(marts, raw_tables.sales, artifacts)


@pytest.mark.data
def test_payload_has_one_section_per_dashboard_page(payload):
    assert {"meta", "kpis", "revenue", "customers", "products", "marketing", "operations",
            "priority", "assortment", "forecast", "insights"} <= set(payload)
    assert not {"principles", "references"} & set(payload), "tài liệu tham khảo không đưa lên dashboard"
    assert set(payload["insights"]) == {
        "revenue", "customers", "products", "marketing", "operations", "forecast",
        "priority", "assortment",
    }


@pytest.mark.data
def test_payload_is_strict_json_without_nan(payload):
    text = json.dumps(payload, ensure_ascii=False, allow_nan=False)  # NaN/Infinity sẽ gây lỗi
    assert json.loads(text) == payload
    assert not any(isinstance(leaf, float) and not math.isfinite(leaf) for leaf in _walk(payload))


@pytest.mark.data
def test_payload_forecast_covers_the_horizon(payload):
    forecast = payload["forecast"]
    assert len(forecast["daily"]["date"]) == FORECAST_HORIZON_DAYS
    assert forecast["summary"]["horizon_days"] == FORECAST_HORIZON_DAYS
    assert sum(forecast["daily"]["revenue"]) == pytest.approx(forecast["summary"]["total_revenue"], rel=1e-6)
    for row in forecast["weights"]:
        assert row["ridge"] + row["lightgbm"] + row["seasonal"] == pytest.approx(1.0)


@pytest.mark.data
def test_payload_reports_skill_against_the_naive_baseline(payload):
    forecast = payload["forecast"]
    evaluation = forecast["summary"]["evaluation"]
    assert evaluation["folds"] == len(forecast["folds"])
    for target in ("Revenue", "COGS"):
        scope = evaluation[target]
        assert 0 < scope["skill_min"] <= scope["skill_mean"] <= scope["skill_max"] < 100
        assert scope["mae_mean"] < scope["naive_mae_mean"]
    # Baseline có mặt ở bảng thước đo và bảng mô tả mô hình. Chuỗi out-of-fold chỉ gồm hai đường
    # mà biểu đồ backtest vẽ: chuỗi baseline chép lại giá trị thực của năm trước.
    assert {row["model"] for row in forecast["metrics"]} >= {"seasonal_naive", "ensemble_calibrated"}
    assert all(
        set(fold[target]) == {"actual", "ensemble_calibrated"}
        for fold in forecast["oof"].values()
        for target in ("Revenue", "COGS")
    )
    assert "seasonal_naive" in forecast["models"]
    # Mỗi fold được chấm bằng đúng một cấu hình cho mỗi target, cộng một cấu hình cho dự báo cuối.
    applied = [row["applied_to"] for row in forecast["blend_by_fold"]]
    assert sorted(set(applied)) == sorted([*(fold["name"] for fold in forecast["folds"]), "forecast"])


@pytest.mark.data
def test_payload_intervals_bracket_the_daily_forecast(payload):
    daily = payload["forecast"]["daily"]
    intervals = payload["forecast"]["summary"]["intervals"]
    assert intervals["levels"] == [80, 95]
    for key in ("revenue", "cogs"):
        ordered = zip(
            daily[f"{key}_lower_95"], daily[f"{key}_lower_80"], daily[key],
            daily[f"{key}_upper_80"], daily[f"{key}_upper_95"],
        )
        assert all(a < b < c < d < e for a, b, c, d, e in ordered)
    for target in ("Revenue", "COGS"):
        assert intervals[target]["95"]["lower_pct"] < intervals[target]["80"]["lower_pct"] < 0
        assert intervals[target]["95"]["upper_pct"] > intervals[target]["80"]["upper_pct"] > 0
    for level, span in intervals["coverage"].items():
        assert 0 < span["min"] <= span["max"] <= 100
        assert len(payload["forecast"]["coverage"]) % len(intervals["coverage"]) == 0
        assert level in {"80", "95"}


@pytest.mark.data
def test_insights_are_classified_by_analytic_level(payload):
    levels = {"descriptive", "diagnostic", "predictive", "prescriptive"}
    for page, insights in payload["insights"].items():
        assert insights, f"trang {page} không có nhận định"
        for insight in insights:
            assert insight["level"] in levels
            assert insight["title"] and insight["text"]


@pytest.mark.data
def test_payload_is_written_as_a_browser_script(payload, tmp_path):
    path = write_payload(payload, tmp_path / "dashboard-data.js")
    text = path.read_text(encoding="utf-8")
    # Tệp là một script cổ điển: (chú thích) + một phép gán duy nhất vào biến toàn cục.
    header, assignment = text.split("window.DASHBOARD_DATA = ", maxsplit=1)
    assert all(line.startswith("//") for line in header.splitlines())
    assert json.loads(assignment.rstrip().rstrip(";")) == payload


def test_loading_missing_artifacts_explains_what_to_run(tmp_path):
    with pytest.raises(FileNotFoundError, match="forecast"):
        ForecastArtifacts.load(ProjectPaths(root=tmp_path))
