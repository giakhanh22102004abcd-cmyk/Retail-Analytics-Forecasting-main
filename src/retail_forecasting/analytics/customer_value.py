"""Khách nên ưu tiên năm tới, kèm kiểm chứng ngoài mẫu.

Cách xếp hạng: **điểm RFM cộng hạng** — hạng phần trăm của độ gần đây (Recency), số lần mua
(Frequency) và tổng chi (Monetary), cộng lại rồi chia khách thành 10 nhóm bằng nhau. Fader, Hardie
& Lee (2005, *Journal of Marketing Research* 42(4)) chỉ ra ba con số này đủ để ước tính giá trị
tương lai của một khách; mô hình BG/NBD (Fader, Hardie & Lee, 2005, *Marketing Science* 24(2)) kèm
Gamma–Gamma (Fader & Hardie, 2013) được giữ ở đây làm mốc so sánh.

Kiểm chứng (:func:`backtest`): với mỗi năm *y*, chấm điểm khách bằng dữ liệu trước 01/01/*y*, rồi
đo phần doanh thu năm *y* mà 10% / 20% / 30% khách đứng đầu thực sự mang lại, so với chọn theo lần
mua gần nhất, chọn ngẫu nhiên và BG/NBD. Con số dự kiến cho năm tới (:func:`priority`) lấy kết quả
thực tế năm vừa qua của từng nhóm (tỷ lệ mua lại, doanh thu mỗi khách) áp cho nhóm tương ứng; quy
tắc này cũng được kiểm chứng năm trước dự báo năm sau.

Quy ước dữ liệu: bỏ đơn huỷ; nhiều đơn của một khách trong cùng ngày gộp thành một lần mua; giá trị
một lần mua là ``payment_value`` (số khách thực trả). Thời gian của BG/NBD đo bằng tuần.
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np
import pandas as pd
from scipy.optimize import minimize
from scipy.special import gammaln, hyp2f1

WEEK_DAYS = 7.0
HORIZON_WEEKS = 365.0 / WEEK_DAYS

DECILES = 10
#: Nhóm (theo thứ tự từ 1 = tốt nhất) và việc nên làm, dựa trên tỷ lệ mua lại đã kiểm chứng.
ACTIONS = ((1, "keep"), (3, "nurture"), (6, "reactivate"), (10, "low_cost"))


@dataclass(frozen=True)
class BgNbd:
    """Tham số BG/NBD: số lần mua ~ Poisson(λ), λ ~ Gamma(r, α); rời bỏ ~ Beta(a, b)."""

    r: float
    alpha: float
    a: float
    b: float


@dataclass(frozen=True)
class GammaGamma:
    """Tham số Gamma–Gamma cho giá trị một lần mua."""

    p: float
    q: float
    v: float


def transactions(orders: pd.DataFrame) -> pd.DataFrame:
    """Lần mua theo ngày của từng khách: ``customer_id, date, value`` (không gồm đơn huỷ)."""
    valid = orders[(orders["order_status"] != "cancelled") & orders["customer_id"].notna()]
    return (
        valid.groupby(["customer_id", valid["order_date"].dt.normalize().rename("date")])["payment_value"]
        .sum()
        .rename("value")
        .reset_index()
    )


def summarise(tx: pd.DataFrame, end: pd.Timestamp) -> pd.DataFrame:
    """Tóm tắt (x, t_x, T, m̄) cho mỗi khách tính đến ``end`` (không gồm ngày ``end``).

    ``x`` là số lần mua *lặp lại* (bỏ lần đầu), ``t_x`` là thời điểm lần mua cuối và ``T`` là thời
    gian quan sát, cùng tính bằng tuần từ lần mua đầu. ``monetary`` là giá trị trung bình của các
    lần mua lặp lại (Gamma–Gamma bỏ lần mua đầu), ``spend`` là tổng chi đến ``end``.
    """
    past = tx[tx["date"] < end].sort_values(["customer_id", "date"])
    grouped = past.groupby("customer_id")
    summary = grouped.agg(
        first=("date", "min"), last=("date", "max"), purchases=("date", "size"), spend=("value", "sum")
    )
    first_value = grouped["value"].first()
    summary["x"] = summary["purchases"] - 1
    summary["t_x"] = (summary["last"] - summary["first"]).dt.days / WEEK_DAYS
    summary["T"] = (end - summary["first"]).dt.days / WEEK_DAYS
    repeat_spend = summary["spend"] - first_value
    summary["monetary"] = np.where(summary["x"] > 0, repeat_spend / summary["x"].clip(lower=1), np.nan)
    return summary


def _bgnbd_loglik(params: np.ndarray, x: np.ndarray, t_x: np.ndarray, T: np.ndarray) -> float:
    r, alpha, a, b = np.exp(params)
    a1 = gammaln(r + x) - gammaln(r) + r * np.log(alpha)
    a2 = gammaln(a + b) + gammaln(b + x) - gammaln(b) - gammaln(a + b + x)
    a3 = -(r + x) * np.log(alpha + T)
    with np.errstate(divide="ignore", invalid="ignore"):
        a4 = np.where(
            x > 0,
            np.log(a) - np.log(np.maximum(b + x - 1, 1e-12)) - (r + x) * np.log(alpha + t_x),
            -np.inf,
        )
    return float(np.sum(a1 + a2 + np.logaddexp(a3, a4)))


def fit_bgnbd(summary: pd.DataFrame) -> BgNbd:
    """Ước lượng hợp lý cực đại (tham số log để luôn dương)."""
    x = summary["x"].to_numpy(float)
    t_x = summary["t_x"].to_numpy(float)
    T = summary["T"].to_numpy(float)
    result = minimize(
        lambda p: -_bgnbd_loglik(p, x, t_x, T),
        x0=np.log([0.5, 10.0, 0.5, 2.0]),
        method="L-BFGS-B",
        bounds=[(-8, 8)] * 4,
    )
    if not result.success:  # pragma: no cover - chỉ xảy ra với dữ liệu suy biến
        raise RuntimeError(f"BG/NBD không hội tụ: {result.message}")
    return BgNbd(*np.exp(result.x))


def expected_purchases(model: BgNbd, summary: pd.DataFrame, weeks: float = HORIZON_WEEKS) -> np.ndarray:
    """Số lần mua kỳ vọng trong ``weeks`` tuần tới của từng khách (công thức (10) của bài báo)."""
    r, alpha, a, b = model.r, model.alpha, model.a, model.b
    x = summary["x"].to_numpy(float)
    t_x = summary["t_x"].to_numpy(float)
    T = summary["T"].to_numpy(float)
    z = weeks / (alpha + T + weeks)
    head = (a + b + x - 1) / (a - 1)
    body = 1 - ((alpha + T) / (alpha + T + weeks)) ** (r + x) * hyp2f1(r + x, b + x, a + b + x - 1, z)
    with np.errstate(divide="ignore", invalid="ignore"):
        alive_odds = np.where(x > 0, a / (b + x - 1) * ((alpha + T) / (alpha + t_x)) ** (r + x), 0.0)
    return head * body / (1 + alive_odds)


def probability_alive(model: BgNbd, summary: pd.DataFrame) -> np.ndarray:
    """Xác suất khách vẫn còn mua (chưa rời bỏ) tại thời điểm cuối dữ liệu."""
    r, alpha, a, b = model.r, model.alpha, model.a, model.b
    x = summary["x"].to_numpy(float)
    t_x = summary["t_x"].to_numpy(float)
    T = summary["T"].to_numpy(float)
    with np.errstate(divide="ignore", invalid="ignore"):
        odds = np.where(x > 0, a / (b + x - 1) * ((alpha + T) / (alpha + t_x)) ** (r + x), 0.0)
    return 1 / (1 + odds)


def fit_gamma_gamma(summary: pd.DataFrame) -> GammaGamma:
    """Ước lượng Gamma–Gamma trên khách có ít nhất một lần mua lặp lại."""
    repeat = summary[summary["x"] > 0]
    x = repeat["x"].to_numpy(float)
    m = repeat["monetary"].to_numpy(float)

    def negloglik(params: np.ndarray) -> float:
        p, q, v = np.exp(params)
        ll = (
            gammaln(p * x + q) - gammaln(p * x) - gammaln(q) + q * np.log(v)
            + (p * x - 1) * np.log(m) + p * x * np.log(x) - (p * x + q) * np.log(v + x * m)
        )
        return -float(np.sum(ll))

    result = minimize(negloglik, x0=np.log([2.0, 3.0, float(np.median(m))]), method="L-BFGS-B",
                      bounds=[(-8, 8), (np.log(1.01), 8), (-8, 20)])
    if not result.success:  # pragma: no cover
        raise RuntimeError(f"Gamma–Gamma không hội tụ: {result.message}")
    return GammaGamma(*np.exp(result.x))


def expected_value_per_purchase(model: GammaGamma, summary: pd.DataFrame) -> np.ndarray:
    """Giá trị trung bình kỳ vọng một lần mua: trung bình có trọng số giữa mức chung và của khách."""
    p, q, v = model.p, model.q, model.v
    x = summary["x"].to_numpy(float)
    m = np.nan_to_num(summary["monetary"].to_numpy(float))
    population = p * v / (q - 1)
    weight = p * x / (p * x + q - 1)
    return (1 - weight) * population + weight * m


def score(tx: pd.DataFrame, end: pd.Timestamp, weeks: float = HORIZON_WEEKS) -> tuple[pd.DataFrame, BgNbd, GammaGamma]:
    """Học hai mô hình trên dữ liệu trước ``end`` và chấm điểm từng khách cho ``weeks`` tuần tới."""
    summary = summarise(tx, end)
    bgnbd = fit_bgnbd(summary)
    gamma_gamma = fit_gamma_gamma(summary)
    summary["expected_purchases"] = expected_purchases(bgnbd, summary, weeks)
    summary["p_alive"] = probability_alive(bgnbd, summary)
    summary["expected_aov"] = expected_value_per_purchase(gamma_gamma, summary)
    summary["expected_value"] = summary["expected_purchases"] * summary["expected_aov"]
    return summary, bgnbd, gamma_gamma


def rfm_score(summary: pd.DataFrame, end: pd.Timestamp) -> pd.Series:
    """Điểm RFM cộng hạng (0–3): gần đây + thường xuyên + chi nhiều, càng cao càng tốt."""
    recency = (end - summary["last"]).dt.days
    return (-recency).rank(pct=True) + summary["purchases"].rank(pct=True) + summary["spend"].rank(pct=True)


def deciles(score_values: pd.Series) -> pd.Series:
    """Chia khách thành 10 nhóm bằng nhau theo điểm, nhóm 1 là điểm cao nhất."""
    ranks = score_values.rank(ascending=False, method="first")
    return np.ceil(ranks / len(ranks) * DECILES).astype(int).clip(1, DECILES)


def _future(tx: pd.DataFrame, start: pd.Timestamp, end: pd.Timestamp) -> pd.DataFrame:
    window = tx[(tx["date"] >= start) & (tx["date"] < end)]
    return window.groupby("customer_id").agg(next_purchases=("date", "size"), next_value=("value", "sum"))


def scored_with_outcome(tx: pd.DataFrame, split: pd.Timestamp) -> tuple[pd.DataFrame, float]:
    """Khách đã mua trước ``split``, điểm RFM, nhóm và kết quả thực tế trong 12 tháng từ ``split``.

    Trả về thêm doanh thu của khách *mới* (chưa mua trước ``split``) trong cùng 12 tháng.
    """
    end = split + pd.DateOffset(years=1)
    summary = summarise(tx, split)
    summary["score"] = rfm_score(summary, split)
    summary["decile"] = deciles(summary["score"])
    summary = summary.join(_future(tx, split, end)).fillna({"next_purchases": 0, "next_value": 0.0})
    window = tx[(tx["date"] >= split) & (tx["date"] < end)]
    new_value = float(window.loc[~window["customer_id"].isin(summary.index), "value"].sum())
    return summary, new_value


def decile_outcomes(scored: pd.DataFrame) -> pd.DataFrame:
    """Kết quả 12 tháng sau theo nhóm: tỷ lệ mua lại, doanh thu mỗi khách, phần doanh thu."""
    table = scored.groupby("decile").agg(
        customers=("score", "size"),
        buyers=("next_purchases", lambda s: int((s > 0).sum())),
        revenue=("next_value", "sum"),
    )
    table["buyer_rate"] = table["buyers"] / table["customers"]
    table["revenue_per_customer"] = table["revenue"] / table["customers"]
    table["revenue_share"] = table["revenue"] / table["revenue"].sum()
    return table


def _capture(score_values: pd.Series, actual: pd.Series, share: float) -> float:
    """Phần doanh thu thực tế nằm trong ``share`` khách có điểm cao nhất."""
    top = score_values.rank(ascending=False, method="first") <= share * len(score_values)
    return float(actual[top].sum() / actual.sum())


def backtest(tx: pd.DataFrame, years: list[int], benchmark: bool = True) -> pd.DataFrame:
    """Kiểm chứng từng năm: chọn khách bằng dữ liệu trước năm đó, đo bằng doanh thu thực tế năm đó.

    ``rule_*_error`` là sai số của con số dự kiến khi áp kết quả từng nhóm của năm trước cho năm
    này (dự kiến / thực tế − 1). ``bgnbd_*`` là mốc so sánh BG/NBD + Gamma–Gamma.
    """
    rows, previous = [], None
    for year in years:
        split = pd.Timestamp(year=year, month=1, day=1)
        scored, new_value = scored_with_outcome(tx, split)
        actual = scored["next_value"]
        recency = -(split - scored["last"]).dt.days.astype(float)
        outcome = decile_outcomes(scored)
        row = {
            "year": year,
            "customers": int(len(scored)),
            "existing_share": float(actual.sum() / (actual.sum() + new_value)),
            "top_buyer_rate": float(outcome.loc[1, "buyer_rate"]),
            "bottom_buyer_rate": float(outcome.loc[DECILES, "buyer_rate"]),
        }
        for share in (0.1, 0.2, 0.3):
            row[f"rfm_{int(share * 100)}"] = _capture(scored["score"], actual, share)
        row["recency_10"] = _capture(recency, actual, 0.1)
        if previous is not None:
            row["rule_revenue_error"] = float(
                (previous["revenue_per_customer"] * outcome["customers"]).sum() / outcome["revenue"].sum() - 1)
            row["rule_buyer_error"] = float(
                (previous["buyer_rate"] * outcome["customers"]).sum() / outcome["buyers"].sum() - 1)
        if benchmark:
            weeks = 365.0 / WEEK_DAYS
            bgnbd, gamma_gamma = fit_bgnbd(scored), fit_gamma_gamma(scored)
            value = expected_purchases(bgnbd, scored, weeks) * expected_value_per_purchase(gamma_gamma, scored)
            row["bgnbd_10"] = _capture(pd.Series(value, index=scored.index), actual, 0.1)
            row["bgnbd_revenue_error"] = float(value.sum() / actual.sum() - 1)
        rows.append(row)
        previous = outcome
    return pd.DataFrame(rows)


def priority(tx: pd.DataFrame, customers: pd.DataFrame, end: pd.Timestamp) -> tuple[pd.DataFrame, pd.DataFrame]:
    """Danh sách khách cho 12 tháng từ ``end`` và bảng dự kiến theo nhóm.

    Con số dự kiến của mỗi nhóm = tỷ lệ mua lại và doanh thu mỗi khách mà nhóm đó thực sự đạt trong
    12 tháng trước ``end`` (khách được xếp nhóm bằng dữ liệu trước đó một năm).
    """
    last_year, _ = scored_with_outcome(tx, end - pd.DateOffset(years=1))
    rates = decile_outcomes(last_year)
    summary = summarise(tx, end)
    summary["score"] = rfm_score(summary, end)
    summary["decile"] = deciles(summary["score"])
    summary["buy_probability"] = summary["decile"].map(rates["buyer_rate"])
    summary["expected_revenue"] = summary["decile"].map(rates["revenue_per_customer"])
    summary["recency_days"] = (end - summary["last"]).dt.days
    summary["action"] = np.select(
        [summary["decile"] <= limit for limit, _ in ACTIONS], [name for _, name in ACTIONS], "low_cost")
    listing = (
        summary.join(customers.set_index("customer_id")[["city", "acquisition_channel"]])
        .sort_values("score", ascending=False)
        .reset_index()
    )
    plan = listing.groupby("decile").agg(
        customers=("customer_id", "size"),
        buy_probability=("buy_probability", "first"),
        expected_buyers=("buy_probability", "sum"),
        expected_revenue=("expected_revenue", "sum"),
        spend_so_far=("spend", "sum"),
        median_recency_days=("recency_days", "median"),
    ).reset_index()
    plan["action"] = plan["decile"].map(dict(zip(listing["decile"], listing["action"])))
    plan["revenue_share"] = plan["expected_revenue"] / plan["expected_revenue"].sum()
    return listing, plan


def last_year_check(tx: pd.DataFrame, year: int) -> pd.DataFrame:
    """Kiểm chứng quy tắc dự kiến trên năm ``year``: áp kết quả từng nhóm của năm trước cho các
    nhóm xếp hạng đầu năm ``year``, đặt cạnh số thực tế của năm đó."""
    previous, _ = scored_with_outcome(tx, pd.Timestamp(year=year - 1, month=1, day=1))
    rates = decile_outcomes(previous)
    current, _ = scored_with_outcome(tx, pd.Timestamp(year=year, month=1, day=1))
    check = decile_outcomes(current)
    check["predicted_buyers"] = rates["buyer_rate"] * check["customers"]
    check["predicted_revenue"] = rates["revenue_per_customer"] * check["customers"]
    return check.reset_index()
