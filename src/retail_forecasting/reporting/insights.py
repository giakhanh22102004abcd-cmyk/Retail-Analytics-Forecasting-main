"""Nhận định cho từng trang dashboard, sinh trực tiếp từ số liệu.

Không câu nào được viết tay với con số cố định: mọi con số trong câu chữ đều đọc từ bảng mart
hoặc kết quả dự báo, nên khi dữ liệu thay đổi thì nhận định thay đổi theo. Mỗi nhận định mang
một trong bốn cấp độ phân tích:

* ``descriptive`` — chuyện gì đã xảy ra;
* ``diagnostic`` — vì sao;
* ``predictive`` — điều gì có khả năng xảy ra;
* ``prescriptive`` — nên làm gì.
"""

from __future__ import annotations

import pandas as pd

from retail_forecasting.analytics import AnalyticsMarts
from retail_forecasting.config import MODEL_SETTINGS
from retail_forecasting.reporting.formatting import compact, number, percent
from retail_forecasting.reporting.labels import group_label

Insight = dict[str, str]


def _insight(level: str, title: str, text: str) -> Insight:
    return {"level": level, "title": title, "text": text}


def _revenue(marts: AnalyticsMarts, forecast: dict) -> list[Insight]:
    kpi = marts.kpis["revenue"]
    annual = marts.tables["revenue_annual"]
    full = annual[annual["is_full_year"]]
    worst = full.loc[full["yoy_growth_pct"].idxmin()]
    odd = full[full["year"] % 2 == 1]["gross_margin_pct"].mean()
    even = full[full["year"] % 2 == 0]["gross_margin_pct"].mean()
    season = marts.tables["seasonality_month"].set_index("month")["avg_revenue"]
    peak_month, trough_month = int(season.idxmax()), int(season.idxmin())
    peak_season = ", ".join(str(month) for month in sorted(season.nlargest(3).index))
    return [
        _insight(
            "descriptive",
            "Đỉnh rồi suy giảm",
            f"Doanh thu đạt đỉnh {compact(kpi['peak_revenue'])} năm {kpi['peak_year']}, đến năm "
            f"{kpi['latest_year']} còn {compact(kpi['revenue'])} "
            f"({percent(kpi['decline_from_peak_pct'], signed=True)} so với đỉnh). Tăng trưởng kép "
            f"{kpi['cagr_from_year']}–{kpi['latest_year']} là "
            f"{percent(kpi['cagr_pct'], signed=True)}/năm; riêng {kpi['latest_year']} hồi phục "
            f"{percent(kpi['revenue_yoy_pct'], signed=True)}.",
        ),
        _insight(
            "diagnostic",
            "Một cú gãy, không phải trượt dần",
            f"Phần lớn mức giảm dồn vào năm {int(worst['year'])}: doanh thu "
            f"{percent(worst['yoy_growth_pct'], signed=True)} chỉ trong một năm, sau đó đi ngang. "
            f"Biên lợi nhuận gộp lại dao động theo năm chẵn/lẻ — trung bình {percent(odd)} ở năm "
            f"lẻ so với {percent(even)} ở năm chẵn — trùng với lịch các đợt giảm giá sâu chỉ tổ "
            "chức vào năm lẻ (xem trang Marketing).",
        ),
        _insight(
            "predictive",
            f"Dự báo {forecast['forecast_year']}",
            f"Mô hình dự báo doanh thu năm {forecast['forecast_year']} đạt "
            f"{compact(forecast['revenue_2023'])} "
            f"({percent(forecast['revenue_2023_vs_latest_pct'], signed=True)} so với "
            f"{kpi['latest_year']}), biên lợi nhuận gộp {percent(forecast['margin_2023_pct'])}. "
            f"Mùa vụ lặp lại rõ: tháng {peak_month} cao gấp "
            f"{number(season.max() / season.min(), 1)} lần tháng {trough_month} về doanh thu "
            "trung bình ngày.",
        ),
        _insight(
            "prescriptive",
            "Ưu tiên biên lợi nhuận trước doanh số",
            "Doanh thu đã ngừng rơi nhưng lợi nhuận còn mỏng và thất thường. Hai đòn bẩy rõ nhất "
            "từ dữ liệu: siết các chương trình giảm giá bán dưới giá vốn, và dồn nguồn lực (hàng, "
            f"ngân sách quảng cáo) cho mùa cao điểm — các tháng {peak_season}.",
        ),
    ]


