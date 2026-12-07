# 1. Bài toán

> Tài liệu 1/6 · Tiếp theo: [2. Dữ liệu](02-du-lieu.md)

## 1.1 Bối cảnh

Một doanh nghiệp thời trang bán hàng qua thương mại điện tử tại Việt Nam cung cấp dữ liệu vận hành
từ **04/07/2012 đến 31/12/2022**: đơn hàng, dòng sản phẩm, thanh toán, vận chuyển, trả hàng, đánh
giá, tồn kho, khuyến mãi, lưu lượng web và chuỗi doanh thu – giá vốn theo ngày (13 bảng, xem
[2. Dữ liệu](02-du-lieu.md)). Đề bài gốc là *Dự án 2.1 — Retail Analytics & Forecasting*; tài liệu
đọc kèm của đề bài thuộc về đơn vị ra đề nên không được đưa vào kho mã này.

## 1.2 Hai nhiệm vụ

| # | Nhiệm vụ | Kết quả cần có |
|---|---|---|
| 1 | **Phân tích kinh doanh** — hiểu doanh nghiệp đang ở đâu và vì sao | Nhận định theo bốn cấp độ: *mô tả* (điều gì đã xảy ra) → *chẩn đoán* (vì sao) → *dự báo* (điều gì sẽ xảy ra) → *đề xuất* (nên làm gì) |
| 2 | **Dự báo** `Revenue` và `COGS` theo ngày | 548 ngày liên tiếp, từ 01/01/2023 đến 01/07/2024, đúng định dạng `sample_submission.csv` |

## 1.3 Thước đo đánh giá dự báo

Với giá trị thực $y_i$ và dự báo $\hat{y}_i$ trên $n$ ngày:

| Thước đo | Công thức | Ý nghĩa |
|---|---|---|
| MAE | $\frac{1}{n}\sum \lvert y_i - \hat{y}_i \rvert$ | Sai số trung bình mỗi ngày, cùng đơn vị với doanh thu. Thước đo chính để chọn mô hình. |
| RMSE | $\sqrt{\frac{1}{n}\sum (y_i - \hat{y}_i)^2}$ | Phạt nặng các ngày sai lớn (đỉnh khuyến mãi, Tết). |
| R² | $1 - \frac{\sum (y_i - \hat{y}_i)^2}{\sum (y_i - \bar{y})^2}$ | Tỷ lệ biến động được giải thích; 1 là hoàn hảo, ≤ 0 là không hơn đường trung bình. |

Ba thước đo trên trả lời "sai bao nhiêu". Hai câu hỏi còn lại — "có hơn cách làm đơn giản không"
và "con số dự báo có thể lệch bao nhiêu" — cần thêm hai thước đo:

| Thước đo | Định nghĩa | Ý nghĩa |
|---|---|---|
| Skill so với baseline | $(1 - \mathrm{MAE} / \mathrm{MAE}_{\text{baseline}}) \times 100$, với baseline là giá trị của cùng ngày năm trước | Phần trăm sai số giảm được so với cách dự báo không cần mô hình; âm nghĩa là thua baseline. |
| Độ phủ của khoảng dự báo | Tỷ lệ ngày mà giá trị thực nằm trong khoảng dự báo, đo trên dữ liệu không dùng để dựng khoảng | Khoảng mức 80% đáng tin khi độ phủ đo được xấp xỉ 80%. |

## 1.4 Ràng buộc quyết định cách làm

1. **Không có dữ liệu của giai đoạn dự báo.** Trong 548 ngày tới không biết đơn hàng, lưu lượng web
   hay tồn kho. Vì vậy mô hình chỉ được dùng thông tin *biết trước chắc chắn*: ngày tháng, lịch Tết,
   ngày lễ và lịch khuyến mãi lặp lại hằng năm.
2. **Horizon dài (18 tháng).** Dự báo đệ quy bằng giá trị trễ sẽ cộng dồn sai số; dự án chọn dự báo
   trực tiếp từ đặc trưng lịch để sai số ở ngày thứ 500 không phụ thuộc sai số ở ngày thứ 1.
3. **Tái lập được.** Cùng dữ liệu và cùng mã nguồn phải cho cùng kết quả (hạt giống ngẫu nhiên cố
   định, mọi hằng số nằm trong một tệp cấu hình).
4. **Giải thích được.** Mỗi con số trong báo cáo phải truy được về một bảng trung gian, và mô hình
   phải chỉ ra nó dựa vào nhóm tín hiệu nào.

## 1.5 Câu hỏi dự án trả lời

