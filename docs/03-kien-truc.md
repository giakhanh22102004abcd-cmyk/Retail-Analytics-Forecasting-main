# 3. Kiến trúc

> Tài liệu 3/6 · Trước: [2. Dữ liệu](02-du-lieu.md) · Tiếp theo: [4. Phương pháp dự báo](04-phuong-phap-du-bao.md)

## 3.1 Luồng dữ liệu

Pipeline có bốn giai đoạn chạy nối tiếp. Mỗi giai đoạn chỉ đọc dữ liệu thô và các tệp do giai đoạn
trước ghi ra, nên có thể chạy lại riêng một giai đoạn.

```text
 data/raw/ (13 bảng CSV, chỉ đọc)
     │
     ▼
 ┌──────────────┐
 │ 1. validate  │  kiểm định schema, tính liên tục, giá trị → dừng ngay nếu sai
 └──────┬───────┘
        ├───────────────────────────────┐
        ▼                               ▼
 ┌──────────────┐                ┌──────────────┐
 │ 2. analytics │                │ 3. forecast  │  đặc trưng lịch → backtest 3 fold
 │ 40 bảng mart │                │              │  → ensemble → dự báo 548 ngày → SHAP
 └──────┬───────┘                └──────┬───────┘
        │ data/processed/               │ outputs/backtest | forecast | explain
        └───────────────┬───────────────┘
                        ▼
                 ┌──────────────┐
                 │ 4. dashboard │  gói mart + dự báo + nhận định thành một tệp dữ liệu
                 └──────┬───────┘
                        ▼
              web/data/dashboard-data.js  →  web/index.html
```

Ngoài bốn giai đoạn, lệnh `sql` chạy một **lớp đối chiếu** độc lập: nạp 13 bảng thô vào SQLite trong
bộ nhớ, chạy các truy vấn trong `sql/` và ghi kết quả ra `outputs/sql/`. Lớp này không nuôi
dashboard; nó tồn tại để cùng một câu hỏi được trả lời bằng hai công cụ và hai kết quả phải khớp
(mục 3.7).

| Lệnh | Việc làm | Đầu ra |
|---|---|---|
| `validate` | Đọc và kiểm định `sales.csv`, `sample_submission.csv` | Báo cáo trên màn hình |
| `analytics` | 13 bảng thô → 40 bảng mart theo năm góc nhìn | `data/processed/*.csv`, `kpis.json` |
| `forecast` | Backtest (baseline + ba mô hình) → ensemble → dự báo kèm khoảng → giải thích | `outputs/backtest/`, `outputs/forecast/`, `outputs/explain/` |
| `dashboard` | Đóng gói dữ liệu cho giao diện web | `web/data/dashboard-data.js` |
| `run` | Cả bốn giai đoạn theo thứ tự | Tất cả ở trên |
| `sql` | Chạy tám truy vấn SQL trên dữ liệu thô (khoảng 30 giây) | `outputs/sql/` |

Tuỳ chọn `--blend-selection {all_folds,primary_fold}` (đặt trước tên lệnh) chọn cách xác định cấu
hình ensemble; xem [4. Phương pháp dự báo](04-phuong-phap-du-bao.md), mục 4.7.

Mã thoát của dòng lệnh: `0` thành công · `1` dữ liệu không hợp lệ hoặc thiếu kết quả của giai đoạn
trước · `2` không tìm thấy thư mục dữ liệu hoặc sai cú pháp lệnh.

## 3.2 Cấu trúc thư mục