def _customers(marts: AnalyticsMarts) -> list[Insight]:
    kpi = marts.kpis["customers"]
    segments = marts.tables["customer_segments"].set_index("rfm_segment")
    activity = marts.tables["customer_activity_by_year"]
    latest = activity.iloc[-1]
    peak_new = activity.loc[activity["new_customers"].iloc[1:].idxmax()]
    cohort = marts.tables["customer_cohort_by_year"]
    month_one = cohort[cohort["period_number"] == 1].set_index("cohort_year")["retention_rate"]
    channel = marts.tables["customer_channel_value"]["avg_ltv_per_buyer"]
    at_risk = segments.loc["At Risk"]
    return [
        _insight(
            "descriptive",
            "Giá trị tập trung vào nhóm Champions",
            f"Trong {number(kpi['total_customers'])} khách đăng ký, nhóm Champions chỉ chiếm "
            f"{percent(segments.loc['Champions', 'customer_share_pct'])} số khách nhưng tạo ra "
            f"{percent(segments.loc['Champions', 'revenue_share_pct'])} doanh thu luỹ kế. Ở đầu "
            f"còn lại, {percent(kpi['never_purchased_pct'])} khách chưa từng mua và "
            f"{percent(kpi['lost_pct'])} đã rời bỏ (Lost).",
        ),
        _insight(
            "diagnostic",
            "Nguồn khách mới cạn dần",
            f"Số khách mua lần đầu giảm từ {number(peak_new['new_customers'])} "
            f"({int(peak_new['year'])}) xuống {number(latest['new_customers'])} "
            f"({int(latest['year'])}). Năm {int(latest['year'])}, "
            f"{percent(latest['returning_customers'] / latest['active_customers'] * 100)} người "
            "mua là khách cũ. Tỷ lệ quay lại sau một tháng cũng yếu dần theo từng thế hệ khách: "
            f"{percent(month_one.iloc[0])} với cohort {int(month_one.index[0])}, còn "
            f"{percent(month_one.iloc[-1])} với cohort {int(month_one.index[-1])}.",
        ),
        _insight(
            "predictive",
            "Nhóm có nguy cơ rời bỏ kế tiếp",
            f"{number(at_risk['customers'])} khách At Risk từng mua trung bình "
            f"{number(at_risk['avg_frequency'], 1)} đơn nhưng đã vắng mặt khoảng "
            f"{number(at_risk['avg_recency_days'] / 365, 1)} năm. Nhóm này nắm "
            f"{percent(at_risk['revenue_share_pct'])} doanh thu luỹ kế; nếu không có tác động, họ "
            "sẽ trượt sang Lost.",
        ),
        _insight(
            "prescriptive",
            "Giữ chân trước, thu hút sau",
            "Chăm sóc riêng Champions và Loyal (hai nhóm tạo phần lớn doanh thu), chạy win-back "
            "cho At Risk, và kích hoạt nhóm chưa từng mua bằng ưu đãi đơn đầu. Giá trị vòng đời "
            f"gần như không phụ thuộc kênh thu hút ({compact(channel.min(), 1)}–"
            f"{compact(channel.max(), 1)}), nên ngân sách thu hút nên phân bổ theo chi phí từng "
            "kênh thay vì kỳ vọng kênh nào mang về khách tốt hơn.",
        ),
    ]


