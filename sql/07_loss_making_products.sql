-- Câu hỏi : Những mã hàng nào đang bán lỗ, và khoản lỗ tập trung vào bao nhiêu mã?
-- Kỹ thuật: CTE, HAVING, hàm cửa sổ RANK, tổng luỹ kế với khung ROWS, tổng toàn bảng OVER ().
-- Đối chiếu: nhóm "bottom" của data/processed/product_ranking.csv và KPI loss_making_products.
--
-- Cột cumulative_loss_share_pct trả lời câu hỏi kiểu Pareto: N mã lỗ nặng nhất chiếm bao nhiêu
-- phần trăm tổng lỗ gộp — cơ sở để quyết định xem lại giá hay ngừng bán mã nào trước.

WITH product_profit AS (
    SELECT
        p.product_id,
        p.product_name,
        p.category,
        SUM(oi.quantity)                                        AS units,
        SUM(oi.quantity * oi.unit_price)                        AS revenue,
        SUM(oi.quantity * oi.unit_price - oi.quantity * p.cogs) AS gross_profit
    FROM order_items AS oi
    JOIN products    AS p ON p.product_id = oi.product_id
    GROUP BY p.product_id, p.product_name, p.category
    HAVING SUM(oi.quantity * oi.unit_price - oi.quantity * p.cogs) < 0
)

SELECT
    RANK() OVER (ORDER BY gross_profit) AS loss_rank,
    product_id,
    product_name,
    category,
    units,
    revenue,
    gross_profit,
    gross_profit * 100.0 / revenue      AS gross_margin_pct,
    SUM(gross_profit) OVER (
        ORDER BY gross_profit
        ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
    ) * 100.0 / SUM(gross_profit) OVER () AS cumulative_loss_share_pct
FROM product_profit
ORDER BY loss_rank;
