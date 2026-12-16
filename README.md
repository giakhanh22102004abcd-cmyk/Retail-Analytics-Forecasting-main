[![Dự báo doanh thu bán lẻ · Đặng Gia Khánh](docs/images/portfolio-cover.jpg)](https://giakhanh22102004abcd-cmyk.github.io/#du-an-retail)

# Dự báo doanh thu bán lẻ · Retail Analytics & Forecasting

[Portfolio](https://giakhanh22102004abcd-cmyk.github.io/) · [Dự án trên website](https://giakhanh22102004abcd-cmyk.github.io/#du-an-retail) · [Nhật ký dự án](https://app.notion.com/p/D-b-o-doanh-thu-b-n-l-3639a2d4506982d99a64018418438f0f) · [CV PDF](https://giakhanh22102004abcd-cmyk.github.io/assets/Dang-Gia-Khanh-CV.pdf)

**Có thể dự báo doanh thu từng ngày tốt hơn cách lấy số liệu cùng ngày năm trước đến mức nào?** Nhóm phân tích 646.945 đơn hàng thời trang trực tuyến từ tháng 7/2012 đến hết năm 2022. Bảng điều khiển giúp người lập kế hoạch xem doanh thu, giá vốn, nhóm khách và mã hàng ưu tiên.

**Đặng Gia Khánh** · Trưởng nhóm · Python, pandas, SQL, LightGBM · [English overview](README.en.md)

## Kết quả và phạm vi

Mô hình kết hợp giảm **23,0–24,4%** sai số tuyệt đối trung bình theo ngày (MAE) khi dự báo doanh thu. Mốc so sánh lấy doanh thu cùng ngày năm trước. Bảng giữ nguyên đơn vị tiền tệ của dữ liệu vì nguồn không ghi rõ loại tiền.

| Kỳ kiểm định | MAE mốc | MAE mô hình |
| --- | ---: | ---: |
| A · 2022 | 837.704 | **643.700** |
| B · 2021 | 704.202 | **542.232** |
| C · 07/2021–06/2022 | 799.740 | **604.593** |

**Ba kỳ kiểm định có phần trùng nhau.** Mỗi kỳ kéo dài 365 ngày. Kỳ C có sáu tháng trùng A và sáu tháng trùng B. Nhóm chọn trọng số cho mỗi kỳ từ hai kỳ còn lại. Kết quả phản ánh giai đoạn 2021–2022.

| Kỳ | Mức giảm MAE | R² mô hình |
| --- | ---: | ---: |
| A | **23,2%** | 0,726 |
| B | **23,0%** | 0,803 |
| C | **24,4%** | 0,767 |

Tệp dự báo cuối trải dài **548 ngày** từ 01/01/2023 đến 01/07/2024. Độ chính xác trên trọn 548 ngày chưa được đo.

## Cách kiểm chứng

1. Lọc [bảng sai số](outputs/backtest/backtest_metrics.csv) theo `target = Revenue`. Trong cùng một kỳ, so sánh `seasonal_naive` với `ensemble_calibrated`. Tính `100 × (1 − MAE mô hình / MAE mốc)` rồi đối chiếu cột `skill_vs_naive_pct`.
2. Kiểm tra cột `applied_to` và `tuned_on` trong [bảng trọng số](outputs/backtest/blend_by_fold.csv). [Phương pháp dự báo](docs/04-phuong-phap-du-bao.md) mô tả cách chọn trọng số và hiệu chỉnh.
3. Đối chiếu [độ phủ thực tế](outputs/backtest/interval_coverage.csv) và [phân tích kết quả](docs/05-ket-qua.md) ở mục B.1–B.5. Với doanh thu, khoảng dự báo danh nghĩa 80% chứa giá trị thực trong 77,0–79,5% số ngày tùy kỳ.

![Trang Dự báo của dashboard: lịch sử và dự báo theo tháng, dự báo theo ngày kèm khoảng dự báo 80%](docs/images/dashboard-forecast.png)

## Đọc kết quả theo quyết định kinh doanh

- **Kế hoạch theo ngày.** Nhóm kết hợp Ridge, LightGBM và mô hình mùa vụ theo lịch. Dự báo giá vốn cũng có MAE giảm 17,3–25,9% so với mốc cùng ngày năm trước. Riêng doanh thu năm 2021, LightGBM đơn lẻ đạt MAE 522.052, thấp hơn mức 542.232 của mô hình kết hợp.
- **Ngân sách cả năm.** Năm 2022, tổng doanh thu dự báo thấp hơn thực tế 12,3%, trong khi mốc so sánh thấp hơn 10,8%. Lịch khuyến mãi lặp lại giúp mô tả mùa vụ nhưng chưa phản ánh được mức phục hồi cả năm.
- **Khách hàng và hàng hóa.** Thứ tự ưu tiên được so sánh với giao dịch giai đoạn sau. Tác động của một chiến dịch chăm sóc khách hàng hoặc quyết định nhập hàng mới cần đo riêng.

## Xem kết quả và chạy lại

Có thể mở `web/index.html` trong bản tải về hoặc đọc [notebook đã chạy](notebooks/retail_analytics_report.ipynb). Hai cách này dùng được ngay cả khi thiếu dữ liệu thô.

<details>
<summary>Xem các trang phân tích và lập kế hoạch</summary>

![Tổng quan kinh doanh](docs/images/dashboard-overview.png)

- [Marketing](docs/images/dashboard-marketing.png) tổng hợp kết quả theo chương trình.
- [Lập kế hoạch](docs/images/dashboard-plan.png) hiển thị doanh thu dự kiến, ngân sách nhập hàng và tháng có nguy cơ lỗ gộp.
- [Dự báo trên dữ liệu mẫu](docs/images/dashboard-own-data.png) minh họa dự báo 12 tháng cùng khoảng dao động.
- [Khách hàng ưu tiên](docs/images/dashboard-priority.png) đối chiếu dự kiến với thực tế trong bảy năm và trình bày kế hoạch 2023 theo nhóm.
- [Xếp hạng khách trên dữ liệu mô phỏng](docs/images/dashboard-customer-tool.png) so sánh với chọn ngẫu nhiên trong 12 tháng cuối.

</details>

### Cài đặt và kiểm thử

Dùng Python 3.10 trở lên, chạy từ thư mục gốc trong môi trường ảo đã kích hoạt. Các nhóm phụ thuộc được khai báo trong [pyproject.toml](pyproject.toml).

```bash
python -m pip install -e ".[dev,notebook]"
python -m ruff check .
python -m pytest
```

Các kiểm thử cần dữ liệu gốc sẽ tự bỏ qua khi thiếu `data/raw/`. Xem [quy định phân phối và cấu trúc tệp](data/README.md) trước khi chạy lại. Kho không phân phối 13 bảng dữ liệu ban đầu và tệp mẫu của đơn vị ra đề.

### Tạo lại báo cáo từ dữ liệu gốc

Sau khi chuẩn bị đủ tệp, dùng hai lệnh sau để chạy quy trình và đối chiếu kết quả pandas với tám truy vấn SQLite.

```bash
python -m retail_forecasting run
python -m retail_forecasting sql
```

| Lệnh | Kết quả |
| --- | --- |
| `validate` | Kiểm tra dữ liệu đầu vào |
| `analytics` | 40 bảng phân tích và bộ KPI |
| `forecast` | Sai số, dự báo và diễn giải |
| `dashboard` | Dữ liệu hiển thị trên web |
| `run` | Chạy tuần tự bốn bước trên |
| `sql` | Kết quả tám truy vấn SQLite |

Nếu dữ liệu đầu vào sai, `validate` dừng và báo lỗi trên màn hình. Các bước còn lại ghi kết quả theo từng thư mục.

- `data/processed/` chứa các bảng phân tích.
- `outputs/backtest/` chứa kết quả của mốc so sánh, ba mô hình và mô hình kết hợp trên ba kỳ.
- `outputs/forecast/` chứa dự báo 548 ngày kèm khoảng dự báo. Phần giải thích nằm trong `outputs/explain/`.
- `web/data/dashboard-data.js` cung cấp dữ liệu cho giao diện. Kết quả SQL nằm trong `outputs/sql/`.

<details>
<summary>Tạo lại riêng bảng điều khiển, notebook hoặc cấu hình dự báo cũ</summary>

Lệnh đầu dựng lại dữ liệu hiển thị khi đã có sẵn kết quả phân tích và dự báo. Lệnh thứ hai chạy notebook và ghi ra một tệp riêng.

```bash
python -m retail_forecasting dashboard
python -m jupyter nbconvert --to notebook --execute --output retail_analytics_report_rebuilt.ipynb notebooks/retail_analytics_report.ipynb
```

Cấu hình hiện tại chọn trọng số dự báo cuối từ cả ba kỳ. Để tái lập cấu hình cũ chỉ dựa trên kỳ chính, chạy riêng lệnh dưới đây trong bản sao dự án vì lệnh sẽ tạo lại các tệp dự báo.

```bash
python -m retail_forecasting --blend-selection primary_fold forecast
```

</details>

## Tài liệu kỹ thuật

| Tài liệu | Nội dung chính |
| --- | --- |
| [Bài toán](docs/01-bai-toan.md) | Nhiệm vụ, thước đo và sản phẩm bàn giao |
| [Dữ liệu](docs/02-du-lieu.md) | Quan hệ 13 bảng, tiền tệ và khuyến mãi |
| [Kiến trúc](docs/03-kien-truc.md) | Luồng xử lý, kiểm thử và CI |
| [Dự báo](docs/04-phuong-phap-du-bao.md) | Đặc trưng, mô hình và kiểm định |
| [Kết quả](docs/05-ket-qua.md) | Phân tích kinh doanh và sai số |
| [Giao diện](docs/06-thiet-ke-dashboard.md) | Thiết kế và khả năng tiếp cận |
| [SQL](sql/README.md) | Tám truy vấn và cách đối chiếu |

<details>
<summary>Tài liệu nghiên cứu về dự báo và phân tích khách hàng</summary>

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

</details>

[README trước khi biên tập](https://github.com/giakhanh22102004abcd-cmyk/Retail-Analytics-Forecasting-main/blob/77129149c0d561ecad8f582ffc13b87a3442ca88/README.md)

---

[Đặng Gia Khánh](https://giakhanh22102004abcd-cmyk.github.io/) · [Liên hệ](https://giakhanh22102004abcd-cmyk.github.io/#lien-he) · [GitHub](https://github.com/giakhanh22102004abcd-cmyk)


## Giao diện web mới · Modern Retail Analytics

Nhánh `redesign/modern-retail-dashboard` làm mới toàn bộ lớp trình bày của `web/index.html` mà vẫn dùng chung dữ liệu sinh từ pipeline và các bộ dựng biểu đồ hiện có. Mục tiêu là biến dashboard thành một công cụ làm việc hằng ngày: đọc nhanh ở màn hình lớn, dùng được trên điện thoại, và giữ đủ ngữ cảnh để kiểm tra con số.

### Hệ thống hình ảnh

- **Nền và bề mặt:** nền xám xanh rất nhạt có lớp lưới chấm nhẹ, thẻ màu trắng bán trong suốt, viền mảnh và bóng dịu; phần điều hướng dùng lớp xanh trắng mờ ở giao diện sáng và xanh navy sâu ở giao diện tối để giữ tương phản rõ.
- **Màu hành động:** giao diện sáng dùng xanh dương `#246BCE`; giao diện tối chuyển sang xanh ngọc `#5EE7D4` cho trạng thái đang chọn, liên kết và CTA. Màu xanh dương, cam, vàng và tím trong biểu đồ vẫn gắn với thực thể dữ liệu, không đổi theo thứ hạng.
- **Phân cấp:** trang có tiêu đề dạng editorial, đoạn dẫn giải thích ý nghĩa kinh doanh, KPI ở đầu trang và các biểu đồ trong card có khoảng thở. Hiệu ứng kính chỉ áp dụng cho thanh trên, bộ tìm kiếm và lớp nổi để nội dung vẫn rõ ràng.
- **Kiểu chữ:** Be Vietnam Pro (fallback sang phông hệ thống), tiêu đề dùng tracking âm nhẹ, nhãn dữ liệu viết hoa nhỏ và số liệu dùng kích thước lớn để quét nhanh.

### Điều hướng và đường dẫn

Dashboard vẫn định tuyến bằng hash để có thể chia sẻ trực tiếp một trang hoặc một biểu đồ:

| Trang | Hash | Nội dung |
| --- | --- | --- |
| Tóm tắt | `#summary` | Bức tranh chung, KPI, xu hướng và điểm cần chú ý |
| Doanh thu | `#revenue` | Doanh thu, giá vốn, biên gộp, mùa vụ và danh mục |
| Khách hàng | `#customers` | RFM, khách mới/quay lại, cohort và giá trị đơn |
| Sản phẩm | `#products` | Danh mục, biên lợi nhuận, trả hàng và xếp hạng mã hàng |
| Marketing | `#marketing` | Khuyến mãi, chiến dịch, chuyển đổi và nguồn truy cập |
| Vận hành | `#operations` | Giao hàng, vùng, cờ tồn kho và ảnh hưởng hết hàng |
| Dự báo | `#forecast` | Mục tiêu, khoảng dự báo, backtest và dự báo theo tháng/ngày |
| Khách ưu tiên | `#priority` | Kiểm chứng xếp hạng, nhóm mua lại và kế hoạch chăm sóc |
| Danh mục | `#assortment` | Độ bền nhóm A, hết hàng, khả năng dự báo và ma trận |
| Lập kế hoạch | `#plan` | Lập ngân sách, doanh thu dự kiến và rủi ro biên gộp |
| Dữ liệu riêng | `#own-data` | Dự báo từ CSV doanh thu ngày do người dùng cung cấp |
| Công cụ khách hàng | `#customer-tool` | Xếp hạng khách hàng trên tệp đơn hàng mô phỏng |

Mỗi biểu đồ có một mã ổn định, ví dụ `#revenue/chart-revenue-monthly` hoặc `#forecast/chart-forecast-backtest`. Các liên kết này phù hợp để đưa vào báo cáo, issue hoặc tài liệu họp.

### Chuyển động và khả năng tiếp cận

- Card, KPI và tiêu đề vào trang bằng chuyển động nâng nhẹ dưới nửa giây; hover chỉ nâng card vài pixel và thay đổi bóng để tạo phản hồi không gây xao nhãng.
- Thanh trên giữ vị trí khi cuộn, có nền mờ nhẹ; tooltip và ô tìm kiếm dùng lớp nổi có viền rõ.
- Ở màn hình dưới 960px, thanh bên chuyển thành ngăn kéo và KPI co về hai cột; dưới 820px, biểu đồ chuyển về một cột; dưới 600px, các thẻ khu vực và pager chuyển về một cột, còn KPI vẫn giữ hai cột gọn và bảng dữ liệu có thể cuộn ngang khi cần.
- `prefers-reduced-motion: reduce` tắt chuyển cảnh, hover animation và smooth scroll. Focus ring, skip link, nhãn biểu đồ và màu tương phản tiếp tục hoạt động khi dùng bàn phím hoặc trình đọc màn hình.
- Chế độ sáng/tối vẫn dùng `localStorage` với khóa `rf-theme`; các màu văn bản và biểu đồ có token riêng cho nền tối.

### Kiểm tra nhanh

Mở trực tiếp `web/index.html` để kiểm tra luồng hash và dữ liệu mẫu. Khi làm việc với mã nguồn:

```bash
python -m ruff check .
python -m pytest
```

Nếu chỉ muốn xem giao diện mà không cài Python, chạy một HTTP server tĩnh từ thư mục `web/`:

```bash
python -m http.server 8000 --directory web
```

Sau đó mở `http://localhost:8000/#summary`.