```text
.
├── README.md
├── pyproject.toml              # khai báo package, phụ thuộc, cấu hình pytest và ruff
├── requirements.txt
├── .github/workflows/          # CI (lint + test) và triển khai dashboard lên GitHub Pages
├── data/
│   ├── raw/                    # dữ liệu gốc (chỉ đọc; không kèm trong kho mã, xem data/README.md)
│   └── processed/              # 40 bảng mart + kpis.json (sinh ra; kho mã kèm 38 bảng)
├── src/retail_forecasting/     # mã nguồn
│   ├── config.py               # đường dẫn, fold, lịch Tết/lễ/khuyến mãi, siêu tham số
│   ├── data/                   # đọc và kiểm định dữ liệu
│   ├── features/               # 80 đặc trưng lịch
│   ├── models/                 # ba mô hình nền và baseline "cùng ngày năm trước"
│   ├── evaluation/             # thước đo, backtest theo thời gian, khoảng dự báo
│   ├── ensemble.py             # trộn có trọng số + hiệu chỉnh mức
│   ├── forecasting.py          # huấn luyện lại và dự báo cuối
│   ├── explain.py              # gain và SHAP theo nhóm đặc trưng
│   ├── artifacts.py            # đọc/ghi bộ kết quả dự báo
│   ├── analytics/              # bảng fact và mart theo năm góc nhìn; customer_value.py, assortment.py
│   ├── sql.py                  # nạp dữ liệu thô vào SQLite và chạy các truy vấn trong sql/
│   ├── reporting/              # nhận định, gói dữ liệu dashboard, biểu đồ notebook
│   ├── pipeline.py             # điều phối bốn giai đoạn
│   └── cli.py                  # giao diện dòng lệnh
├── sql/                        # tám truy vấn phân tích (CTE, hàm cửa sổ, CTE đệ quy)
├── outputs/
│   ├── backtest/               # backtest_metrics, ensemble_weights, blend_by_fold,
│   │                           # interval_coverage, oof_predictions
│   ├── forecast/               # submission_calendar_ensemble, forecast_intervals,
│   │                           # forecast_components
│   ├── explain/                # feature_group_importance
│   └── sql/                    # kết quả của từng truy vấn
├── web/                        # dashboard tĩnh
│   ├── index.html
│   ├── assets/css/styles.css
│   ├── assets/js/              # format.js → icons.js → glossary.js → charts.js → pages.js →
│   │                           # forecast-core.js → customer-core.js → tools.js → app.js
│   └── data/dashboard-data.js  # sinh ra bởi giai đoạn dashboard
├── notebooks/retail_analytics_report.ipynb
├── tests/                      # 123 test
└── docs/                       # bộ tài liệu này
```

## 3.3 Trách nhiệm của từng module

| Module | Trách nhiệm | Hàm/lớp chính |
|---|---|---|
| `config` | Một nơi duy nhất cho mọi hằng số nghiệp vụ | `ProjectPaths`, `DEFAULT_FOLDS`, `TET_DATES`, `PROMO_SCHEDULE`, `MODEL_SETTINGS` |
| `data.loaders` | Đọc CSV với kiểu dữ liệu và ngày tháng đúng | `load_raw_tables`, `load_sales`, `load_submission_template` |
| `data.validation` | Kiểm định đầu vào và đầu ra | `validate_sales`, `validate_submission`, `DataValidationError` |
| `features.calendar` | Ngày → 80 đặc trưng, chia 9 nhóm nghiệp vụ | `build_features`, `feature_group` |
| `models` | Khởi tạo và huấn luyện ba mô hình; baseline không cần huấn luyện | `make_models`, `sample_weights`, `fit_model`, `SeasonalCalendarRegressor`, `seasonal_naive` |
| `evaluation.backtest` | Chấm baseline, ba mô hình và ensemble trên các fold thời gian; chọn cấu hình ensemble | `backtest` → `BacktestResult`, `tune_blend`, `apply_configs` |
| `evaluation.intervals` | Khoảng dự báo thực nghiệm và kiểm chứng độ phủ | `interval_ratios`, `interval_coverage`, `forecast_intervals` |
| `ensemble` | Tìm trọng số và hệ số hiệu chỉnh | `optimize_blend`, `median_ratio_calibration`, `apply_blend` |
| `forecasting` | Huấn luyện lại trên toàn bộ lịch sử, dự báo 548 ngày | `fit_predict_submission` → `ForecastResult` |
| `explain` | Mô hình dựa vào nhóm đặc trưng nào | `explain_models`, `grouped_shap_importance` |
| `analytics` | Bảng fact dùng chung và mart theo góc nhìn; khách ưu tiên (`customer_value.py`) và mã hàng ưu tiên (`assortment.py`) kèm kiểm chứng ngoài mẫu | `build_marts` → `AnalyticsMarts`; `customer_value.backtest`, `customer_value.priority`, `assortment.classify`, `assortment.persistence` |
| `sql` | Trả lời lại các câu hỏi chính bằng SQL để đối chiếu với `analytics` | `build_database`, `load_queries`, `run_queries` |
| `reporting` | Biến số liệu thành nội dung trình bày | `build_insights`, `build_payload`, `figures`, `DESIGN_PRINCIPLES` |
| `pipeline`, `cli` | Điều phối và giao diện dòng lệnh | `run_pipeline`, `run_sql`, `main` |

## 3.4 Tầng phân tích: từ bảng thô đến mart

Hai bảng *fact* được dựng một lần rồi dùng chung cho mọi góc nhìn:

- **Fact dòng sản phẩm** — `order_items` + thông tin đơn + thông tin sản phẩm, kèm doanh thu, giá
  vốn và lợi nhuận gộp của từng dòng.
- **Fact đơn hàng** — mỗi đơn một dòng, kèm giá trị thanh toán, tỷ lệ giảm giá và cờ khuyến mãi.

Từ đó sinh ra 40 bảng mart, mỗi bảng trả lời một câu hỏi cụ thể và được ghi ra `data/processed/`
để tra cứu. Dashboard dùng phần lớn trong số đó cho biểu đồ, KPI và nhận định; số còn lại là bảng
trung gian hoặc bảng phụ để đối chiếu (ví dụ lưu lượng web theo tháng, thời gian giao theo nhóm):

