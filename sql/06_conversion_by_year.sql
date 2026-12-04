-- Câu hỏi : Lưu lượng web tăng có kéo theo số đơn hàng không?
-- Kỹ thuật: hai CTE tổng hợp độc lập rồi JOIN, hàm cửa sổ LAG.
-- Đối chiếu: data/processed/marketing_conversion_by_year.csv.
--
-- Vì sao tổng hợp trước rồi mới nối: web_traffic có grain theo ngày, orders có grain theo đơn.
-- Nối trực tiếp hai bảng theo ngày sẽ nhân số phiên lên theo số đơn của ngày đó.
-- Đây là tỷ lệ chuyển đổi xấp xỉ ở mức toàn site vì dữ liệu không gắn phiên với đơn hàng.

WITH traffic AS (
    SELECT
        CAST(strftime('%Y', date) AS INTEGER) AS year,
        SUM(sessions)                         AS sessions,
        SUM(unique_visitors)                  AS unique_visitors
    FROM web_traffic
    GROUP BY 1
),

order_counts AS (
    SELECT
        CAST(strftime('%Y', order_date) AS INTEGER) AS year,
        COUNT(*)                                    AS orders
    FROM orders
    GROUP BY 1
)

SELECT
    t.year,
    t.sessions,
    t.unique_visitors,
    o.orders,
    o.orders * 100.0 / t.sessions                                        AS orders_per_100_sessions,
    (t.sessions * 1.0 / LAG(t.sessions) OVER (ORDER BY t.year) - 1) * 100 AS sessions_yoy_pct
FROM traffic      AS t
JOIN order_counts AS o ON o.year = t.year
ORDER BY t.year;
