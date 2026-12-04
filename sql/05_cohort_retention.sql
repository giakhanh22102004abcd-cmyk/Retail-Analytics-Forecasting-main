-- Câu hỏi : Trong số khách mua lần đầu ở một tháng, bao nhiêu phần trăm còn mua ở tháng thứ N?
-- Kỹ thuật: CTE đệ quy sinh dãy số, CROSS JOIN dựng lưới đầy đủ, LEFT JOIN + COALESCE.
-- Đối chiếu: data/processed/customer_cohort_retention.csv.
--
-- Điểm dễ sai: nếu chỉ GROUP BY các tháng có khách quay lại thì những tháng không ai quay lại
-- sẽ biến mất khỏi kết quả, và mọi phép lấy trung bình về sau bị đẩy lên. Vì vậy truy vấn dựng
-- trước lưới (cohort × tháng thứ N) rồi mới nối số khách thực tế vào, ô trống nhận giá trị 0.

WITH RECURSIVE
purchases AS (
    -- Mỗi khách một dòng cho mỗi tháng có mua. month_index = số tháng tính từ năm 0,
    -- nên hiệu hai giá trị cho đúng số tháng chênh lệch.
    SELECT DISTINCT
        customer_id,
        CAST(strftime('%Y', order_date) AS INTEGER) * 12
            + CAST(strftime('%m', order_date) AS INTEGER) - 1 AS month_index
    FROM orders
    WHERE order_status <> 'cancelled'
),

first_purchase AS (
    SELECT customer_id, MIN(month_index) AS cohort_index
    FROM purchases
    GROUP BY customer_id
),

cohort_sizes AS (
    SELECT cohort_index, COUNT(*) AS cohort_size
    FROM first_purchase
    GROUP BY cohort_index
),

periods (period_number) AS (
    SELECT 0
    UNION ALL
    SELECT period_number + 1 FROM periods WHERE period_number < 24
),

activity AS (
    SELECT
        f.cohort_index,
        p.month_index - f.cohort_index AS period_number,
        COUNT(*)                       AS active_customers
    FROM purchases      AS p
    JOIN first_purchase AS f ON f.customer_id = p.customer_id
    GROUP BY f.cohort_index, p.month_index - f.cohort_index
)

SELECT
    printf('%04d-%02d', c.cohort_index / 12, c.cohort_index % 12 + 1) AS cohort_month,
    c.cohort_index / 12                                               AS cohort_year,
    g.period_number,
    c.cohort_size,
    COALESCE(a.active_customers, 0)                                   AS active_customers,
    COALESCE(a.active_customers, 0) * 100.0 / c.cohort_size           AS retention_rate
FROM cohort_sizes  AS c
CROSS JOIN periods AS g
LEFT JOIN activity AS a
    ON  a.cohort_index  = c.cohort_index
    AND a.period_number = g.period_number
-- Chỉ giữ các ô đã quan sát được: tháng thứ N của cohort không vượt quá tháng cuối của dữ liệu.
WHERE c.cohort_index + g.period_number <= (SELECT MAX(month_index) FROM purchases)
ORDER BY c.cohort_index, g.period_number;