def _products(marts: AnalyticsMarts) -> list[Insight]:
    kpi = marts.kpis["products"]
    perf = marts.tables["product_category_performance"]
    best = perf.loc[perf["gross_margin_pct"].idxmax()]
    worst = perf.loc[perf["gross_margin_pct"].idxmin()]
    matrix = marts.tables["product_return_matrix"]["return_rate_pct"]
    reason = marts.tables["product_return_reasons"].iloc[0]
    bottom = marts.tables["product_ranking"].query("rank_group == 'bottom'")
    loss_share = kpi["loss_making_products"] / kpi["products_sold"] * 100
    return [
        _insight(
            "descriptive",
            "Một danh mục gánh cả doanh nghiệp",
            f"{kpi['top_category']} mang về {percent(kpi['top_category_share_pct'])} doanh thu. "
            f"Trong {number(marts.row_counts['products'])} mã thuộc danh mục sản phẩm, chỉ "
            f"{number(kpi['products_sold'])} mã từng phát sinh doanh số.",
        ),
        _insight(
            "diagnostic",
            "Nhiều mã doanh thu lớn nhưng bán lỗ",
            f"{number(kpi['loss_making_products'])} mã ({percent(loss_share)}) có lợi nhuận gộp "
            "luỹ kế âm. Đây không phải hàng ế: nhóm đáy gồm những mã doanh thu rất lớn "
            f"(trung bình {compact(bottom['revenue'].mean(), 0)}/mã) nhưng biên chỉ khoảng "
            f"{percent(bottom['gross_margin_pct'].mean())} — giá bán thực tế nằm dưới giá vốn. "
            f"Theo danh mục, {best['category']} có biên cao nhất "
            f"({percent(best['gross_margin_pct'])}), {worst['category']} thấp nhất "
            f"({percent(worst['gross_margin_pct'])}).",
        ),
        _insight(
            "diagnostic",
            "Trả hàng: vấn đề kích cỡ, không phải danh mục",
            f"Tỷ lệ trả hàng chung là {percent(kpi['return_rate_pct'])} và gần như đồng đều trên "
            f"mọi ô danh mục × kích cỡ ({percent(matrix.min())}–{percent(matrix.max())}). Lý do "
            f"hàng đầu là sai kích cỡ ({percent(reason['share_pct'])} số lượt trả). Điểm đánh giá "
            f"trung bình {number(kpi['avg_rating'], 2)}/5 ổn định qua các năm.",
        ),
        _insight(
            "prescriptive",
            "Sửa giá trước khi sửa danh mục",
            "Rà soát giá bán và giá vốn của các mã doanh thu lớn nhưng biên âm — đây là khoản lợi "
            "nhuận thu hồi nhanh nhất. Bổ sung bảng quy đổi và gợi ý kích cỡ để giảm lượt trả do "
            f"sai cỡ. Về dài hạn, mở rộng {best['category']} để giảm phụ thuộc vào "
            f"{kpi['top_category']}.",
        ),
    ]


