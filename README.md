# Dự báo doanh thu bán lẻ · Retail Analytics & Forecasting

[Portfolio](https://giakhanh22102004abcd-cmyk.github.io/) · [Dự án trên website](https://giakhanh22102004abcd-cmyk.github.io/#du-an-retail) · [Nhật ký dự án](https://app.notion.com/p/D-b-o-doanh-thu-b-n-l-3639a2d4506982d99a64018418438f0f) · [CV PDF](https://giakhanh22102004abcd-cmyk.github.io/assets/Dang-Gia-Khanh-CV.pdf)

**Có thể dự báo doanh thu từng ngày tốt hơn cách lấy số liệu cùng ngày năm trước đến mức nào?** Nhóm phân tích 646.945 đơn hàng thời trang trực tuyến từ tháng 7/2012 đến hết năm 2022. Bảng điều khiển giúp người lập kế hoạch xem doanh thu, giá vốn, nhóm khách và mã hàng ưu tiên.

**Đặng Gia Khánh** · Trưởng nhóm · Python, pandas, SQL, LightGBM · [English overview](README.en.md)

## Kết quả và phạm vi

Sai số tuyệt đối trung bình theo ngày (MAE) của dự báo doanh thu giảm **23,0–24,4%** so với cách dùng số liệu cùng ngày năm trước. Bảng giữ nguyên đơn vị tiền tệ trong dữ liệu vì nguồn không ghi rõ loại tiền.

| Kỳ kiểm định | MAE của mốc so sánh | MAE mô hình kết hợp | Mức giảm MAE | R² mô hình |
| --- | ---: | ---: | ---: | ---: |
| A · Năm 2022 | 837.704 | 643.700 | 23,2% | 0,726 |
| B · Năm 2021 | 704.202 | 542.232 | 23,0% | 0,803 |
| C · 07/2021–06/2022 | 799.740 | 604.593 | 24,4% | 0,767 |

**Ba kỳ kiểm định có phần trùng nhau.** Mỗi kỳ kéo dài 365 ngày. Kỳ C có sáu tháng trùng A và sáu tháng trùng B. Nhóm chọn trọng số cho mỗi kỳ từ hai kỳ còn lại, nên đây là kết quả đối chiếu lịch sử trên giai đoạn 2021–2022. Tệp dự báo cuối trải dài **548 ngày** từ 01/01/2023 đến 01/07/2024. Độ chính xác trên trọn 548 ngày chưa được đo.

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
<summary>Xem các trang phân tích, lập kế hoạch và xếp hạng khách</summary>

| Tóm tắt | Marketing |
|---|---|
| ![Trang Tóm tắt](docs/images/dashboard-overview.png) | ![Trang Marketing](docs/images/dashboard-marketing.png) |

| Lập kế hoạch | Dự báo dữ liệu riêng (dữ liệu mẫu) |
|---|---|
| ![Trang Lập kế hoạch, doanh thu kế hoạch, ngân sách nhập hàng và cảnh báo tháng lỗ gộp](docs/images/dashboard-plan.png) | ![Trang Dự báo dữ liệu riêng, mức tin cậy, dự báo 12 tháng kèm vùng dao động](docs/images/dashboard-own-data.png) |

| Khách ưu tiên | Xếp hạng khách (dữ liệu mẫu tự sinh) |
|---|---|
| ![Trang Khách ưu tiên, kiểm chứng 7 năm, dự kiến so với thực tế, kế hoạch 2023 theo nhóm](docs/images/dashboard-priority.png) | ![Trang Xếp hạng khách, kết luận kiểm chứng trên 12 tháng cuối, KPI, cảnh báo số dự kiến, biểu đồ so với chọn ngẫu nhiên](docs/images/dashboard-customer-tool.png) |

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

| Lệnh | Việc làm | Đầu ra |
|---|---|---|
| `validate` | Kiểm định dữ liệu thô, dừng ngay nếu sai | Báo cáo trên màn hình |
| `analytics` | Dựng 40 bảng phân tích và bộ KPI | `data/processed/` |
| `forecast` | Backtest ba fold (baseline + ba mô hình) → ensemble → dự báo 548 ngày kèm khoảng → giải thích | `outputs/backtest/`, `outputs/forecast/`, `outputs/explain/` |
| `dashboard` | Đóng gói dữ liệu cho giao diện web | `web/data/dashboard-data.js` |
| `run` | Bốn giai đoạn trên theo thứ tự | Tất cả ở trên |
| `sql` | Chạy tám truy vấn SQL trên dữ liệu thô | `outputs/sql/` |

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

| # | Tài liệu | Nội dung |
|---|---|---|
| 1 | [Bài toán](docs/01-bai-toan.md) | Bối cảnh, hai nhiệm vụ, thước đo, ràng buộc, sản phẩm bàn giao |
| 2 | [Dữ liệu](docs/02-du-lieu.md) | Từ điển 13 bảng, quan hệ, các cột tiền tệ, cách khuyến mãi được ghi nhận, kiểm định |
| 3 | [Kiến trúc](docs/03-kien-truc.md) | Luồng dữ liệu, cấu trúc thư mục, trách nhiệm từng module, kiểm thử, CI |
| 4 | [Phương pháp dự báo](docs/04-phuong-phap-du-bao.md) | Đặc trưng, mô hình, baseline, kiểm định, ensemble, khoảng dự báo, giới hạn |
| 5 | [Kết quả](docs/05-ket-qua.md) | Phát hiện kinh doanh, sai số dự báo, cách đọc trung thực |
| 6 | [Thiết kế dashboard](docs/06-thiet-ke-dashboard.md) | Bảy nguyên tắc thiết kế, hệ màu, khả năng tiếp cận, nguồn tham khảo |
| — | [Lớp SQL](sql/README.md) | Tám truy vấn, kỹ thuật dùng trong từng truy vấn, cách đối chiếu |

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
