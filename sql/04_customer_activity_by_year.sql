-- Câu hỏi : Mỗi năm có bao nhiêu khách mua hàng, trong đó bao nhiêu là khách mới?
-- Kỹ thuật: CTE, hàm cửa sổ MIN() OVER (PARTITION BY), tổng hợp có điều kiện với CASE.
-- Đối chiếu: data/processed/customer_activity_by_year.csv.
--
-- Đơn bị huỷ không tính là một lần mua. "Khách mới" của một năm là khách có năm mua đầu tiên
-- trùng với năm đó.

WITH valid_orders AS (
    SELECT
        o.order_id,
        o.customer_id,
        CAST(strftime('%Y', o.order_date) AS INTEGER) AS year,
        pay.payment_value
    FROM orders        AS o
    LEFT JOIN payments AS pay ON pay.order_id = o.order_id
    WHERE o.order_status <> 'cancelled'
),

with_first_year AS (
    SELECT
        *,
        MIN(year) OVER (PARTITION BY customer_id) AS first_year
    FROM valid_orders
)

SELECT
    year,
    COUNT(DISTINCT customer_id)                                     AS active_customers,
    COUNT(DISTINCT CASE WHEN year = first_year THEN customer_id END) AS new_customers,
    COUNT(DISTINCT CASE WHEN year > first_year THEN customer_id END) AS returning_customers,
    COUNT(*)                                                        AS orders,
    AVG(payment_value)                                              AS aov,
    COUNT(*) * 1.0 / COUNT(DISTINCT customer_id)                    AS orders_per_customer
FROM with_first_year
GROUP BY year
ORDER BY year;
