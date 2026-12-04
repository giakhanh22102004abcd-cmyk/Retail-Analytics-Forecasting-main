# 2. Dữ liệu

> Tài liệu 2/6 · Trước: [1. Bài toán](01-bai-toan.md) · Tiếp theo: [3. Kiến trúc](03-kien-truc.md)

Toàn bộ dữ liệu gốc nằm trong `data/raw/` và **không bao giờ bị pipeline sửa đổi**. Mọi kết quả
trung gian được ghi ra `data/processed/` và `outputs/`. Dữ liệu gốc thuộc về đơn vị ra đề nên không
kèm trong kho mã công khai; cách đặt lại để chạy pipeline: [data/README.md](../data/README.md).

## 2.1 Danh mục bảng

| Bảng | Số dòng | Mỗi dòng là | Cột |
|---|---:|---|---|
| `sales` | 3.833 | một ngày | `Date`, `Revenue`, `COGS` |
| `sample_submission` | 548 | một ngày cần dự báo | `Date`, `Revenue`, `COGS` |
| `orders` | 646.945 | một đơn hàng | `order_id`, `order_date`, `customer_id`, `zip`, `order_status`, `payment_method`, `device_type`, `order_source` |
| `order_items` | 714.669 | một dòng sản phẩm trong đơn | `order_id`, `product_id`, `quantity`, `unit_price`, `discount_amount`, `promo_id`, `promo_id_2` |
| `payments` | 646.945 | thanh toán của một đơn | `order_id`, `payment_method`, `payment_value`, `installments` |
| `shipments` | 566.067 | một lần giao hàng | `order_id`, `ship_date`, `delivery_date`, `shipping_fee` |
| `returns` | 39.939 | một lần trả hàng | `return_id`, `order_id`, `product_id`, `return_date`, `return_reason`, `return_quantity`, `refund_amount` |
| `reviews` | 113.551 | một đánh giá | `review_id`, `order_id`, `product_id`, `customer_id`, `review_date`, `rating`, `review_title` |
| `customers` | 121.930 | một khách đã đăng ký | `customer_id`, `zip`, `city`, `signup_date`, `gender`, `age_group`, `acquisition_channel` |
| `products` | 2.412 | một SKU | `product_id`, `product_name`, `category`, `segment`, `size`, `color`, `price`, `cogs` |
| `promotions` | 50 | một đợt khuyến mãi | `promo_id`, `promo_name`, `promo_type`, `discount_value`, `start_date`, `end_date`, `applicable_category`, `promo_channel`, `stackable_flag`, `min_order_value` |
| `inventory` | 60.247 | một lượt kiểm kê tháng của một SKU | `snapshot_date`, `product_id`, `stock_on_hand`, `units_received`, `units_sold`, `stockout_days`, `days_of_supply`, `fill_rate`, `stockout_flag`, `overstock_flag`, `reorder_flag`, `sell_through_rate`, `product_name`, `category`, `segment`, `year`, `month` |
| `web_traffic` | 3.652 | một ngày | `date`, `sessions`, `unique_visitors`, `page_views`, `bounce_rate`, `avg_session_duration_sec`, `traffic_source` |
| `geography` | 39.948 | một mã bưu chính | `zip`, `city`, `region`, `district` |

## 2.2 Quan hệ giữa các bảng

```text
customers ──┐                                   promotions
 (customer_id)                                   (promo_id)
            │                                        │ promo_id, promo_id_2
geography ──┼── orders ───────── order_items ────────┘
 (zip)      │  (order_id)        (order_id, product_id) ── products ── inventory
            │      │                                       (product_id)
            │      ├── payments   (1 đơn : 1 thanh toán)
            │      ├── shipments  (1 đơn : tối đa 1 lần giao)
            │      ├── returns    (theo đơn + sản phẩm)
            │      └── reviews    (theo đơn + sản phẩm + khách)
            │
sales, web_traffic: chuỗi theo ngày, nối với các bảng khác qua ngày đặt hàng
```

## 2.3 Các cột tiền tệ khớp với nhau thế nào

Các quan hệ dưới đây đã được kiểm chứng trên toàn bộ dữ liệu và là nền của mọi phép tính lợi
nhuận trong dự án (quan hệ thứ hai có test tự động trong `tests/test_analytics.py`):

| Quan hệ | Hệ quả |
|---|---|
| Giá niêm yết của một SKU là `products.price`. Dòng không khuyến mãi có `discount_amount = 0`; `unit_price` của từng dòng dao động quanh giá niêm yết (lệch tuyệt đối trung vị 1,35%, thấp nhất −9,2%, cao nhất +10,4%), nhưng cộng trên mọi dòng không khuyến mãi chỉ lệch −0,003% | Giá trị niêm yết của một dòng = `quantity × products.price`; con số này đúng ở mức tổng hợp, không đúng tới từng dòng |
| `payment_value` = Σ `quantity × unit_price` − Σ `discount_amount` trên từng đơn | Số tiền khách trả thấp hơn doanh thu ghi nhận đúng bằng phần giảm giá |
| `sales.Revenue` của một ngày = Σ `quantity × unit_price` của mọi đơn đặt trong ngày, **mọi trạng thái đơn** (khớp tới sai số làm tròn) | Doanh thu trong `sales` là doanh thu gộp theo ngày đặt hàng, chưa trừ đơn huỷ hay trả hàng |
| `sales.COGS` của một ngày = Σ `quantity × products.cogs` của cùng tập đơn đó | Lợi nhuận gộp tính từ dòng sản phẩm cộng lại đúng bằng `Revenue − COGS` trong `sales` |