def _marketing(marts: AnalyticsMarts, forecast: dict) -> list[Insight]:
    kpi = marts.kpis["marketing"]
    margin = marts.tables["marketing_promo_margin_by_year"]
    promo_margin = margin[margin["promo_label"] == "Có khuyến mãi"]
    no_promo_margin = margin[margin["promo_label"] == "Không khuyến mãi"]
    campaigns = marts.tables["marketing_promo_campaigns"]
    worst = campaigns.iloc[0]
    healthy = campaigns[campaigns["gross_margin_pct"] > 5].sort_values(
        "gross_margin_pct", ascending=False
    )
    conversion = marts.tables["marketing_conversion_by_year"]
    first, last = conversion.iloc[0], conversion.iloc[-1]
    channel = marts.tables["marketing_channel_aov"]["aov_vs_overall_pct"]
    insights = [
        _insight(
            "descriptive",
            "Khuyến mãi phủ rộng nhưng không kéo giỏ hàng",
            f"{percent(kpi['promo_orders_pct'])} đơn có khuyến mãi. Trên các đơn này giá bán thấp "
            f"hơn giá niêm yết {percent(kpi['avg_price_cut_pct'])}; tính cả khoản giảm trừ ghi "
            "thêm trên đơn, số tiền thực trả thấp hơn giá niêm yết "
            f"{percent(kpi['avg_discount_pct'])}. Giá trị đơn có khuyến mãi "
            f"({compact(kpi['aov_promo'], 1)}) thấp hơn "
            f"{percent((1 - kpi['aov_promo'] / kpi['aov_no_promo']) * 100)} so với đơn không "
            f"khuyến mãi ({compact(kpi['aov_no_promo'], 1)}): khuyến mãi không kéo giỏ hàng lớn "
            "hơn.",
        ),
        _insight(
            "diagnostic",
            "Khuyến mãi đang ăn vào lợi nhuận",
            "Hàng bán không khuyến mãi giữ biên lợi nhuận gộp quanh "
            f"{percent(no_promo_margin['gross_margin_pct'].mean())}; hàng bán có khuyến mãi chỉ "
            f"đạt {percent(promo_margin['gross_margin_pct'].mean())} và âm ở các năm lẻ. Thủ "
            f"phạm là {worst['campaign']} (giảm {number(worst['discount_value'])}%): biên "
            f"{percent(worst['gross_margin_pct'])}, mất {compact(-worst['gross_profit'], 1)} lợi "
            f"nhuận gộp qua {int(worst['editions'])} lần tổ chức. Các biên này tính trên doanh "
            "thu ghi nhận; tính trên tiền thực thu (đã trừ khoản giảm trừ trên đơn) thì chỉ còn "
            f"{int((campaigns['cash_margin_pct'] > 0).sum())} trong {len(campaigns)} chương trình "
            f"có biên dương, và biên của {worst['campaign']} là "
            f"{percent(worst['cash_margin_pct'])}.",
        ),
        _insight(
            "diagnostic",
            "Lưu lượng tăng, chuyển đổi giảm",
            f"Phiên truy cập web tăng {percent((last['sessions'] / first['sessions'] - 1) * 100)} "
            f"từ {int(first['year'])} đến {int(last['year'])}, nhưng số đơn trên 100 phiên giảm "
            f"từ {number(first['orders_per_100_sessions'], 2)} xuống "
            f"{number(last['orders_per_100_sessions'], 2)}. Vấn đề nằm ở chuyển đổi chứ không "
            "phải lượng truy cập. Sáu kênh đặt hàng có giá trị đơn gần như bằng nhau (lệch tối đa "
            f"{percent(channel.abs().max(), 2)} so với mức chung).",
        ),
    ]
    blowout = forecast.get("blowout_month")
    if blowout:
        insights.append(
            _insight(
                "predictive",
                "Năm lẻ kế tiếp lặp lại kịch bản cũ",
                f"Giai đoạn dự báo có một năm lẻ ({forecast['forecast_year']}). Mô hình dự báo "
                "biên lợi nhuận gộp tháng "
                f"{blowout['label']} là {percent(blowout['gross_margin_pct'])}, so với "
                f"{percent(forecast['margin_2023_pct'])} của cả năm — đúng thời điểm "
                f"{worst['campaign']} diễn ra trong các năm lẻ trước.",
            )
        )
    insights.append(
        _insight(
            "prescriptive",
            "Thiết kế lại khuyến mãi theo biên lợi nhuận",
            f"Dừng hoặc đặt trần giảm giá cho {worst['campaign']} theo biên của từng sản phẩm. "
            f"Giữ các chương trình giảm nhẹ còn sinh lời ("
            f"{', '.join(healthy['campaign'].head(2))}: biên "
            f"{percent(healthy['gross_margin_pct'].head(2).min())}–"
            f"{percent(healthy['gross_margin_pct'].head(2).max())}). Chuyển một phần ngân sách "
            "kéo truy cập sang tối ưu chuyển đổi.",
        )
    )
    return insights


