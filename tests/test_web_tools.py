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


# ---------------------------------------------------------------------------------------------------
# Công cụ Xếp hạng khách: customer-core.js phải cho đúng kết quả của analytics/customer_value.py.
# ---------------------------------------------------------------------------------------------------


def _synthetic_orders():
    """Đơn hàng tự sinh 2019–2021 (số tiền nguyên để tổng không lệch do làm tròn), có đơn huỷ và
    nhiều đơn cùng ngày của một khách."""
    import numpy as np
    import pandas as pd

    rng = np.random.default_rng(7)
    rows = []
    start, stop = pd.Timestamp("2019-01-01"), pd.Timestamp("2021-12-31")
    for i in range(400):
        customer = f"C{i:04d}"
        day = start + pd.Timedelta(days=int(rng.integers(0, 900)))
        gap = 20 + rng.gamma(1.0, 80.0)
        while day <= stop:
            rows.append((customer, day, "delivered", int(rng.integers(50, 600)) * 1000))
            if rng.random() < 0.05:
                rows.append((customer, day, "cancelled", int(rng.integers(50, 600)) * 1000))
            if rng.random() < 0.05:
                rows.append((customer, day, "delivered", int(rng.integers(10, 90)) * 1000))
            if rng.random() < 0.2:
                break
            day += pd.Timedelta(days=int(1 + rng.exponential(gap)))
    return pd.DataFrame(rows, columns=["customer_id", "order_date", "order_status", "payment_value"])


def test_customer_ranking_matches_python(tmp_path):
    import pandas as pd

    from retail_forecasting.analytics import customer_value as cv

    orders = _synthetic_orders()
    csv = tmp_path / "orders.csv"
    shuffled = orders.sample(frac=1.0, random_state=1)
    shuffled.assign(order_date=shuffled["order_date"].dt.strftime("%d/%m/%Y")).to_csv(csv, index=False)

    tx = cv.transactions(orders)
    scored, new_value = cv.scored_with_outcome(tx, pd.Timestamp("2021-01-01"))
    outcomes = cv.decile_outcomes(scored)
    recency = -(pd.Timestamp("2021-01-01") - scored["last"]).dt.days.astype(float)

    out = run_node(
        f"""
const core = require({core_path()});
const cu = require({json.dumps(str(WEB / "customer-core.js"))});
const table = core.parseCsv(require('fs').readFileSync({json.dumps(str(csv))}, 'utf8'));
const mapping = cu.guessColumns(table);
const data = cu.readOrders(table, mapping);
const s = cu.scoredWithOutcome(data, core.dayNumber(2021, 1, 1), core.dayNumber(2022, 1, 1));
const scores = s.rows.map(r => r.score), actual = s.rows.map(r => r.nextValue), rec = s.rows.map(r => -r.recency);
console.log(JSON.stringify({{
  mapping, ok: data.ok, cancelled: data.cancelled, purchases: data.purchases, newValue: s.newValue,
  deciles: Object.fromEntries(s.rows.map(r => [r.id, r.decile])),
  scores: Object.fromEntries(s.rows.map(r => [r.id, r.score])),
  outcomes: cu.decileOutcomes(s.rows),
  capture: [0.1, 0.2, 0.3].map(x => cu.capture(scores, actual, x)),
  recency: cu.capture(rec, actual, 0.1)
}}));
"""
    )
    assert out["mapping"] == {"customer": 0, "date": 1, "value": 3, "status": 2}
    assert out["ok"]
    assert out["cancelled"] == int((orders["order_status"] == "cancelled").sum())
    assert out["purchases"] == len(tx)
    assert out["newValue"] == pytest.approx(new_value)
    # Cùng điểm và cùng nhóm cho từng khách (kể cả cách xếp khi bằng điểm).
    assert out["deciles"] == {key: int(value) for key, value in scored["decile"].items()}
    for key, value in scored["score"].items():
        assert out["scores"][key] == pytest.approx(value, abs=1e-12)
    for row in out["outcomes"]:
        expected = outcomes.loc[row["decile"]]
        assert row["customers"] == expected["customers"]
        assert row["buyers"] == expected["buyers"]
        assert row["revenue"] == pytest.approx(expected["revenue"])
        assert row["buyerRate"] == pytest.approx(expected["buyer_rate"])
    for share, value in zip((0.1, 0.2, 0.3), out["capture"]):
        assert value == pytest.approx(cv._capture(scored["score"], scored["next_value"], share))
    assert out["recency"] == pytest.approx(cv._capture(recency, scored["next_value"], 0.1))


def test_customer_tool_on_sample_and_short_file():
    out = run_node(
        f"""
const core = require({core_path()});
const cu = require({json.dumps(str(WEB / "customer-core.js"))});
const table = core.parseCsv(cu.sampleCsv());
const data = cu.readOrders(table, cu.guessColumns(table));
const result = cu.analyse(data);
const short = core.parseCsv(table.header.join(',') + '\\n' + table.rows.filter(r => r[2] >= '2022-01-01').map(r => r.join(',')).join('\\n'));
const shortData = cu.readOrders(short, cu.guessColumns(short));
const shortResult = cu.analyse(shortData);
const orderLike = core.parseCsv('order_id,order_date,customer_id,zip,order_status,payment_method,payment_value\\n1,2020-01-01,5,1,delivered,cod,100');
console.log(JSON.stringify({{
  same: cu.sampleCsv() === cu.sampleCsv(),
  ok: data.ok, verifiable: data.verifiable, customers: data.customers.length,
  ranking: result.verify.ranking, outcomes: result.verify.outcomes.map(o => o.buyerRate),
  plan: result.plan.map(p => [p.customers, p.buyProbability]), listLength: result.list.length,
  hasRule: result.ruleCheck !== null,
  shortOk: shortData.ok, shortVerifiable: shortData.verifiable, shortVerify: shortResult.verify,
  shortWarnings: shortData.warnings.length,
  orderLike: cu.guessColumns(orderLike),
  tooFew: cu.readOrders(core.parseCsv('khach,ngay,tien\\nA,2022-01-01,10\\nB,2022-01-02,20'), {{customer: 0, date: 1, value: 2, status: -1}}).errors
}}));
"""
    )
    assert out["same"], "dữ liệu mẫu phải cố định"
    assert out["ok"] and out["verifiable"] and out["hasRule"]
    assert out["listLength"] == out["customers"]
    # Nhóm đầu bảng mua lại nhiều hơn hẳn nhóm cuối; 10% khách đầu bảng tạo hơn 10% doanh thu.
    assert out["outcomes"][0] > out["outcomes"][-1]
    assert out["ranking"][0] > 0.2
    # Khả năng mua lại của từng nhóm lấy đúng từ kết quả kiểm chứng của nhóm đó.
    assert [rate for _, rate in out["plan"]] == out["outcomes"]
    assert sum(count for count, _ in out["plan"]) == out["customers"]
    # Tệp dưới 2 năm: vẫn xếp hạng, không kiểm chứng, có cảnh báo.
    assert out["shortOk"] and not out["shortVerifiable"] and out["shortVerify"] is None
    assert out["shortWarnings"] >= 1
    assert out["orderLike"] == {"customer": 2, "date": 1, "value": 6, "status": 4}
    assert out["tooFew"] and "50" in out["tooFew"][0]
