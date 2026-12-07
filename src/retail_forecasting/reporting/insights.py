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

from retail_forecasting.analytics import AnalyticsMarts
from retail_forecasting.reporting.formatting import compact, number, percent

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
            f"Dự báo doanh thu năm {forecast['forecast_year']} đạt "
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
                f"Giai đoạn dự báo có một năm lẻ ({forecast['forecast_year']}). Dự báo cho thấy "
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
            f"{number(last['median_days_of_supply'])} ({int(last['year'])}), còn tỷ lệ bán hết "
            f"giảm từ {percent(first['sell_through_pct'])} xuống "
            f"{percent(last['sell_through_pct'])}. Vấn đề là nhịp nhập hàng lệch với nhịp bán.",
        ),
        _insight(
            "predictive",
            "Nhu cầu theo mùa có thể lập kế hoạch trước",
            f"Dự báo doanh thu trung bình ngày của tháng cao điểm ({forecast['peak_month']}) gấp "
            f"{number(forecast['peak_to_trough'], 1)} lần tháng thấp điểm "
            f"({forecast['trough_month']}). Các tháng hết hàng kéo dài (từ 3 ngày) tuy hiếm "
            f"nhưng rơi vào hàng bán chạy — tỷ lệ bán hết {percent(severe_sell_through)} — nên "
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


def _forecast(forecast: dict) -> list[Insight]:
    """Nhận định của trang Dự báo, viết cho người dùng số liệu.

    Trang chỉ nói điều cần biết để dùng dự báo: con số, độ tin cậy nói bằng lời thường và khi nào cần
    tự điều chỉnh. Đánh giá kỹ thuật (MAE từng fold, so sánh từng mô hình, SHAP) nằm trong tài liệu dự
    án và các tệp ``outputs/``, không đưa lên trang.
    """
    evaluation = forecast["evaluation"]
    revenue = evaluation["Revenue"]
    intervals = forecast["intervals"]
    coverage = intervals["coverage"]["80"]
    return [
        _insight(
            "predictive",
            f"Bức tranh {forecast['horizon_days'] // 30} tháng tới",
            f"Tổng doanh thu dự báo cho {forecast['horizon_days']} ngày tới là "
            f"{compact(forecast['total_revenue'])}, giá vốn {compact(forecast['total_cogs'])}. "
            f"Năm {forecast['forecast_year']} dự báo đạt {compact(forecast['revenue_2023'])} "
            f"({percent(forecast['revenue_2023_vs_latest_pct'], signed=True)} so với năm trước).",
        ),
        _insight(
            "diagnostic",
            "Tin được tới đâu",
            "Dự báo đã được thử lại trên các năm 2021–2022 như chưa biết trước số thực tế. Mỗi "
            f"ngày, dự báo lệch trung bình khoảng {percent(revenue['mae_pct_of_mean'])} doanh thu "
            "ngày, sát hơn việc lấy luôn số cùng ngày năm trước "
            f"(lệch ít hơn {_span(revenue['skill_min'], revenue['skill_max'])}). Cộng theo "
            "tháng thì sai lệch nhỏ hơn nhiều vì ngày cao, ngày thấp bù cho nhau.",
        ),
        _insight(
            "predictive",
            "Lập kế hoạch theo một khoảng, không theo một con số",
            "Mỗi ngày dự báo có mức thấp và mức cao: khi thử lại, khoảng 80% chứa "
            f"{_span(coverage['min'], coverage['max'])} số ngày thực tế. Dùng mức thấp để cam kết "
            "chi phí, mức cao để chuẩn bị hàng và nhân sự. Phần xa hơn 12 tháng nên xem là tham khảo.",
        ),
        _insight(
            "prescriptive",
            "Khi nào cần tự điều chỉnh",
            "Dự báo dựa vào lịch: mùa vụ trong năm, thứ trong tuần, đầu và cuối tháng, Tết, ngày "
            "lễ, lịch khuyến mãi quen thuộc. Khi có thay đổi lịch không biết trước — đổi giá, "
            "chương trình khuyến mãi mới, đứt nguồn hàng, mở kênh bán mới — hãy cộng hoặc trừ phần "
            "ảnh hưởng, rồi cập nhật lại dự báo khi có số tháng mới.",
        ),
    ]


def _priority(marts: AnalyticsMarts) -> list[Insight]:
    """Khách ưu tiên: kết quả, kiểm chứng ngoài mẫu và việc nên làm."""
    backtest = marts.tables["customer_priority_backtest"]
    latest = backtest.iloc[-1]
    plan = marts.tables["customer_priority_plan"].set_index("decile")
    top30 = plan.loc[plan.index <= 3]
    low = plan.loc[plan.index >= 7, "buy_probability"]
    mid = plan.loc[(plan.index >= 4) & (plan.index <= 6), "buy_probability"]
    rule = backtest.dropna(subset=["rule_revenue_error"]).iloc[-2:]
    next_year = int(latest["year"]) + 1
    return [
        _insight(
            "descriptive",
            "10% khách giữ một phần ba doanh thu",
            f"Xếp hạng khách bằng dữ liệu đến hết {int(latest['year']) - 1}, 10% khách đứng đầu mang "
            f"lại {percent(latest['rfm_10'] * 100)} doanh thu của khách cũ năm {int(latest['year'])}; "
            f"{percent(latest['top_buyer_rate'] * 100)} trong số họ mua lại, so với "
            f"{percent(latest['bottom_buyer_rate'] * 100)} ở 10% khách cuối bảng.",
        ),
        _insight(
            "diagnostic",
            f"Đúng ở cả {len(backtest)} năm thử",
            f"Từ {int(backtest['year'].min())} đến {int(latest['year'])}, năm nào 10% khách đứng đầu "
            f"cũng mang lại {_span(backtest['rfm_10'].min() * 100, backtest['rfm_10'].max() * 100)} doanh "
            f"thu năm sau, gấp {number(backtest['rfm_10'].min() * 10, 1)}–"
            f"{number(backtest['rfm_10'].max() * 10, 1)} lần chọn ngẫu nhiên; chỉ xét lần mua gần "
            f"nhất thì được {_span(backtest['recency_10'].min() * 100, backtest['recency_10'].max() * 100)}. "
            f"Khách cũ tạo {_span(backtest['existing_share'].min() * 100, backtest['existing_share'].max() * 100)} "
            "doanh thu mỗi năm.",
        ),
        _insight(
            "predictive",
            f"Dự kiến {next_year} từ khách cũ",
            f"Khoảng {number(plan['expected_buyers'].sum())} khách sẽ mua lại, mang về "
            f"{compact(plan['expected_revenue'].sum())}; 30% khách đứng đầu chiếm "
            f"{percent(top30['expected_revenue'].sum() / plan['expected_revenue'].sum() * 100)}. Cách "
            "tính này (lấy kết quả năm trước của từng nhóm) lệch "
            + " và ".join(
                f"{percent(row.rule_revenue_error * 100, signed=True)} năm {int(row.year)}"
                for row in rule.itertuples()
            )
            + f" về doanh thu; năm có cú gãy như {int(backtest.loc[backtest['rule_revenue_error'].idxmax(), 'year'])} "
            f"thì lệch {percent(backtest['rule_revenue_error'].max() * 100, signed=True)}.",
        ),
        _insight(
            "prescriptive",
            "Chia việc chăm sóc theo nhóm",
            f"Nhóm 1 ({number(plan.loc[1, 'customers'])} khách): giữ chân, ưu đãi riêng. Nhóm 2–3: "
            "chăm sóc định kỳ. Nhóm 4–6 chỉ "
            f"{_span(mid.min() * 100, mid.max() * 100)} mua lại: kích hoạt có chọn lọc. Nhóm 7–10 "
            f"còn {_span(low.min() * 100, low.max() * 100)}: chỉ dùng kênh chi phí thấp. Tập trung vào "
            f"30% khách đầu bảng là đã phủ {percent(latest['rfm_30'] * 100)} doanh thu khách cũ năm sau.",
        ),
    ]


_PATTERN_LABELS = {
    "smooth": "bán đều",
    "erratic": "dao động mạnh",
    "intermittent": "ngắt quãng",
    "lumpy": "ngắt quãng, dao động mạnh",
}


def _assortment(marts: AnalyticsMarts) -> list[Insight]:
    """Mã hàng ưu tiên: nhóm ABC, nhịp bán, kiểm chứng và việc nên làm."""
    plan = marts.tables["product_sku_plan"]
    year = int(marts.tables["product_abc_persistence"]["next_year"].max())
    a_items = plan[plan["abc"] == "A"]
    persistence = marts.tables["product_abc_persistence"]
    stock = marts.tables["product_stockout_by_class"].set_index("abc")
    error = marts.tables["product_forecastability"]
    by_pattern = error[error["by"] == "pattern"].set_index("group")["wape"]
    others = by_pattern.drop("smooth")
    return [
        _insight(
            "descriptive",
            f"{number(len(a_items))} mã tạo 80% doanh thu",
            f"Năm {year}, {number(len(a_items))} mã nhóm A — "
            f"{percent(len(a_items) / len(plan) * 100)} số mã có bán — tạo 80% doanh thu; "
            f"{number((a_items['pattern'] == 'smooth').sum())} mã trong đó bán đều quanh năm.",
        ),
        _insight(
            "diagnostic",
            f"Đã kiểm chứng {len(persistence)} năm liền",
            "Nhóm A chọn theo một năm vẫn tạo "
            f"{_span(persistence['next_year_share'].min() * 100, persistence['next_year_share'].max() * 100)} "
            f"doanh thu năm sau ({int(persistence['year'].min())}→{int(persistence['next_year'].max())}), "
            f"dù chỉ chiếm {_span(persistence['a_sku_share'].min() * 100, persistence['a_sku_share'].max() * 100)} "
            "số mã. Danh sách năm nay vì vậy dùng được cho năm tới.",
        ),
        _insight(
            "diagnostic",
            "Hàng bán chạy lại hay hết nhất",
            f"Năm {year}, mỗi mã nhóm A hết hàng trung bình {number(stock.loc['A', 'stockout_days'], 1)} ngày, "
            f"gấp {number(stock.loc['A', 'stockout_days'] / stock.loc['C', 'stockout_days'], 1)} lần nhóm C "
            f"({number(stock.loc['C', 'stockout_days'], 1)} ngày): chỗ hụt hàng rơi đúng vào nhóm tạo "
            "nhiều doanh thu nhất.",
        ),
        _insight(
            "predictive",
            "Mã bán đều dự báo sát hơn",
            "Lấy trung bình tháng năm trước làm dự báo cho năm sau: mã bán đều lệch "
            f"{percent(by_pattern['smooth'] * 100)} lượng bán, mã ngắt quãng hoặc dao động mạnh lệch "
            f"{_span(others.min() * 100, others.max() * 100)}.",
        ),
        _insight(
            "prescriptive",
            "Giữ hàng cho nhóm A trước",
            f"Rà điểm đặt hàng lại cho {number(len(a_items))} mã nhóm A trước mùa cao điểm. Mã bán đều: "
            "đặt định kỳ theo dự báo. Mã ngắt quãng: giữ tồn nhỏ, đặt theo đơn thực tế, dùng cách dự "
            "báo riêng cho nhu cầu ngắt quãng. Nhóm C: hạn chế nhập thêm.",
        ),
    ]


def build_insights(marts: AnalyticsMarts, forecast: dict) -> dict:
    """Nhận định của các trang phân tích và ứng dụng, khoá theo mã trang."""
    return {
        "revenue": _revenue(marts, forecast),
        "customers": _customers(marts),
        "products": _products(marts),
        "marketing": _marketing(marts, forecast),
        "operations": _operations(marts, forecast),
        "forecast": _forecast(forecast),
        "priority": _priority(marts),
        "assortment": _assortment(marts),
    }
