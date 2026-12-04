# Lớp phân tích SQL

Tám câu hỏi kinh doanh chính của dự án được trả lời **hai lần bằng hai công cụ độc lập**: pandas
(`src/retail_forecasting/analytics/`) và SQL thuần (thư mục này). Hai kết quả phải khớp nhau tới sai
số làm tròn của số thực — `tests/test_sql.py` kiểm tra điều đó — nên một lỗi định nghĩa ở bên này sẽ
lộ ra ở bên kia.

## Chạy

```powershell
$env:PYTHONPATH = "src"; python -m retail_forecasting sql
```

Lệnh nạp 13 bảng CSV trong `data/raw/` vào một cơ sở dữ liệu SQLite **trong bộ nhớ** (tên bảng giữ
nguyên tên tệp), chạy lần lượt các tệp `.sql` ở đây và ghi kết quả ra `outputs/sql/<tên truy vấn>.csv`.
Mất khoảng 30 giây cho gần 3 triệu dòng dữ liệu. SQLite có sẵn trong Python nên không
cần cài thêm gì.

## Danh sách truy vấn

| Tệp | Câu hỏi | Kỹ thuật SQL | Khớp với bảng của pandas |
|---|---|---|---|
| `01_revenue_by_year.sql` | Doanh thu, giá vốn và biên gộp thay đổi thế nào qua từng năm? | CTE nối tiếp, JOIN ba bảng, `LAG`, `CASE` | `revenue_annual` |
| `02_promo_margin_by_year.sql` | Hàng bán kèm khuyến mãi có biên gộp bao nhiêu so với hàng bán giá thường? | Tổng hợp hai cấp, `SUM() OVER (PARTITION BY)` | `marketing_promo_margin_by_year` |
| `03_promo_campaigns.sql` | Chương trình khuyến mãi nào đang bán lỗ? | Xử lý chuỗi (`GLOB`, `substr`), `RANK` | `marketing_promo_campaigns` |
| `04_customer_activity_by_year.sql` | Mỗi năm có bao nhiêu khách mua hàng, bao nhiêu là khách mới? | `MIN() OVER (PARTITION BY)`, tổng hợp có điều kiện | `customer_activity_by_year` |
| `05_cohort_retention.sql` | Khách mua lần đầu ở một tháng, bao nhiêu phần trăm còn mua ở tháng thứ N? | CTE đệ quy, `CROSS JOIN` dựng lưới, `LEFT JOIN` + `COALESCE` | `customer_cohort_retention` |
| `06_conversion_by_year.sql` | Lưu lượng web tăng có kéo theo số đơn hàng không? | Hai CTE tổng hợp độc lập rồi JOIN, `LAG` | `marketing_conversion_by_year` |
| `07_loss_making_products.sql` | Những mã hàng nào đang bán lỗ, khoản lỗ tập trung vào bao nhiêu mã? | `HAVING`, `RANK`, tổng luỹ kế với khung `ROWS`, `OVER ()` | Nhóm bán lỗ của `product_ranking`, KPI `loss_making_products` |
| `08_delivery_by_region.sql` | Vùng nào giao hàng chậm nhất, chậm ở khâu xử lý hay vận chuyển? | Phép tính ngày (`julianday`), JOIN ba bảng | `operations_delivery_by_region` |

Mỗi tệp mở đầu bằng ba dòng chú thích — *Câu hỏi*, *Kỹ thuật*, *Đối chiếu* — và là **một** câu lệnh
`WITH … SELECT` chỉ đọc.

## Vì sao làm hai lần

- **Bắt lỗi định nghĩa.** Truy vấn `01` không đọc bảng `sales`; nó dựng lại doanh thu từ từng dòng
  đơn hàng. Việc hai nguồn khớp nhau xác nhận định nghĩa `Revenue = Σ quantity × unit_price` trên
  mọi đơn, bất kể trạng thái.
- **Làm lộ đặc điểm của dữ liệu.** Khi viết truy vấn `03`, phép so `unit_price` với `products.price`
  cho thấy khuyến mãi được ghi ở hai nơi: giá bán đã giảm đúng bằng mức khuyến mãi, và
  `discount_amount` còn trừ thêm vào tiền thanh toán (xem `docs/02-du-lieu.md`, mục 2.3).
- **Kết quả không phụ thuộc công cụ.** Bảng mart của pandas nuôi dashboard; truy vấn SQL là cách một
  nhóm dữ liệu sẽ viết lại cùng phép tính trên kho dữ liệu của họ.

## Chuyển sang hệ quản trị khác

Cú pháp cốt lõi (CTE, CTE đệ quy, hàm cửa sổ, `CASE`) là SQL chuẩn. Bốn hàm riêng của SQLite cần
đổi khi chuyển đi:

| SQLite | PostgreSQL | BigQuery |
|---|---|---|
| `strftime('%Y', d)` | `EXTRACT(YEAR FROM d)` | `EXTRACT(YEAR FROM d)` |
| `julianday(a) - julianday(b)` | `a - b` (kiểu `date`) | `DATE_DIFF(a, b, DAY)` |
| `x GLOB '* [0-9][0-9][0-9][0-9]'` | `x ~ ' [0-9]{4}$'` | `REGEXP_CONTAINS(x, r' [0-9]{4}$')` |
| `printf('%04d-%02d', y, m)` | `format('%s-%s', …)` kèm `lpad`, hoặc `to_char` trên kiểu `date` | `FORMAT('%04d-%02d', y, m)` |

Các truy vấn mới chỉ được chạy và kiểm chứng trên SQLite; bảng trên là hướng dẫn chuyển đổi, chưa
được chạy thử trên hai hệ còn lại.
