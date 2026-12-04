-- Câu hỏi : Vùng nào giao hàng chậm nhất, và chậm ở khâu xử lý hay khâu vận chuyển?
-- Kỹ thuật: phép tính ngày với julianday, JOIN ba bảng, tổng hợp theo nhóm.
-- Đối chiếu: data/processed/operations_delivery_by_region.csv.
--
-- processing_days = từ lúc đặt tới lúc xuất kho; delivery_days = từ lúc xuất kho tới lúc nhận.
-- Mỗi mã zip trong geography là duy nhất nên phép nối không nhân bản đơn hàng.

WITH shipment_facts AS (
    SELECT
        g.region,
        julianday(s.ship_date)     - julianday(o.order_date) AS processing_days,
        julianday(s.delivery_date) - julianday(s.ship_date)  AS delivery_days,
        s.shipping_fee
    FROM shipments AS s
    JOIN orders    AS o ON o.order_id = s.order_id
    JOIN geography AS g ON g.zip      = o.zip
)

SELECT
    region,
    COUNT(*)                             AS shipments,
    AVG(processing_days)                 AS processing_days,
    AVG(delivery_days)                   AS delivery_days,
    AVG(processing_days + delivery_days) AS total_lead_time,
    AVG(shipping_fee)                    AS shipping_fee
FROM shipment_facts
GROUP BY region
ORDER BY total_lead_time DESC;