| Góc nhìn | Câu hỏi | Nơi trả lời |
|---|---|---|
| Doanh thu và lợi nhuận | Doanh nghiệp đang tăng trưởng hay suy giảm, lãi dày hay mỏng? | Trang *Doanh thu* |
| Khách hàng | Ai tạo ra doanh thu, và nguồn khách mới còn khoẻ không? | Trang *Khách hàng* |
| Sản phẩm | Danh mục nào gánh doanh thu, sản phẩm nào đang lỗ, vì sao bị trả hàng? | Trang *Sản phẩm* |
| Marketing | Khuyến mãi có tạo ra lợi nhuận không, lưu lượng web có thành đơn hàng không? | Trang *Marketing* |
| Vận hành | Giao hàng và tồn kho có đang kìm hãm doanh số không? | Trang *Vận hành* |
| Dự báo | 548 ngày tới ra sao, và tin được đến mức nào? | Trang *Dự báo* |

## 1.6 Doanh nghiệp dùng kết quả thế nào

| Bộ phận | Quyết định | Dùng đầu ra nào | Nơi xem |
|---|---|---|---|
| Tài chính | Ngân sách và dòng tiền | Doanh thu, giá vốn dự báo theo tháng; khoảng 80% và 95% theo ngày để giữ dự phòng | Trang *Dự báo*, `outputs/forecast/` |
| Ban giám đốc | Định hướng lợi nhuận | Biên lợi nhuận gộp theo năm, danh mục, khi có và không khuyến mãi | Trang *Doanh thu* |
| Mua hàng, kho | Nhập hàng và tồn kho | Giá vốn dự báo theo ngày, số ngày tồn kho, tỷ lệ hết hàng và tồn dư | Trang *Vận hành*, *Dự báo* |
| Marketing | Lịch và mức khuyến mãi | Biên lợi nhuận của từng chương trình, số đơn trên 100 phiên truy cập | Trang *Marketing* |
| Chăm sóc khách hàng | Giữ chân khách | Phân khúc RFM, tỷ lệ quay lại theo thế hệ khách | Trang *Khách hàng* |
| Ngành hàng | Giá và danh mục sản phẩm | Lợi nhuận từng mã, tỷ lệ và lý do trả hàng | Trang *Sản phẩm* |

Dashboard trình bày đúng bảng này ở trang *Tóm tắt* (mục *Dùng kết quả cho quyết định nào*), kèm
việc nên làm rút từ dữ liệu và giới hạn cần biết trước khi dùng. Với dữ liệu mới cùng cấu trúc, đặt
14 tệp CSV vào `data/raw/` rồi chạy `python -m retail_forecasting run` để dựng lại mọi kết quả.

## 1.7 Sản phẩm bàn giao

| Sản phẩm | Vị trí | Mô tả |
|---|---|---|
| Tệp dự báo | `outputs/forecast/submission_calendar_ensemble.csv` | 548 dòng `Date, Revenue, COGS` |
| Khoảng dự báo | `outputs/forecast/forecast_intervals.csv` | Cận dưới và cận trên mức 80% và 95% cho từng ngày |
| Kết quả kiểm định | `outputs/backtest/` | Sai số của baseline và từng mô hình trên từng fold, cấu hình ensemble theo fold, độ phủ của khoảng dự báo, dự báo ngoài mẫu |
| Giải thích mô hình | `outputs/explain/feature_group_importance.csv` | Đóng góp của từng nhóm đặc trưng |
| Bảng phân tích | `data/processed/` | 40 bảng mart (CSV) và `kpis.json` do pipeline sinh ra; kho mã kèm 38 bảng (không có `revenue_daily.csv` và danh sách từng khách `customer_priority_list.csv`, xem `data/README.md`) |
| Truy vấn SQL | `sql/`, `outputs/sql/` | Tám câu hỏi kinh doanh viết lại bằng SQL, kết quả khớp với các bảng mart |
| Dashboard | `web/index.html` | Báo cáo tương tác 12 trang chỉ trình bày kết quả (có trang Tóm tắt): bảy trang phân tích và dự báo, hai trang ứng dụng có kiểm chứng (khách ưu tiên, mã hàng ưu tiên) và ba công cụ dùng thật: lập kế hoạch doanh thu – nhập hàng, dự báo từ tệp CSV doanh thu, xếp hạng khách từ tệp đơn hàng của doanh nghiệp; chạy trực tiếp trên trình duyệt |
| Notebook báo cáo | `notebooks/retail_analytics_report.ipynb` | Bản báo cáo tuyến tính, đã chạy sẵn kèm kết quả |
| Mã nguồn | `src/retail_forecasting/` | Package Python sinh ra mọi thứ ở trên bằng một lệnh |
