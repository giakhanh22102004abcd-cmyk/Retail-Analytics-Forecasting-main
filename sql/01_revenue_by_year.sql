-- Câu hỏi : Doanh thu, giá vốn và biên lợi nhuận gộp thay đổi thế nào qua từng năm?
-- Kỹ thuật: CTE nối tiếp, JOIN ba bảng, COUNT(DISTINCT), hàm cửa sổ LAG, CASE.
-- Đối chiếu: data/processed/revenue_annual.csv (pandas dựng từ sales.csv).
--
-- Truy vấn dựng lại doanh thu từ các dòng giao dịch chứ không đọc sales.csv. Hai nguồn khớp nhau
-- xác nhận định nghĩa của bảng sales:
--     Revenue = Σ quantity × unit_price      COGS = Σ quantity × products.cogs
-- tính trên mọi đơn hàng, bất kể trạng thái.

WITH order_lines AS (
    SELECT
        CAST(strftime('%Y', o.order_date) AS INTEGER) AS year,
        o.order_date,
        oi.quantity * oi.unit_price                   AS line_revenue,
        oi.quantity * p.cogs                          AS line_cost
    FROM order_items AS oi
    JOIN orders      AS o ON o.order_id   = oi.order_id
    JOIN products    AS p ON p.product_id = oi.product_id
),

annual AS (
    SELECT
        year,
        SUM(line_revenue)                  AS revenue,
        SUM(line_cost)                     AS cogs,
        SUM(line_revenue) - SUM(line_cost) AS gross_profit,
        COUNT(DISTINCT order_date)         AS days
    FROM order_lines
    GROUP BY year
)

SELECT
    year,
    revenue,
    cogs,
    gross_profit,
    gross_profit * 100.0 / revenue AS gross_margin_pct,
    revenue / days                 AS avg_daily_revenue,
    days,
    -- Chỉ so với năm trước khi năm trước đủ ngày (2012 chỉ có nửa cuối năm).
    CASE
        WHEN LAG(days) OVER (ORDER BY year) >= 365
            THEN (revenue / LAG(revenue) OVER (ORDER BY year) - 1) * 100
    END                            AS yoy_growth_pct
FROM annual
ORDER BY year;
