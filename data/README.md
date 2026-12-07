# Dữ liệu

| Thư mục | Nội dung | Có trong kho mã |
|---|---|---|
| `data/raw/` | 14 tệp CSV gốc của đề bài (13 bảng và `sample_submission.csv`), khoảng 123 MB | Không |
| `data/processed/` | 32 bảng phân tích và `kpis.json`, do pipeline sinh ra | Có, trừ `revenue_daily.csv` |

## Vì sao không có dữ liệu thô

Bộ dữ liệu thuộc về đơn vị ra đề (*Dự án 2.1 — Retail Analytics & Forecasting*) nên không được phân
phối lại ở đây. Mọi kết quả sinh ra từ nó đều có sẵn trong kho mã:

- bảng phân tích: `data/processed/`;
- sai số kiểm định, tệp dự báo, khoảng dự báo, kết quả SQL: `outputs/`;
- notebook báo cáo đã chạy: `notebooks/retail_analytics_report.ipynb`;
- dashboard: `web/index.html` (mở trực tiếp bằng trình duyệt).

`data/processed/revenue_daily.csv` không được đưa lên vì nó chép lại gần như nguyên vẹn bảng
`sales.csv`. Phần lớn số liệu trong kho mã là số tổng hợp (theo năm, tháng, chương trình, nhóm
khách…). Có hai loại chi tiết hơn, cần cho biểu đồ và để kiểm tra lại kết quả:

- doanh thu và giá vốn thực tế theo ngày của ba năm 2020–2022 (1.095 trong 3.833 ngày của
  `sales.csv`), trong `outputs/backtest/oof_predictions.csv`: cột `actual` là giai đoạn kiểm định
  2021–2022 (730 ngày), còn cột `seasonal_naive` (baseline "cùng ngày năm trước") chép lại giá trị
  thực của năm trước nên chứa thêm 365 ngày của 2020. Dữ liệu của dashboard chỉ giữ giá trị thực
  2021–2022, làm tròn tới hàng đơn vị, cho biểu đồ backtest;
- mã, tên, ngành hàng của 369 sản phẩm (trong 2.412) cùng doanh thu, lợi nhuận gộp và số lượng bán
  cộng dồn của chúng, trong bảng xếp hạng sản phẩm (`data/processed/product_ranking.csv`) và bảng sản
  phẩm bán lỗ (`outputs/sql/07_loss_making_products.csv`).

## Khi không có dữ liệu thô

- Xem kết quả, notebook và dashboard: không cần gì thêm.
- `python -m pytest`: chạy 82 test không cần dữ liệu; 38 test còn lại tự bỏ qua.
- Mọi lệnh của `python -m retail_forecasting` (`run`, `validate`, `analytics`, `forecast`, `sql`,
  `dashboard`) dừng với thông báo *Không tìm thấy thư mục dữ liệu*.
- Chạy lại notebook (`jupyter nbconvert --execute`) cũng cần dữ liệu thô; bản đã chạy sẵn trong kho
  mã thì xem được ngay.

## Chạy lại pipeline

Đặt 14 tệp sau vào `data/raw/` rồi chạy `python -m retail_forecasting run` (cách đặt `PYTHONPATH`
hoặc cài package trên Windows, macOS và Linux: phần *Bắt đầu nhanh* của [README.md](../README.md)):

| Tệp | Số dòng | Mỗi dòng là |
|---|---:|---|
| `sales.csv` | 3.833 | một ngày (`Date`, `Revenue`, `COGS`) |
| `sample_submission.csv` | 548 | một ngày cần dự báo |
| `orders.csv` | 646.945 | một đơn hàng |
| `order_items.csv` | 714.669 | một dòng sản phẩm trong đơn |
| `payments.csv` | 646.945 | thanh toán của một đơn |
| `shipments.csv` | 566.067 | một lần giao hàng |
| `returns.csv` | 39.939 | một lần trả hàng |
| `reviews.csv` | 113.551 | một đánh giá |
| `customers.csv` | 121.930 | một khách đã đăng ký |
| `products.csv` | 2.412 | một SKU |
| `promotions.csv` | 50 | một đợt khuyến mãi |
| `inventory.csv` | 60.247 | một lượt kiểm kê tháng của một SKU |
| `web_traffic.csv` | 3.652 | một ngày |
| `geography.csv` | 39.948 | một mã bưu chính |

Tên cột của từng bảng: [docs/02-du-lieu.md](../docs/02-du-lieu.md), mục 2.1. Pipeline chỉ đọc
`data/raw/`, không bao giờ ghi vào đó.