def _operations(marts: AnalyticsMarts, forecast: dict) -> list[Insight]:
    kpi = marts.kpis["operations"]
    region = marts.tables["operations_delivery_by_region"]["total_lead_time"]
    days = marts.tables["operations_delivery_days"]
    inventory = marts.tables["operations_inventory_by_year"]
    first, last = inventory.iloc[0], inventory.iloc[-1]
    impact = marts.tables["operations_stockout_impact"].set_index("stockout_bucket")
    severe = impact.loc[["3-4", "5-7", "8+"]]
    severe_sell_through = (
        (severe["sell_through_pct"] * severe["snapshots"]).sum() / severe["snapshots"].sum()
    )
    return [
        _insight(
            "descriptive",
            "Giao hàng ổn định nhưng không nhanh",
            f"Thời gian giao trung bình {number(kpi['avg_delivery_days'], 1)} ngày sau "
            f"{number(kpi['avg_processing_days'], 1)} ngày xử lý, trải đều từ "
            f"{int(days['delivery_days'].min())} đến {int(days['delivery_days'].max())} ngày; "
            f"{percent(kpi['slow_delivery_pct'])} đơn mất từ 6 ngày trở lên. Ba vùng gần như "
            f"không khác nhau (chênh {number(region.max() - region.min(), 3)} ngày) và chỉ số "
            "này cũng không đổi qua các năm.",
        ),
        _insight(
            "diagnostic",
            "Vừa hết hàng vừa tồn dư",
            f"{percent(kpi['stockout_snapshot_pct'])} lượt kiểm kê tháng có ngày hết hàng, trong "
            f"khi {percent(kpi['overstock_snapshot_pct'])} bị gắn cờ tồn dư — và "
            f"{percent(kpi['both_flags_pct'])} dính cả hai cờ trong cùng một tháng. Tổng lượng "
            "tồn không thiếu: số ngày tồn kho trung vị tăng từ "
            f"{number(first['median_days_of_supply'])} ({int(first['year'])}) lên "
            f"{number(last['median_days_of_supply'])} ({int(last['year'])}), còn sell-through "
            f"giảm từ {percent(first['sell_through_pct'])} xuống "
            f"{percent(last['sell_through_pct'])}. Vấn đề là nhịp nhập hàng lệch với nhịp bán.",
        ),
        _insight(
            "predictive",
            "Nhu cầu theo mùa có thể lập kế hoạch trước",
            f"Dự báo doanh thu trung bình ngày của tháng cao điểm ({forecast['peak_month']}) gấp "
            f"{number(forecast['peak_to_trough'], 1)} lần tháng thấp điểm "
            f"({forecast['trough_month']}). Các tháng hết hàng kéo dài (từ 3 ngày) tuy hiếm "
            f"nhưng rơi vào hàng bán chạy — sell-through {percent(severe_sell_through)} — nên "
            "mỗi lần hết hàng là doanh thu mất thật.",
        ),
        _insight(
            "prescriptive",
            "Nhập hàng theo dự báo, không theo thói quen",
            "Dùng dự báo ngày để đặt điểm tái đặt hàng cho nhóm bán chạy trước mùa cao điểm, "
            "đồng thời ngừng bổ sung các mã có số ngày tồn vượt một năm. Về giao hàng, cam kết "
            "mốc 5 ngày sẽ loại được nhóm đơn chậm vốn gắn với lý do trả hàng \"giao trễ\".",
        ),
    ]


def _span(low: float, high: float, signed: bool = False) -> str:
    """Một khoảng phần trăm gọn: ``17,3%–25,9%``."""
    return f"{percent(low, signed=signed)}–{percent(high, signed=signed)}"