| Góc nhìn | Số mart | Ví dụ |
|---|---:|---|
| Doanh thu | 7 | `revenue_annual`, `revenue_monthly`, `revenue_category_share`, `seasonality_month` |
| Khách hàng | 9 | `customer_segments` (RFM), `customer_cohort_by_year`, `customer_priority_backtest`, `customer_priority_plan` |
| Sản phẩm | 9 | `product_category_performance`, `product_ranking`, `product_abc_persistence`, `product_sku_plan` |
| Marketing | 7 | `marketing_promo_margin_by_year`, `marketing_promo_campaigns`, `marketing_conversion_by_year` |
| Vận hành | 8 | `operations_delivery_by_region`, `operations_inventory_by_year`, `operations_stockout_impact` |

## 3.5 Tầng trình bày

Dashboard là một trang tĩnh: chín tệp JavaScript thuần và một tệp CSS, **không dùng thư viện ngoài
hay CDN**, nên mở được bằng cách nhấp đúp `web/index.html`, không cần máy chủ hay kết nối mạng (phông
Be Vietnam Pro tải từ Google Fonts khi có mạng; không có mạng thì dùng phông hệ thống).

| Tệp | Vai trò |
|---|---|
| `data/dashboard-data.js` | Toàn bộ dữ liệu, gán vào `window.DASHBOARD_DATA` (sinh bởi Python) |
| `assets/js/format.js` | Định dạng số, tiền, phần trăm, ngày theo kiểu Việt Nam |
| `assets/js/charts.js` | Thư viện biểu đồ SVG nội bộ: đường, cột dọc/ngang (nhóm, chồng, chồng 100%), thanh phân đoạn, heatmap; kèm tooltip, chú giải bật/tắt chuỗi, bảng số liệu và tải CSV |
| `assets/js/icons.js` | Bộ biểu tượng SVG nội tuyến cho thanh bên, nút và cấp độ nhận định |
| `assets/js/glossary.js` | 29 thuật ngữ chia năm nhóm, dùng cho nút ⓘ |
| `assets/js/pages.js` | Khai báo chín trang: KPI, điểm chính, biểu đồ và lưu ý của trang Tóm tắt, sáu trang phân tích, dự báo và hai trang ứng dụng (khách ưu tiên, mã hàng ưu tiên, có danh sách mã lọc và tải CSV được) |
| `assets/js/forecast-core.js` | Lõi tính chạy trong trình duyệt: đọc CSV (dấu phân cách, số và ngày kiểu Việt Nam), kiểm tra dữ liệu, mô hình lịch rút gọn trộn với số năm trước, thử dự báo lại năm cuối, dự báo kèm khoảng; sai lệch theo tháng cho kịch bản kế hoạch |
| `assets/js/customer-core.js` | Lõi tính của công cụ xếp hạng khách: đoán cột (mã khách, ngày, số tiền, trạng thái), bỏ đơn huỷ, gộp đơn cùng ngày, điểm RFM cộng hạng, 10 nhóm, kiểm chứng trên 12 tháng cuối, thử lại số dự kiến; cùng cách tính với `analytics/customer_value.py` |
| `assets/js/tools.js` | Ba trang công cụ: *Lập kế hoạch*, *Dự báo dữ liệu riêng* và *Xếp hạng khách* (biểu mẫu, kiểm tra tệp, kết quả, tải CSV) |
| `assets/js/app.js` | Khung ứng dụng: thanh bên (ngăn kéo trên điện thoại), tìm kiếm, định tuyến `#trang/neo`, bộ lọc, hộp giải thích thuật ngữ, giao diện sáng/tối, vẽ lại khi đổi kích thước |

Nhận định (phần chữ) được sinh trong Python (`reporting/insights.py`) từ chính số liệu của mart, nên
con số trong câu chữ không thể lệch với con số trên biểu đồ.

## 3.6 Các quyết định thiết kế