Nhờ hai quan hệ cuối, mọi phân rã lợi nhuận (theo danh mục, theo khuyến mãi, theo chương trình)
đều cộng lại đúng bằng con số tổng trong `sales`.

**Khuyến mãi được ghi ở hai nơi.** Trên dòng có khuyến mãi:

1. `unit_price` **đã** thấp hơn `products.price` đúng bằng mức giảm của chương trình — tỷ lệ
   `unit_price / price` có trung vị 0,90 · 0,88 · 0,85 · 0,82 · 0,80 với các chương trình giảm
   10 · 12 · 15 · 18 · 20%, và 0,50 với Urban Blowout;
2. `discount_amount` còn trừ **thêm** vào số tiền thanh toán: bằng đúng mức giảm × `quantity ×
   unit_price` với khuyến mãi phần trăm, và cố định 50 mỗi đơn vị với Urban Blowout
   (`promo_type = fixed`).

| Hệ quả | Con số |
|---|---:|
| Giá bán thấp hơn giá niêm yết (đơn có khuyến mãi) | 18,8% |
| Số tiền thực trả thấp hơn giá niêm yết (đơn có khuyến mãi) | 30,0% |
| Tổng `discount_amount` toàn giai đoạn | 749,6 triệu = 4,6% doanh thu ghi nhận |
| Biên gộp của dòng có khuyến mãi, gộp cả giai đoạn, tính trên doanh thu ghi nhận | 1,3% |
| Cùng biên đó, tính trên tiền thực thu | −14,5% |

Dự án tính mọi biên lợi nhuận trên **doanh thu ghi nhận** (`quantity × unit_price`) vì đó là định
nghĩa của `sales.Revenue` — biến cần dự báo. Hệ quả cần nhớ khi đọc kết quả: các biên trong báo cáo
là cận trên; tính trên tiền thực thu thì khuyến mãi còn tốn kém hơn. Dữ liệu không cho biết việc
ghi hai lần này là chủ ý hay là lỗi ghi nhận, nên báo cáo trình bày cả hai cách tính ở bảng chương
trình khuyến mãi thay vì chọn một. Có test tự động (`test_promotions_are_recorded_twice`) và truy
vấn đối chiếu (`sql/03_promo_campaigns.sql`).

Đơn vị tiền tệ không được ghi trong dữ liệu; báo cáo giữ nguyên con số gốc và chỉ rút gọn theo
*nghìn / triệu / tỷ*.

## 2.4 Kiểm định trước khi dùng

`retail_forecasting.data.validation` dừng pipeline ngay (mã thoát 1) nếu một giả định bị vi phạm:

| Đối tượng | Điều kiện |
|---|---|
| `sales.csv` | Đúng ba cột `Date, Revenue, COGS`; không trùng ngày; không thiếu giá trị; `Revenue` và `COGS` dương tuyệt đối (mô hình học trên `log(y)`); chuỗi ngày liên tục không khoảng trống |
| `sample_submission.csv` | Đúng ba cột; đúng 548 dòng; không trùng ngày |
| Tệp dự báo cuối | Đúng schema, đúng dãy ngày của tệp mẫu, không `NaN`, không giá trị âm |

Kết quả trên dữ liệu thật: 3.833 ngày liên tục từ 04/07/2012 đến 31/12/2022, không thiếu giá trị.

## 2.5 Những đặc điểm của dữ liệu cần biết khi đọc kết quả

- **Năm 2012 không trọn vẹn** (bắt đầu từ tháng 7). Bảng theo năm đánh dấu `is_full_year = False`
  và các phép so sánh năm–năm, CAGR chỉ tính từ 2013.
- **Một số chiều gần như đồng nhất.** Giá trị đơn trung bình của sáu kênh đặt hàng chỉ lệch nhau
  ±0,38%; thời gian giao hàng trung bình giống hệt nhau giữa các vùng; tỷ lệ trả hàng theo
  danh mục × kích cỡ chỉ dao động 3,09–3,77%. Ở những chiều này dữ liệu không đủ khác biệt để rút
  ra kết luận, và báo cáo nói rõ điều đó thay vì diễn giải nhiễu.
- **Cờ tồn kho chồng lấn.** `stockout_flag` và `overstock_flag` cùng bật ở 50,6% lượt kiểm kê; hai
  cờ đo hai hiện tượng khác nhau trong cùng một tháng (có ngày hết hàng *và* cuối tháng tồn dư).
- **Lưu lượng web bắt đầu từ 2013**, nên chỉ số đơn/100 phiên có 10 năm (2013–2022).