def _forecast(forecast: dict, importance: pd.DataFrame) -> list[Insight]:
    evaluation = forecast["evaluation"]
    revenue, cogs = evaluation["Revenue"], evaluation["COGS"]
    folds = evaluation["folds"]
    intervals = forecast["intervals"]
    band = intervals["Revenue"]["80"]
    top = (
        importance[importance["target"] == "Revenue"]
        .sort_values("shap_share_pct", ascending=False)
        .head(3)
    )
    quiet = importance[(importance["target"] == "Revenue") & (importance["shap_share_pct"] < 0.5)]
    # Cờ ngày lễ bật ~1 lần/năm, ít hơn số mẫu tối thiểu của một lá → cây không thể tách theo chúng.
    holiday_note = (
        " Riêng các cờ ngày lễ không được dùng tới: mỗi cờ chỉ bật khoảng một lần mỗi năm, ít hơn "
        f"số mẫu tối thiểu của một lá ({MODEL_SETTINGS.lightgbm['min_child_samples']}), nên cây "
        "không thể tách nhánh theo chúng; hiệu ứng ngày lễ chỉ được bắt gián tiếp qua mùa vụ năm."
        if (quiet["group"] == "Holidays").any()
        else ""
    )
    scoring_note = (
        "Điểm ensemble của mỗi fold dùng trọng số trộn chọn trên các fold còn lại, nên không fold "
        "nào tự chấm điểm cho mình."
        if evaluation["out_of_sample"]
        else "Trọng số trộn được chọn trên fold đầu tiên nên điểm ensemble của fold đó là lạc quan."
    )

    def versus_lightgbm(scope: dict) -> str:
        wins = scope["ensemble_wins"]
        return "mọi fold" if wins == folds else f"{wins}/{folds} fold"

    coverage_note = (
        "Khi kiểm chứng trên fold giữ lại"
        if intervals["out_of_sample"]
        else "Trên chính dữ liệu dùng để dựng khoảng"
    )
    return [
        _insight(
            "descriptive",
            "Chỉ dùng lịch, không dùng độ trễ",
            f"Mô hình dự báo {forecast['horizon_days']} ngày liên tiếp bằng "
            f"{forecast['n_features']} đặc trưng suy ra hoàn toàn từ ngày tháng (mùa vụ, Tết, "
            "ngày lễ, lịch khuyến mãi, xu hướng). Không có đặc trưng lag nên không phải dự báo đệ "
            "quy và sai số không cộng dồn theo thời gian.",
        ),
        _insight(
            "diagnostic",
            "Mô hình có đáng công so với cách làm ngây thơ?",
            "Mốc so sánh là cách dự báo không cần mô hình: lấy lại giá trị của cùng ngày năm "
            f"trước. Trên {folds} fold kiểm định, ensemble có MAE "
            f"{compact(revenue['mae_min'], 0)}–{compact(revenue['mae_max'], 0)}/ngày cho doanh thu "
            f"(khoảng {percent(revenue['mae_pct_of_mean'])} doanh thu ngày trung bình), thấp hơn "
            f"baseline {_span(revenue['skill_min'], revenue['skill_max'])}; với giá vốn là "
            f"{_span(cogs['skill_min'], cogs['skill_max'])}. {scoring_note}",
        ),
        _insight(
            "diagnostic",
            "Trộn mô hình có hơn một mô hình đơn lẻ?",
            f"So với LightGBM đơn lẻ, ensemble có MAE thấp hơn trên {versus_lightgbm(revenue)} ở "
            f"doanh thu (trung bình {compact(revenue['mae_mean'], 0)} so với "
            f"{compact(revenue['lightgbm_mae_mean'], 0)}) và trên {versus_lightgbm(cogs)} ở giá vốn "
            f"({compact(cogs['mae_mean'], 0)} so với {compact(cogs['lightgbm_mae_mean'], 0)}). Lợi ích "
            "là có thật nhưng nhỏ hơn nhiều so với khoảng cách giữa mô hình và baseline.",
        ),
        _insight(
            "diagnostic",
            "Mô hình dựa vào đâu",
            f"Ba nhóm đặc trưng — {', '.join(top['group'].map(group_label))} — chiếm "
            f"{percent(top['shap_share_pct'].sum())} tổng đóng góp SHAP của LightGBM cho doanh "
            f"thu. Ngược lại, nhóm {', '.join(quiet['group'].map(group_label)) or 'không có'} "
            f"gần như không đóng góp.{holiday_note}",
        ),
        _insight(
            "predictive",
            "Bức tranh 18 tháng tới",
            f"Tổng doanh thu dự báo cho {forecast['horizon_days']} ngày là "
            f"{compact(forecast['total_revenue'])}, giá vốn {compact(forecast['total_cogs'])}. "
            f"Năm {forecast['forecast_year']} dự báo đạt {compact(forecast['revenue_2023'])} "
            f"({percent(forecast['revenue_2023_vs_latest_pct'], signed=True)} so với năm trước). "
            "Mô hình giả định lịch khuyến mãi và hành vi mùa vụ tiếp tục như quá khứ; thay đổi "
            "chính sách khuyến mãi sẽ làm dự báo lệch.",
        ),
        _insight(
            "predictive",
            "Mỗi con số dự báo đi kèm một khoảng",
            "Dự báo theo ngày không phải con số chắc chắn. Khoảng dự báo 80% của doanh thu trải "
            f"từ {percent(band['lower_pct'], signed=True)} đến "
            f"{percent(band['upper_pct'], signed=True)} quanh giá trị dự báo, dựng từ sai số thực "
            f"tế trong backtest. {coverage_note}, khoảng 80% chứa "
            f"{_span(intervals['coverage']['80']['min'], intervals['coverage']['80']['max'])} số "
            "ngày thực tế và khoảng 95% chứa "
            f"{_span(intervals['coverage']['95']['min'], intervals['coverage']['95']['max'])}. "
            "Với phần dự báo xa hơn 12 tháng, độ phủ chưa được kiểm chứng.",
        ),
    ]


def build_insights(marts: AnalyticsMarts, forecast: dict, importance: pd.DataFrame) -> dict:
    """Nhận định của sáu trang phân tích, khoá theo mã trang."""
    return {
        "revenue": _revenue(marts, forecast),
        "customers": _customers(marts),
        "products": _products(marts),
        "marketing": _marketing(marts, forecast),
        "operations": _operations(marts, forecast),
        "forecast": _forecast(forecast, importance),
    }
