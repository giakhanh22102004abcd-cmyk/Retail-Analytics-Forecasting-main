<div align="center">

# Retail Analytics & Forecasting

**Phân tích kinh doanh và dự báo doanh thu, giá vốn theo ngày cho thương mại điện tử thời trang**

[Bài viết đầy đủ trên Notion](https://www.notion.so/42dadf769ce081838bd7fa31f55e2b75) · [Hồ sơ tác giả](https://github.com/giakhanh22102004abcd-cmyk) · Vai trò: **Trưởng nhóm**

| **548** | **−23%** | **0,73–0,80** | **123** |
|:---:|:---:|:---:|:---:|
| ngày được dự báo | sai số so với mốc | R² doanh thu | bài kiểm thử |

</div>

## Tóm tắt

Dự án phân tích dữ liệu vận hành 2012–2022 (13 bảng, gần 3 triệu dòng, 646.945 đơn hàng) và dự báo doanh thu, giá vốn theo ngày cho 548 ngày. Mô hình là ensemble ba mô hình (Ridge, LightGBM, mô hình mùa vụ–lịch) trên 80 đặc trưng lịch biết trước, kiểm định theo thời gian trên ba fold và luôn được chấm cạnh baseline "cùng ngày năm trước". Ensemble có hiệu chỉnh giảm MAE doanh thu 23–24% so với baseline, R² 0,73–0,80.
Hai phân tích ứng dụng có kiểm chứng ngoài mẫu: xếp hạng khách theo RFM (10% khách đầu bảng mang lại 30,1–34,1% doanh thu khách cũ của năm sau, đúng ở cả 7 năm thử 2016–2022) và phân nhóm mã hàng ABC theo nhịp bán (nhóm A của một năm giữ 66,6–75,0% doanh thu năm sau trong 9 năm thử).

## 1. Giới thiệu

**Bài toán.** Doanh nghiệp cần biết trước doanh thu và giá vốn từng ngày để lập kế hoạch nhập hàng, dòng tiền và khuyến mãi, trong bối cảnh doanh thu gãy năm 2019 và khuyến mãi bào mòn biên lợi nhuận.

**Mục tiêu.**

1. 40 bảng phân tích theo 5 góc nhìn kinh doanh, kèm hai phân tích ứng dụng (khách ưu tiên, mã hàng ưu tiên).
2. 8 câu hỏi viết lại bằng SQL, khớp với pandas.
3. Dự báo 548 ngày, luôn so với baseline, không rò rỉ dữ liệu.
4. Dashboard 12 trang chạy offline, chỉ trình bày kết quả, có ba công cụ dùng thật: lập kế hoạch nhập hàng, dự báo từ tệp CSV doanh thu và xếp hạng khách từ tệp đơn hàng của doanh nghiệp.

## 2. Phương pháp và kiến trúc

- **Đặc trưng:** 80 cột lịch biết trước: Fourier mùa vụ, chu kỳ tuần, vị trí trong tháng, Tết, ngày lễ, 6 chương trình khuyến mãi, giai đoạn.
- **Mô hình:** Ridge (mỏ neo xu hướng), LightGBM (tương tác phi tuyến), mô hình mùa vụ–lịch (hình dạng năm).
- **Ensemble:** trộn có trọng số rồi hiệu chỉnh mức; trọng số chọn theo leave-one-fold-out.
- **Kiểm định:** 3 fold theo thời gian (2021, 2022, cửa sổ 12 tháng lệch pha), khoảng dự báo 80% và 95%.
- **Khách ưu tiên:** điểm RFM cộng hạng phần trăm, chia 10 nhóm (Fader, Hardie & Lee, 2005, *Journal of Marketing Research*); kiểm chứng mỗi năm 2016–2022 bằng dữ liệu trước năm đó, so với chọn ngẫu nhiên, chọn theo lần mua gần nhất và BG/NBD + Gamma–Gamma (Fader, Hardie & Lee, 2005, *Marketing Science*; Fader & Hardie, 2013).
- **Mã hàng ưu tiên:** ABC theo doanh thu và nhịp bán theo tuần (ADI 1,32 · CV² 0,49, Syntetos, Boylan & Croston, 2005); ABC chỉ dùng để chọn chỗ chú ý trước, không đặt mức phục vụ chung cho cả nhóm (Teunter, Babai & Syntetos, 2010).

## 3. Kết quả

| Hạng mục | Kết quả |
|---|---|
| MAE doanh thu so với baseline | −23,2% / −23,0% / −24,4% trên 3 fold |
| R² doanh thu | 0,73 / 0,80 / 0,77 |
| MAE giá vốn so với baseline | −25,9% / −18,1% / −17,3% |
| Độ phủ khoảng 80% | 77–82% số ngày thực tế |
| 10% khách đầu bảng (RFM), 7 năm thử | 30,1–34,1% doanh thu khách cũ năm sau, gấp 3,0–3,4 lần chọn ngẫu nhiên |
| Nhóm A năm trước, 9 năm thử | 66,6–75,0% doanh thu năm sau từ 17,8–25,8% số mã |

## 4. Giới hạn và hướng tiếp theo

**Giới hạn.**

- Chỉ dùng đặc trưng lịch, không phản ứng với cú sốc ngoài lịch.
- Mức dự báo nhạy với cách chọn cấu hình (chênh khoảng 6%).
- Ba fold cùng nằm trong 2021–2022.
- Số dự kiến theo nhóm khách lấy kết quả năm trước của nhóm đó: lệch +2,5% (2021), −10,0% (2022), +69,0% ở năm gãy 2019; với tệp đơn hàng ngắn (3 năm) số này dễ cao hơn thực tế.
- Xếp hạng khách và nhóm mã chọn đúng chỗ cần chú ý, nhưng chưa đo được hiệu quả của việc chăm sóc hay giữ hàng (cần thử nghiệm có nhóm đối chứng).

**Hướng tiếp theo.**

1. Bổ sung dữ liệu giá, tồn kho, chi phí quảng cáo.
2. Dự báo đồng thời doanh thu và giá vốn.
3. Kiểm chứng khoảng dự báo cho horizon xa hơn 12 tháng.

## 5. Tài liệu tham khảo

1. Hyndman R. J., Athanasopoulos G. (2021). [*Forecasting: Principles and Practice*, 3rd ed.](https://otexts.com/fpp3/) OTexts.
2. Bergmeir C., Benítez J. M. (2012). [*On the use of cross-validation for time series predictor evaluation.*](https://doi.org/10.1016/j.ins.2011.12.028) Information Sciences 191, 192–213.
3. Ke G. et al. (2017). [*LightGBM: A Highly Efficient Gradient Boosting Decision Tree.*](https://proceedings.neurips.cc/paper/2017/hash/6449f44a102fde848669bdd9eb6b76fa-Abstract.html) NeurIPS.
4. Hoerl A. E., Kennard R. W. (1970). [*Ridge Regression: Biased Estimation for Nonorthogonal Problems.*](https://doi.org/10.1080/00401706.1970.10488634) Technometrics 12(1), 55–67.
5. Lundberg S. M., Lee S.-I. (2017). [*A Unified Approach to Interpreting Model Predictions.*](https://proceedings.neurips.cc/paper/2017/hash/8a20a8621978632d76c43dfd28b67767-Abstract.html) NeurIPS.
6. Fader P. S., Hardie B. G. S., Lee K. L. (2005). [*"Counting Your Customers" the Easy Way: An Alternative to the Pareto/NBD Model.*](https://doi.org/10.1287/mksc.1040.0098) Marketing Science 24(2), 275–284.
7. Fader P. S., Hardie B. G. S., Lee K. L. (2005). [*RFM and CLV: Using Iso-Value Curves for Customer Base Analysis.*](https://doi.org/10.1509/jmkr.2005.42.4.415) Journal of Marketing Research 42(4), 415–430.
8. Fader P. S., Hardie B. G. S. (2013). [*The Gamma-Gamma Model of Monetary Value.*](https://www.brucehardie.com/notes/025/gamma_gamma.pdf) Ghi chú kỹ thuật.
9. Syntetos A. A., Boylan J. E., Croston J. D. (2005). [*On the categorization of demand patterns.*](https://doi.org/10.1057/palgrave.jors.2601841) Journal of the Operational Research Society 56(5), 495–503.
10. Teunter R. H., Babai M. Z., Syntetos A. A. (2010). [*ABC Classification: Service Levels and Inventory Costs.*](https://doi.org/10.1111/j.1937-5956.2009.01098.x) Production and Operations Management 19(3), 343–352.

Phương pháp chi tiết: [docs/04-phuong-phap-du-bao.md](docs/04-phuong-phap-du-bao.md) · Kết quả và giới hạn: [docs/05-ket-qua.md](docs/05-ket-qua.md).

---

## 6. Phụ lục kỹ thuật

Cài đặt, cách dùng, cấu trúc mã nguồn và kiểm thử.

### Tổng quan sản phẩm

> 🇬🇧 English summary: [README.en.md](README.en.md)

Phân tích kinh doanh và dự báo doanh thu, giá vốn cho một doanh nghiệp thời trang thương mại điện
tử tại Việt Nam, từ dữ liệu vận hành giai đoạn 04/07/2012 – 31/12/2022 (13 bảng, gần 3 triệu dòng,
646.945 đơn hàng).

![Trang Dự báo của dashboard: lịch sử và dự báo theo tháng, dự báo theo ngày kèm khoảng dự báo 80%](docs/images/dashboard-forecast.png)

Dự án gồm bốn phần gắn với nhau bằng một pipeline duy nhất:

1. **Phân tích kinh doanh** — 13 bảng dữ liệu thô được tổng hợp thành 40 bảng phân tích theo năm góc
   nhìn: doanh thu, khách hàng, sản phẩm, marketing, vận hành; trong đó có hai phân tích ứng dụng
   kiểm chứng ngoài mẫu (khách ưu tiên, mã hàng ưu tiên).
2. **Lớp SQL đối chiếu** — tám câu hỏi chính được viết lại bằng SQL thuần (CTE, hàm cửa sổ, CTE đệ
   quy); kết quả phải khớp với phần pandas tới sai số làm tròn.
3. **Dự báo** — `Revenue` và `COGS` theo ngày cho 548 ngày (01/01/2023 – 01/07/2024) bằng ensemble
   ba mô hình trên đặc trưng lịch, so với baseline, kiểm định theo thời gian, kèm khoảng dự báo và
   giải thích mô hình.
4. **Dashboard** — báo cáo web tương tác 12 trang chỉ trình bày kết quả, mở trực tiếp bằng trình duyệt, không cần máy chủ;
   có ba trang công cụ để doanh nghiệp dùng ngay trên dữ liệu của mình (xem mục *Dashboard*).

### Kết quả chính

| Phát hiện | Con số |
|---|---|
| Doanh thu gãy một lần vào năm 2019 rồi đi ngang | 2,10 tỷ (đỉnh 2016) → 1,17 tỷ (2022); riêng 2019 giảm 38,6% |
| Khuyến mãi bào mòn lợi nhuận | Biên gộp khoảng 20% khi không khuyến mãi, trung bình các năm chỉ 1,5% khi có; chương trình giảm 50% lỗ gộp 230,5 triệu qua năm lần tổ chức |
| Khuyến mãi được ghi ở hai nơi trong dữ liệu | Giá bán đã giảm 18,8% so với giá niêm yết, khoản giảm trừ trên đơn trừ thêm lần nữa: khách thực trả thấp hơn giá niêm yết 30,0% |
| Doanh nghiệp sống nhờ khách cũ | Khách mua lần đầu: 24.407 (2013) → 1.328 (2022) |
| Lưu lượng web tăng nhưng không thành đơn | Số phiên +62,7%; đơn trên 100 phiên: 1,13 → 0,33 |
| Dự báo năm 2023 | Doanh thu khoảng 1,14 tỷ, gần như đi ngang so với 2022 (−2,8%) |
| Mô hình so với cách làm đơn giản | MAE thấp hơn baseline "cùng ngày năm trước" 17–26% trên cả ba fold (doanh thu: MAE 542–644 nghìn/ngày, R² 0,73–0,80) |
| Độ tin cậy của khoảng dự báo | Khoảng 80% chứa 77–82% số ngày thực tế, khoảng 95% chứa 91–97% (đo trên fold giữ lại) |
| Nên chăm sóc khách nào trước | Xếp khách bằng dữ liệu đến hết năm trước: 10% đầu bảng mang lại 30,1–34,1% doanh thu khách cũ năm sau (7/7 năm thử), chọn theo lần mua gần nhất chỉ được 19,7–21,6%; nhóm 1 mua lại 64,8%, nhóm 10 5,9% (2022) |
| Nên giữ hàng cho mã nào trước | 131 mã nhóm A (18,0% số mã) tạo 80% doanh thu 2022; nhóm A năm trước giữ 66,6–75,0% doanh thu năm sau; mã nhóm A hết hàng trung bình 13,2 ngày/năm, gấp 2,8 lần nhóm C |

Chi tiết và các giới hạn của kết quả: [docs/05-ket-qua.md](docs/05-ket-qua.md).

### Cách làm có gì đáng chú ý

- **Mọi mô hình được chấm cạnh một baseline.** Sai số chỉ có nghĩa khi biết cách làm đơn giản nhất
  sai bao nhiêu; mỗi dòng kết quả có cột `skill_vs_naive_pct`.
- **Không fold nào tự chấm điểm cho mình.** Trọng số ensemble dùng để chấm một fold được chọn từ các
  fold còn lại (leave-one-fold-out); độ phủ của khoảng dự báo cũng được đo theo cách đó.
- **Hai công cụ, một đáp án.** Phần pandas và phần SQL tính độc lập rồi đối chiếu tự động trong
  test; chính phép đối chiếu này làm lộ ra việc khuyến mãi được ghi hai lần.
- **Con số trong câu chữ sinh từ dữ liệu.** Phần nhận định trên dashboard và trong notebook được
  dựng bằng mã từ các bảng kết quả, không gõ tay.
- **Ghi lại cả giới hạn và thử nghiệm không thành.** Mô hình giỏi về hình dạng mùa vụ nhưng không
  đoán được mức của cả năm; xem [docs/04](docs/04-phuong-phap-du-bao.md), mục 4.11–4.12 và
  [docs/05](docs/05-ket-qua.md), mục B.3.
- **123 test tự động.** Lint và 85 test không cần dữ liệu thô chạy trên GitHub Actions ở mỗi lần
  push lên nhánh `main` và mỗi pull request; 38 test còn lại đối chiếu với dữ liệu thật và chạy
  trên máy có `data/raw/`.

### Bắt đầu nhanh

Yêu cầu: Python 3.10 trở lên. Chạy các lệnh sau từ thư mục gốc của dự án.

> Dữ liệu thô (`data/raw/`) không nằm trong kho mã: xem [data/README.md](data/README.md). Không có
> nó, bạn vẫn xem được toàn bộ kết quả, notebook đã chạy sẵn và dashboard (bước 3), và chạy được 78
> test (38 test còn lại tự bỏ qua). Chỉ các lệnh `python -m retail_forecasting …` (bước 2 và từng
> giai đoạn riêng, kể cả `sql`) và việc chạy lại notebook mới cần dữ liệu.

**1. Cài thư viện**

```powershell
python -m pip install -r requirements.txt
```

**2. Chạy toàn bộ pipeline** (khoảng 30 giây)

```powershell
$env:PYTHONPATH = "src"; python -m retail_forecasting run
```

**3. Mở dashboard** — nhấp đúp `web/index.html`, hoặc:

```powershell
Start-Process web\index.html
```

Các lệnh trên viết cho PowerShell trên Windows. Trên macOS và Linux (bash, zsh), bước 2 là
`PYTHONPATH=src python -m retail_forecasting run`, còn dashboard thì mở `web/index.html` bằng trình
duyệt. Trên mọi hệ điều hành, sau khi cài package bằng `python -m pip install -e .`, có thể gõ thẳng
`python -m retail_forecasting run` (hoặc lệnh ngắn `retail-forecast run`) mà không cần đặt
`PYTHONPATH`; các lệnh `python -m retail_forecasting …` trong tài liệu đều giả định một trong hai
cách này.

### Pipeline

```text
data/raw ──► validate ──┬──► analytics ──► data/processed ──┐
                        │                                   ├──► dashboard ──► web/
                        ├──► forecast  ──► outputs ─────────┘
                        └──► sql       ──► outputs/sql   (lớp đối chiếu, chạy riêng)
```

| Lệnh | Việc làm | Đầu ra |
|---|---|---|
| `validate` | Kiểm định dữ liệu thô, dừng ngay nếu sai | Báo cáo trên màn hình |
| `analytics` | Dựng 40 bảng phân tích và bộ KPI | `data/processed/` |
| `forecast` | Backtest ba fold (baseline + ba mô hình) → ensemble → dự báo 548 ngày kèm khoảng → giải thích | `outputs/backtest/`, `outputs/forecast/`, `outputs/explain/` |
| `dashboard` | Đóng gói dữ liệu cho giao diện web | `web/data/dashboard-data.js` |
| `run` | Bốn giai đoạn trên theo thứ tự | Tất cả ở trên |
| `sql` | Chạy tám truy vấn SQL trên dữ liệu thô (khoảng 30 giây) | `outputs/sql/` |

Mỗi giai đoạn chạy riêng được, ví dụ dựng lại dữ liệu cho dashboard mà không huấn luyện lại mô hình
(vẫn cần `data/raw/`):

```powershell
$env:PYTHONPATH = "src"; python -m retail_forecasting dashboard
```

### Cấu trúc dự án

```text
.
├── data/
│   ├── raw/                    Dữ liệu gốc — chỉ đọc; không kèm trong kho mã (xem data/README.md)
│   └── processed/              40 bảng phân tích + kpis.json (sinh ra; kho mã kèm 38 bảng, xem data/README.md)
├── src/retail_forecasting/     Mã nguồn
│   ├── config.py               Đường dẫn, fold, lịch Tết/lễ/khuyến mãi, siêu tham số
│   ├── data/                   Đọc và kiểm định dữ liệu
│   ├── features/               80 đặc trưng lịch
│   ├── models/                 Ridge, LightGBM, hồi quy mùa vụ–lịch, baseline
│   ├── evaluation/             Thước đo, backtest theo thời gian, khoảng dự báo
│   ├── ensemble.py             Trộn có trọng số và hiệu chỉnh mức
│   ├── forecasting.py          Huấn luyện lại và dự báo cuối
│   ├── explain.py              Đóng góp của từng nhóm đặc trưng (SHAP)
│   ├── analytics/              Bảng phân tích theo năm góc nhìn; khách ưu tiên, mã hàng ưu tiên
│   ├── sql.py                  Nạp dữ liệu vào SQLite và chạy các truy vấn
│   ├── reporting/              Nhận định, dữ liệu dashboard, biểu đồ notebook
│   ├── pipeline.py             Điều phối các giai đoạn
│   └── cli.py                  Giao diện dòng lệnh
├── sql/                        Tám truy vấn phân tích, có hướng dẫn riêng
├── outputs/                    Kết quả (sinh ra)
│   ├── backtest/               Sai số từng mô hình, cấu hình ensemble, độ phủ, dự báo ngoài mẫu
│   ├── forecast/               Tệp dự báo cuối, khoảng dự báo, dự báo từng mô hình
│   ├── explain/                Độ quan trọng theo nhóm đặc trưng
│   └── sql/                    Kết quả của từng truy vấn
├── web/                        Dashboard tĩnh (HTML, CSS, JavaScript thuần)
├── notebooks/                  Notebook báo cáo, đã chạy sẵn
├── tests/                      123 test
├── docs/                       Tài liệu
└── .github/workflows/          CI (lint + test) và triển khai dashboard lên GitHub Pages
```

### Dashboard

Mười hai trang trên thanh bên, chia năm nhóm: *Tóm tắt* · *Doanh thu · Khách hàng · Sản phẩm ·
Marketing · Vận hành* · *Dự báo* · *Khách ưu tiên · Mã hàng ưu tiên* · *Lập kế hoạch · Dự báo dữ
liệu riêng · Xếp hạng khách*. Trang Tóm tắt gom bốn con
số chính, xu hướng doanh thu kèm dự báo và kết luận của từng góc nhìn. Mỗi trang phân tích mở đầu
bằng câu hỏi nó trả lời, rồi đến hàng KPI, phần điểm chính (mỗi nhận định gắn một trong bốn cấp độ:
mô tả, chẩn đoán, dự báo, đề xuất) và các biểu đồ làm bằng chứng.

| Tóm tắt | Marketing |
|---|---|
| ![Trang Tóm tắt](docs/images/dashboard-overview.png) | ![Trang Marketing](docs/images/dashboard-marketing.png) |

| Lập kế hoạch | Dự báo dữ liệu riêng (dữ liệu mẫu) |
|---|---|
| ![Trang Lập kế hoạch: doanh thu kế hoạch, ngân sách nhập hàng và cảnh báo tháng lỗ gộp](docs/images/dashboard-plan.png) | ![Trang Dự báo dữ liệu riêng: mức tin cậy, dự báo 12 tháng kèm vùng dao động](docs/images/dashboard-own-data.png) |

| Khách ưu tiên | Xếp hạng khách (dữ liệu mẫu tự sinh) |
|---|---|
| ![Trang Khách ưu tiên: kiểm chứng 7 năm, dự kiến so với thực tế, kế hoạch 2023 theo nhóm](docs/images/dashboard-priority.png) | ![Trang Xếp hạng khách: kết luận kiểm chứng trên 12 tháng cuối, KPI, cảnh báo số dự kiến, biểu đồ so với chọn ngẫu nhiên](docs/images/dashboard-customer-tool.png) |

- Không dùng thư viện JavaScript ngoài hay CDN — chạy offline; biểu đồ và biểu tượng là SVG tự
  viết (phông Be Vietnam Pro tải từ Google Fonts khi có mạng).
- Tìm kiếm trang và biểu đồ bằng `Ctrl K`, gõ không dấu vẫn tìm được.
- **Lập kế hoạch:** chọn kỳ, kịch bản (thận trọng / cơ sở / tích cực), dự phòng và thời gian đặt
  hàng trước; nhận doanh thu, giá vốn, lợi nhuận gộp, ngân sách nhập hàng và tháng phải chi tiền,
  tải CSV hoặc in.
- **Dự báo dữ liệu riêng:** chọn tệp CSV doanh thu theo ngày của doanh nghiệp; trình duyệt kiểm tra
  tệp, cho biết dự báo đáng tin tới đâu, dự báo 3–12 tháng tới và cho tải về. Tệp không rời khỏi máy.
- **Khách ưu tiên · Mã hàng ưu tiên:** kết quả kiểm chứng nhiều năm trên dữ liệu của dự án, kế hoạch
  theo nhóm cho năm 2023 và danh sách mã tải về được (danh sách khách chỉ có trong `data/processed/`,
  không đưa lên web).
- **Xếp hạng khách:** chọn tệp đơn hàng (mã khách, ngày mua, số tiền, trạng thái nếu có); trình duyệt
  chia khách thành 10 nhóm, thử cách xếp trên 12 tháng cuối của chính tệp đó (so với chọn ngẫu nhiên
  và chọn theo lần mua gần nhất), thử lại số dự kiến khi tệp đủ 3 năm, rồi cho tải danh sách khách
  kèm việc nên làm. Cách tính giống hệt `analytics/customer_value.py` (có test đối chiếu).
- Trang web chỉ trình bày kết quả (con số, điểm chính, biểu đồ, bảng, mức thấp – cao, mức tin cậy);
  không có đoạn dẫn giải, dòng nguồn, lệnh hay đường dẫn tệp. Lưu ý khi đọc số gập sẵn ở cuối trang.
  Phương pháp, nguồn dữ liệu và đánh giá kỹ thuật nằm ở [docs/](docs/) và `outputs/backtest/`.
- Nút ⓘ cạnh KPI và tiêu đề biểu đồ giải thích thuật ngữ tại chỗ.
- Mỗi biểu đồ có tooltip, bấm chú giải để ẩn/hiện chuỗi, chuyển sang bảng số liệu và tải CSV.
- Giao diện sáng/tối; trên điện thoại thanh bên thành ngăn kéo, KPI xếp hai cột.
- Thiết kế dựa trên bảy nguyên tắc rút từ các tài liệu tham khảo công khai (IBM Carbon, Financial
  Times Visual Vocabulary, W3C WCAG 2.2, web.dev…); xem [docs/06-thiet-ke-dashboard.md](docs/06-thiet-ke-dashboard.md).

### SQL

Thư mục [sql/](sql/README.md) chứa tám truy vấn trả lời lại các câu hỏi chính bằng SQL thuần, chạy
trên SQLite trong bộ nhớ (có sẵn trong Python):

```powershell
$env:PYTHONPATH = "src"; python -m retail_forecasting sql
```

Mỗi truy vấn được test đối chiếu với bảng tương ứng của pandas.

### Notebook

[notebooks/retail_analytics_report.ipynb](notebooks/retail_analytics_report.ipynb) là bản báo cáo
đọc từ trên xuống, đã chạy sẵn kèm bảng và biểu đồ. Notebook chỉ gọi lại các hàm của package, không
chứa logic riêng. Chạy lại (cần `data/raw/`, khoảng một phút):

```powershell
python -m jupyter nbconvert --to notebook --execute --inplace notebooks/retail_analytics_report.ipynb
```

### Kiểm thử và CI

```powershell
python -m pytest
```

123 test; phần lớn thời gian chạy là của các test trên dữ liệu thật. Các test cần dữ liệu thật tự
bỏ qua nếu thiếu `data/raw`; khi đó còn 85 test.

Nếu pytest dừng ngay khi khởi động với lỗi `ModuleNotFoundError` nhắc tới một plugin (plugin của
gói khác trong môi trường Python bị hỏng, không liên quan tới dự án), hãy tắt tự nạp plugin:

```powershell
$env:PYTEST_DISABLE_PLUGIN_AUTOLOAD = "1"; python -m pytest
```

Hai workflow trong `.github/workflows/`: `ci.yml` chạy `ruff check` và `pytest` ở mỗi lần push lên
nhánh `main` và mỗi pull request (kho mã không kèm dữ liệu thô nên CI chạy 85 test không cần dữ
liệu); `pages.yml` đưa thư mục `web/` lên GitHub Pages. Chạy bước lint tại chỗ bằng
`python -m ruff check .`.

### Tài liệu

| # | Tài liệu | Nội dung |
|---|---|---|
| 1 | [Bài toán](docs/01-bai-toan.md) | Bối cảnh, hai nhiệm vụ, thước đo, ràng buộc, sản phẩm bàn giao |
| 2 | [Dữ liệu](docs/02-du-lieu.md) | Từ điển 13 bảng, quan hệ, các cột tiền tệ, cách khuyến mãi được ghi nhận, kiểm định |
| 3 | [Kiến trúc](docs/03-kien-truc.md) | Luồng dữ liệu, cấu trúc thư mục, trách nhiệm từng module, kiểm thử, CI |
| 4 | [Phương pháp dự báo](docs/04-phuong-phap-du-bao.md) | Đặc trưng, mô hình, baseline, kiểm định, ensemble, khoảng dự báo, giới hạn |
| 5 | [Kết quả](docs/05-ket-qua.md) | Phát hiện kinh doanh, sai số dự báo, cách đọc trung thực |
| 6 | [Thiết kế dashboard](docs/06-thiet-ke-dashboard.md) | Bảy nguyên tắc thiết kế, hệ màu, khả năng tiếp cận, nguồn tham khảo |
| — | [Lớp SQL](sql/README.md) | Tám truy vấn, kỹ thuật dùng trong từng truy vấn, cách đối chiếu |

### Giới hạn cần biết

- Mô hình chỉ dùng đặc trưng lịch: nó nắm được hình dạng mùa vụ nhưng không biết trước năm tới là
  năm phục hồi hay suy giảm. Tổng doanh thu năm 2022 trong kiểm định bị dự báo thấp hơn thực tế 12%.
- Dự báo giả định lịch khuyến mãi lặp lại như các năm trước.
- Ba fold kiểm định cùng nằm trong giai đoạn 2021–2022 và chồng nhau một phần; khoảng dự báo mới
  được kiểm chứng trên horizon 12 tháng.
- Đơn vị tiền tệ không được ghi trong dữ liệu; báo cáo giữ nguyên con số gốc.
- Xếp hạng khách và nhóm mã hàng được kiểm chứng về khả năng chọn đúng chỗ, chưa đo được hiệu quả
  của hành động chăm sóc hay giữ hàng; số dự kiến theo nhóm khách lệch tới +69% ở năm gãy 2019.

### Ghi chú

- Không sửa các tệp trong `data/raw/`; mọi kết quả trung gian đều được sinh lại bằng pipeline.
- Kết quả tái lập được: hạt giống ngẫu nhiên cố định, mọi hằng số nằm trong
  `src/retail_forecasting/config.py`.
- Phần lõi dự báo giữ nguyên thuật toán của phiên bản mã nguồn đầu tiên; điểm khác là cấu hình
  ensemble nay được chọn trên cả ba fold thay vì một fold, nên tệp dự báo mặc định khác tệp gốc
  (không kèm trong kho mã). Tái lập tệp gốc bằng `python -m retail_forecasting --blend-selection primary_fold forecast`.
