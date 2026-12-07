"""Kiểm tra phần chạy trong trình duyệt của dashboard bằng Node.js.

Hai trang công cụ (Lập kế hoạch, Dự báo dữ liệu riêng) tính toán bằng ``web/assets/js/forecast-core.js``
ngay trong trình duyệt. Các phép thử dưới đây chạy đúng tệp đó bằng Node trên dữ liệu tự sinh, nên
không cần dữ liệu gốc và chạy được trong CI. Máy không có Node thì bỏ qua.
"""

from __future__ import annotations

import json
import re
import shutil
import subprocess
from pathlib import Path

import pytest

WEB = Path(__file__).resolve().parents[1] / "web" / "assets" / "js"
NODE = shutil.which("node")

pytestmark = pytest.mark.skipif(NODE is None, reason="cần Node.js để chạy mã của trình duyệt")


def run_node(script: str) -> dict:
    """Chạy một đoạn JavaScript, trả về đối tượng JSON nó in ra ở dòng cuối."""
    result = subprocess.run(
        [NODE, "-e", script],
        capture_output=True,
        text=True,
        encoding="utf-8",
        timeout=60,
        check=False,
    )
    assert result.returncode == 0, result.stderr
    return json.loads(result.stdout.strip().splitlines()[-1])


# Chuỗi doanh thu tự sinh: ba năm, có mùa vụ trong năm, nhịp tuần và nhiễu cố định (không ngẫu nhiên).
SYNTHETIC = """
const core = require(%(core)s);
const day0 = Date.UTC(2020, 0, 1) / 86400000;
const lines = ['Ngày;Doanh thu;Giá vốn'];
for (let i = 0; i < 3 * 365; i++) {
  const date = new Date((day0 + i) * 86400000);
  const season = 1 + 0.4 * Math.sin(2 * Math.PI * i / 365.25);
  const week = [0.8, 1, 1, 1, 1.1, 1.3, 1.2][date.getUTCDay()];
  const noise = 1 + 0.05 * Math.sin(i * 12.9898);
  const revenue = Math.round(1000000 * season * week * noise);
  const dd = String(date.getUTCDate()).padStart(2, '0');
  const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
  const vn = revenue.toLocaleString('de-DE');
  lines.push(dd + '/' + mm + '/' + date.getUTCFullYear() + ';' + vn + ';' + Math.round(revenue * 0.85).toLocaleString('de-DE'));
}
const text = '\\ufeff' + lines.join('\\r\\n');
"""


def core_path() -> str:
    return json.dumps(str(WEB / "forecast-core.js"))


def test_reads_vietnamese_csv_and_forecasts():
    out = run_node(
        SYNTHETIC % {"core": core_path()}
        + """
const table = core.parseCsv(text);
const mapping = core.guessColumns(table);
const series = core.readSeries(table, mapping);
const result = core.forecastSeries(series, series.revenue, 6);
console.log(JSON.stringify({
  delimiter: table.delimiter, mapping, ok: series.ok, days: series.days.length,
  first: series.revenue[0], hasCogs: series.cogs !== null,
  months: result.monthly.filter(r => r.full).length, partial: result.monthly.filter(r => !r.full).length,
  skill: result.check.skill,
  bounded: result.monthly.every(r => r.lower <= r.value && r.value <= r.upper),
  positive: result.value.every(v => v > 0)
}));
"""
    )
    assert out["delimiter"] == ";"
    assert out["mapping"] == {"date": 0, "revenue": 1, "cogs": 2}
    assert out["ok"] and out["days"] == 3 * 365 and out["hasCogs"]
    # "1.234.567" là một triệu hai trăm..., không phải 1,234: dấu chấm là phân cách hàng nghìn.
    assert out["first"] > 100_000
    # Phần còn lại của tháng đang dở (ngày 31/12) cộng đúng 6 tháng trọn.
    assert out["months"] == 6 and out["partial"] == 1
    assert out["bounded"] and out["positive"]
    # Chuỗi có mùa vụ và nhịp tuần rõ: dự báo phải sát hơn số cùng ngày năm trước.
    assert out["skill"] > 0


def test_short_file_is_rejected_with_a_reason():
    out = run_node(
        f"""
const core = require({core_path()});
const table = core.parseCsv('Date,Revenue\\n2022-01-01,100\\n2022-01-02,120\\n2022-01-03,abc\\n');
const series = core.readSeries(table, core.guessColumns(table));
console.log(JSON.stringify({{ ok: series.ok, errors: series.errors, warnings: series.warnings }}));
"""
    )
    assert not out["ok"]
    assert any("730" in message for message in out["errors"])
    assert any("dòng 4" in message for message in out["warnings"])


def test_monthly_errors_give_ordered_scenarios():
    out = run_node(
        f"""
const core = require({core_path()});
const date = [], actual = [], predicted = [];
for (let i = 0; i < 730; i++) {{
  const d = new Date(Date.UTC(2021, 0, 1) + i * 86400000).toISOString().slice(0, 10);
  date.push(d); predicted.push(100); actual.push(100 * (1 + 0.1 * Math.sin(i / 30)));
}}
const oof = {{ A: {{ date, Revenue: {{ actual, ensemble_calibrated: predicted }} }} }};
const e = core.monthlyErrors(oof, ['A'], 'Revenue');
console.log(JSON.stringify({{ months: e.months.length, p10: e.p10, p50: e.p50, p90: e.p90, mape: e.mape }}));
"""
    )
    assert out["months"] == 24
    assert out["p10"] < out["p50"] < out["p90"]
    assert 0 < out["mape"] < 0.2


def test_opening_stock_covers_first_months_before_buying():
    out = run_node(
        f"""
const core = require({core_path()});
const none = core.useStock([100, 120, 80], 0);
const some = core.useStock([100, 120, 80], 150);
const lots = core.useStock([100, 120, 80], 500);
const blank = core.useStock([100, 120], '');
console.log(JSON.stringify({{ none, some, lots, blank }}));
"""
    )
    # Không có hàng tồn: ngân sách giữ nguyên.
    assert out["none"]["purchase"] == [100, 120, 80]
    assert out["none"]["fromStock"] == [0, 0, 0]
    # Hàng tồn dùng hết cho tháng đầu rồi tới tháng sau; tổng hàng tồn dùng + nhập thêm = hàng cần có.
    assert out["some"]["fromStock"] == [100, 50, 0]
    assert out["some"]["purchase"] == [0, 70, 80]
    assert out["some"]["left"] == 0
    # Hàng tồn nhiều hơn nhu cầu: không phải nhập thêm, phần dư còn lại.
    assert out["lots"]["purchase"] == [0, 0, 0]
    assert out["lots"]["left"] == 200
    assert out["blank"]["purchase"] == [100, 120]


def test_glossary_keys_are_unique_and_every_term_exists():
    sources = {name: (WEB / name).read_text(encoding="utf-8") for name in ("pages.js", "tools.js", "app.js")}
    out = run_node(
        f"""
global.window = {{}};
require({json.dumps(str(WEB / "glossary.js"))});
const keys = window.RF.glossary.groups.flatMap(g => g.terms.map(t => t.key));
console.log(JSON.stringify({{ keys }}));
"""
    )
    keys = out["keys"]
    assert len(keys) == len(set(keys)), "một khoá thuật ngữ bị khai báo hai lần"
    used = {key for text in sources.values() for key in re.findall(r"term: '([a-z_0-9]+)'", text)}
    assert used <= set(keys), f"thuật ngữ chưa có định nghĩa: {sorted(used - set(keys))}"
