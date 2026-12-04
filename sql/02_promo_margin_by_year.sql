-- Câu hỏi : Hàng bán kèm khuyến mãi có biên lợi nhuận gộp bao nhiêu so với hàng bán giá thường?
-- Kỹ thuật: CTE, CASE phân nhóm, tổng hợp hai cấp, hàm cửa sổ SUM() OVER (PARTITION BY).
-- Đối chiếu: data/processed/marketing_promo_margin_by_year.csv.

WITH order_lines AS (
    SELECT
        CAST(strftime('%Y', o.order_date) AS INTEGER)       AS year,
        CASE WHEN oi.promo_id IS NOT NULL THEN 1 ELSE 0 END AS has_promo,
        oi.quantity * oi.unit_price                         AS line_revenue,
        oi.quantity * oi.unit_price - oi.quantity * p.cogs  AS line_gross_profit
    FROM order_items AS oi
    JOIN orders      AS o ON o.order_id   = oi.order_id
    JOIN products    AS p ON p.product_id = oi.product_id
),

by_group AS (
    SELECT
        year,
        has_promo,
        SUM(line_revenue)      AS revenue,
        SUM(line_gross_profit) AS gross_profit
    FROM order_lines
    GROUP BY year, has_promo
)

SELECT
    year,
    has_promo,
    revenue,
    gross_profit,
    gross_profit * 100.0 / revenue                          AS gross_margin_pct,
    -- Tỷ trọng của nhóm trong doanh thu cả năm: chia cho tổng theo cửa sổ năm.
    revenue * 100.0 / SUM(revenue) OVER (PARTITION BY year) AS revenue_share_pct
FROM by_group
ORDER BY year, has_promo;
