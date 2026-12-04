-- Câu hỏi : Chương trình khuyến mãi nào đang bán lỗ?
-- Kỹ thuật: xử lý chuỗi (GLOB, substr), JOIN, COUNT(DISTINCT), hàm cửa sổ RANK.
-- Đối chiếu: data/processed/marketing_promo_campaigns.csv.
--
-- Tên chương trình có dạng "Spring Sale 2013"; bỏ hậu tố năm để gộp các lần tổ chức của cùng
-- một chương trình. Mức giảm của một chương trình không đổi qua các năm nên MAX() là đủ.
--
-- Khuyến mãi được ghi ở hai nơi: unit_price đã thấp hơn giá niêm yết products.price, và
-- discount_amount còn trừ thêm vào số tiền thanh toán. Ba cột cuối đo độ sâu thật của khuyến mãi:
--     price_cut_pct    giá bán thấp hơn giá niêm yết bao nhiêu
--     paid_vs_list_pct số tiền thực trả thấp hơn giá niêm yết bao nhiêu
--     cash_margin_pct  biên gộp tính trên tiền thực thu (doanh thu đã trừ discount_amount)

WITH campaigns AS (
    SELECT
        promo_id,
        discount_value,
        CASE
            WHEN promo_name GLOB '* [0-9][0-9][0-9][0-9]'
                THEN substr(promo_name, 1, length(promo_name) - 5)
            ELSE promo_name
        END AS campaign
    FROM promotions
),

promo_lines AS (
    SELECT
        c.campaign,
        c.discount_value,
        oi.promo_id,
        oi.order_id,
        oi.quantity * oi.unit_price                        AS line_revenue,
        oi.quantity * oi.unit_price - oi.quantity * p.cogs AS line_gross_profit,
        oi.quantity * p.price                              AS line_list_value,
        oi.discount_amount
    FROM order_items AS oi
    JOIN campaigns   AS c ON c.promo_id   = oi.promo_id
    JOIN products    AS p ON p.product_id = oi.product_id
),

by_campaign AS (
    SELECT
        campaign,
        MAX(discount_value)       AS discount_value,
        COUNT(DISTINCT promo_id)  AS editions,
        COUNT(DISTINCT order_id)  AS orders,
        SUM(line_revenue)         AS revenue,
        SUM(line_gross_profit)    AS gross_profit,
        SUM(line_list_value)      AS list_value,
        SUM(discount_amount)      AS discount_amount
    FROM promo_lines
    GROUP BY campaign
)

SELECT
    campaign,
    discount_value,
    editions,
    orders,
    revenue,
    gross_profit,
    gross_profit * 100.0 / revenue                                      AS gross_margin_pct,
    (1 - revenue / list_value) * 100                                    AS price_cut_pct,
    (1 - (revenue - discount_amount) / list_value) * 100                AS paid_vs_list_pct,
    (gross_profit - discount_amount) * 100.0 / (revenue - discount_amount) AS cash_margin_pct,
    RANK() OVER (ORDER BY gross_profit * 1.0 / revenue)                 AS margin_rank
FROM by_campaign
ORDER BY margin_rank;