| Quyết định | Lý do |
|---|---|
| Cấu trúc `src/` + package | Tách mã nguồn khỏi dữ liệu và kết quả; import được từ notebook, test và CLI theo cùng một cách |
| Mọi hằng số nằm trong `config.py` | Thay đổi fold, lịch khuyến mãi hay siêu tham số ở một nơi; các tầng khác không có "magic number" |
| Fail-fast ở tầng dữ liệu | Một chuỗi ngày bị thủng phải dừng pipeline, không được âm thầm tạo ra dự báo lệch ngày |
| Giai đoạn độc lập, ghi tệp trung gian | Sửa giao diện không cần huấn luyện lại; kết quả kiểm tra được bằng mắt (CSV) |
| Dashboard không phụ thuộc bên ngoài | Chạy offline, không rủi ro CDN, không cần bước build |
| Một nguồn cho tài liệu tham khảo | `reporting/references.py` khai báo tài liệu phương pháp và nguyên tắc thiết kế (không đưa lên dashboard, vốn chỉ hiện kết quả); `docs/06` và danh sách tài liệu trong `README.md` viết tay theo nó, và test báo lỗi nếu tên, thứ tự hoặc địa chỉ nguồn ở các nơi lệch nhau |
| Mọi mô hình được chấm cạnh một baseline | Sai số chỉ có nghĩa khi biết cách làm đơn giản nhất sai bao nhiêu |
| Tham số chọn trên dữ liệu kiểm định được chấm lại ngoài mẫu | Trọng số ensemble và phân vị của khoảng dự báo cũng là thứ được "học"; chấm trên chính dữ liệu đã chọn chúng cho con số lạc quan |
| Cùng một câu hỏi, hai công cụ (pandas và SQL) | Hai cách tính độc lập phải khớp; lỗi định nghĩa ở bên này lộ ra ở bên kia |
| SQLite trong bộ nhớ cho lớp SQL | Có sẵn trong Python, không cần cài hay dựng máy chủ; cú pháp dùng trong `sql/` chạy được gần như nguyên vẹn trên PostgreSQL hay BigQuery |

## 3.7 Kiểm thử

123 test trong `tests/`, chia theo tầng:

| Tệp | Kiểm tra |
|---|---|
| `test_features.py` | 80 đặc trưng, không `NaN`, chỉ phụ thuộc vào ngày, đúng ngày Tết, đúng cửa sổ khuyến mãi (kể cả đợt chỉ chạy năm lẻ và đợt vắt qua năm mới) |
| `test_validation.py` | Từng điều kiện kiểm định báo lỗi đúng lúc |
| `test_ensemble.py` | Trọng số không âm, tổng bằng 1; hệ số hiệu chỉnh là trung vị tỷ lệ và bị kẹp trong vùng an toàn |
| `test_modeling.py` | Baseline lấy đúng ngày tham chiếu và không nhìn vào tương lai; dự báo ngoài mẫu nằm đúng trong cửa sổ kiểm định; điểm ensemble là leave-one-fold-out; chế độ `primary_fold` giữ nguyên quy trình gốc; khoảng dự báo bao lấy dự báo điểm và độ phủ đo trên fold giữ lại; dự báo cuối hợp lệ và tái lập được |
| `test_analytics.py` | Các đẳng thức kế toán khớp giữa bảng thô và mart; khuyến mãi được ghi ở hai nơi (cần `data/raw`) |
| `test_sql.py` | Mỗi truy vấn trong `sql/` có chú thích, chỉ đọc, và khớp với bảng mart tương ứng của pandas tới sai số làm tròn (cần `data/raw`) |
| `test_reporting.py` | Định dạng số, nhãn, tài liệu tham khảo có nguồn và khớp với `docs/06`, gói dữ liệu là JSON hợp lệ |
| `test_figures.py` | Mỗi biểu đồ của notebook vẽ được và giữ đúng màu theo thực thể |
| `test_cli.py` | Mã thoát 0 / 1 / 2 cho từng tình huống |
| `test_web_tools.py` | Chạy `forecast-core.js` bằng Node: đọc CSV kiểu Việt Nam, dự báo có cận đúng thứ tự và sát hơn số năm trước trên chuỗi tự sinh, tệp quá ngắn bị từ chối kèm lý do, kịch bản theo thứ tự; khoá thuật ngữ không trùng và mọi thuật ngữ trang dùng đều có định nghĩa; `customer-core.js` cho đúng từng nhóm khách, tỷ lệ mua lại và phần doanh thu như `customer_value.py` trên đơn hàng tự sinh, tệp dưới 2 năm chỉ xếp hạng (bỏ qua nếu máy không có Node) |

Các test cần dữ liệu thật được đánh dấu `data` và tự bỏ qua nếu thiếu `data/raw`.

## 3.8 Tự động hoá

| Tệp | Chạy khi | Việc làm |
|---|---|---|
| `.github/workflows/ci.yml` | Mỗi lần push lên nhánh `main` và mỗi pull request | Hai job chạy song song: `ruff check` (Python 3.12) và `pytest` (Python 3.10 và 3.12) |
| `.github/workflows/pages.yml` | Push lên nhánh `main` có thay đổi trong `web/`, hoặc chạy tay | Đưa thư mục `web/` lên GitHub Pages |

Dashboard là trang tĩnh và tệp dữ liệu `web/data/dashboard-data.js` được lưu trong kho mã, nên việc
triển khai không cần chạy pipeline: chạy `python -m retail_forecasting run` trên máy, commit, và
trang được cập nhật.
