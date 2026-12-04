# 4. Phương pháp dự báo

> Tài liệu 4/6 · Trước: [3. Kiến trúc](03-kien-truc.md) · Tiếp theo: [5. Kết quả](05-ket-qua.md)

## 4.1 Ý tưởng chung

```text
ngày ──► 80 đặc trưng lịch ──► 3 mô hình học log(y) ──► trộn có trọng số ──► hiệu chỉnh mức ──► dự báo ± khoảng
                                      ▲                        ▲                    ▲                  ▲
                              trọng số mẫu theo        chọn theo MAE trên     trung vị actual/blend,   phân vị sai số
                              giai đoạn kinh doanh     dự báo ngoài mẫu       kẹp trong [0,80; 1,25]   của backtest
```

Mọi con số đánh giá đều được đặt cạnh một **baseline** không cần huấn luyện (mục 4.6), và mọi lựa
chọn có thể "nhìn trộm" dữ liệu kiểm định đều được chấm lại ngoài mẫu (mục 4.7, 4.8).

Vì không có dữ liệu nào của 548 ngày tương lai (xem [1. Bài toán](01-bai-toan.md)), mô hình **chỉ
dùng đặc trưng suy ra từ ngày tháng**. Không có giá trị trễ, không có trung bình trượt của doanh
thu: dự báo ngày thứ 500 được tính trực tiếp, không đi qua 499 dự báo trước đó, nên sai số không
cộng dồn theo horizon.

## 4.2 Đặc trưng lịch

`features.calendar.build_features` biến một dãy ngày thành 80 cột, chia thành 9 nhóm nghiệp vụ.
Nhóm cũng là đơn vị dùng để giải thích mô hình (mục 4.9).

| Nhóm | Số cột | Nội dung | Tín hiệu muốn bắt |
|---|---:|---|---|
| Mùa vụ năm | 10 | Fourier bậc 1–5 theo ngày trong năm | Đỉnh tháng 4–6, đáy cuối năm |
| Chu kỳ tuần | 6 | Thứ trong tuần, cuối tuần, Fourier bậc 1–2 | Khác biệt ngày thường / cuối tuần |
| Vị trí trong tháng | 14 | Ngày, số ngày tới cuối tháng, 3 ngày đầu/cuối, Fourier | Hiệu ứng đầu tháng và kỳ lương |
| Tết Âm lịch | 6 | Khoảng cách tới mồng 1 Tết gần nhất; cờ trong vòng 7 và 14 ngày, trước 7 ngày, sau 7 ngày, đúng mồng 1 | Lễ di động theo âm lịch |
| Ngày lễ | 11 | 10 ngày cố định (1/1, 8/3, 30/4, 1/5, 2/9, 20/10, 11/11, 12/12, 24–25/12) và Black Friday | Đột biến quanh ngày lễ, ngày mua sắm |
| Khuyến mãi | 24 | Với mỗi trong 6 chương trình: đang chạy, số ngày từ lúc bắt đầu, số ngày tới lúc kết thúc, mức giảm | Lịch khuyến mãi lặp lại hằng năm |
| Xu hướng và giai đoạn | 5 | Năm, số năm tính từ 01/01/2020, ba cờ giai đoạn (trước 2019, 2019, sau 2019) | Mức doanh thu thay đổi theo giai đoạn |
| Năm chẵn/lẻ | 1 | Cờ năm lẻ | Các chương trình chỉ tổ chức năm lẻ |
| Lịch cơ bản | 3 | Tháng, ngày trong năm, quý | Điểm cắt đơn giản cho mô hình cây |

**Lịch khuyến mãi là tri thức suy ra từ lịch sử.** Sáu chương trình trong `promotions.csv` lặp lại
gần như đúng ngày qua các năm: ngày bắt đầu lệch nhiều nhất 1 ngày, độ dài lệch nhiều nhất 2 ngày.
Lịch mà mô hình dùng (`PROMO_SCHEDULE` trong `config.py`) lấy ngày bắt đầu thường gặp và độ dài dài
nhất của mỗi chương trình: Spring Sale (từ 18/3, 31 ngày, −12%), Mid-Year Sale (từ 23/6, 30 ngày,
−18%), Fall Launch (từ 30/8, 34 ngày, −10%; phần lớn các năm chỉ 33 ngày), Year-End Sale (từ 18/11,
46 ngày, −20%) diễn ra hằng năm; Urban Blowout (từ 30/7, 35 ngày, −50%) và Rural Special (từ 30/1,
31 ngày, −15%) chỉ diễn ra vào năm lẻ. Mô hình giả định lịch này tiếp tục trong 2023–2024 — đây là
giả định lớn nhất của phương pháp (xem mục 4.12).

## 4.3 Biến mục tiêu

Hai mô hình độc lập cho `Revenue` và `COGS`, cùng học trên `log(y)`. Thang log khiến sai số tương
đối ở mùa thấp điểm và mùa cao điểm có trọng lượng như nhau, và bảo đảm dự báo sau khi lấy `exp`
luôn dương.

## 4.4 Ba mô hình nền

Ba mô hình được chọn vì **sai theo những cách khác nhau** — điều kiện để trộn có lợi.

| Mô hình | Họ | Đặc trưng dùng | Vai trò |
|---|---|---|---|
| `ridge` | Hồi quy tuyến tính điều chuẩn L2 (α = 20) sau chuẩn hoá | Cả 80 cột | Mỏ neo ổn định, ngoại suy xu hướng trơn |
| `lightgbm` | Cây tăng cường gradient, hàm mất mát L1 (700 cây, tốc độ học 0,025, 24 lá, sâu tối đa 6) | Cả 80 cột | Bắt tương tác phi tuyến (ví dụ: khuyến mãi × cuối tuần) |
| `seasonal` | Ridge (α = 8) trên đặc trưng mùa vụ thuần tuý | Chỉ các cột Fourier, lễ, Tết, khuyến mãi và năm cột lịch (thứ, ngày, tháng, cuối tuần, năm lẻ); không có xu hướng hay giai đoạn | Chỉ học *hình dạng* mùa vụ, giữ mức trung bình lịch sử |

Hàm mất mát L1 của LightGBM khớp với thước đo chính (MAE) và ít bị kéo lệch bởi các ngày đột biến.

## 4.5 Trọng số mẫu theo giai đoạn kinh doanh

Doanh thu có ba giai đoạn rõ rệt (xem [5. Kết quả](05-ket-qua.md)): ổn định ở mức cao đến 2018,
gãy trong 2019, ổn định ở mức thấp từ 2020. LightGBM được huấn luyện với trọng số mẫu phản ánh
điều đó:

| Giai đoạn | Trọng số | Lý do |
|---|---:|---|
| 2012–2013 | 1,00 | Mặc định |
| 2014–2018 | 1,35 | Mùa vụ rõ và sạch nhất → học *hình dạng* |
| 2019 | 0,65 | Năm chuyển mức, không đại diện cho giai đoạn nào |
| Từ 2020 | 1,75 | Gần giai đoạn dự báo nhất → học *mức* |

Hai mô hình tuyến tính học với trọng số đều để giữ vai trò mỏ neo.

## 4.6 Kiểm định theo thời gian

Dữ liệu chuỗi thời gian không được xáo trộn ngẫu nhiên: mỗi fold huấn luyện trên quá khứ và dự báo
khoảng tương lai liền kề, đúng như cách mô hình sẽ được dùng.

| Fold | Huấn luyện đến | Kiểm định | Mục đích |
|---|---|---|---|
| `A_2022_primary` | 31/12/2021 | 01/01/2022 – 31/12/2022 | Năm gần giai đoạn dự báo nhất |
| `B_2021_stability` | 31/12/2020 | 01/01/2021 – 31/12/2021 | Kiểm tra độ ổn định trên một năm khác |
| `C_12m_horizon` | 30/06/2021 | 01/07/2021 – 30/06/2022 | Cửa sổ 12 tháng lệch pha, bắt đầu giữa năm |

Fold C trùng một phần với A và B, nên ba fold là ba góc nhìn về cùng giai đoạn 2021–2022 chứ không
phải ba phép thử độc lập.

**Baseline.** Một mô hình chỉ có giá trị khi thắng được cách dự báo ai cũng làm được: *lấy lại giá
trị của cùng ngày năm trước* (`models/baseline.py`). Baseline được chấm trên đúng các fold trên, và
mỗi dòng của `backtest_metrics.csv` có thêm cột

```text
skill_vs_naive_pct = (1 − MAE_mô_hình / MAE_baseline) × 100
```

Số dương là phần trăm sai số giảm được so với baseline; số âm nghĩa là thua baseline. Với horizon
dài hơn một năm, baseline lùi thêm một năm cho các ngày vượt quá 12 tháng (dự báo tháng 3/2024 từ
lịch sử kết thúc 12/2022 dùng tháng 3/2022); ngày 29/2 dùng ngày 28/2.

## 4.7 Ensemble: trộn rồi hiệu chỉnh

Hai bước tách bạch, mỗi bước giải một bài toán con (`ensemble.py`):

1. **Trộn — quyết định hình dạng.** Duyệt lưới trên mọi bộ ba trọng số không âm có tổng bằng 1 với
   bước 0,05 (231 tổ hợp), chọn bộ cho MAE thấp nhất. Lưới thô là có chủ đích: đủ mịn để tìm vùng
   tốt, đủ thô để không khớp nhiễu.
2. **Hiệu chỉnh — sửa lệch mức.** Nhân dự báo đã trộn với một hệ số duy nhất bằng trung vị của
   `thực tế / dự báo`. Trung vị bền vững trước các ngày đột biến. Hệ số bị kẹp trong khoảng
   [0,80; 1,25] để một giai đoạn bất thường không thể kéo toàn bộ dự báo đi quá xa.

**Chọn cấu hình trên dữ liệu nào?** Trọng số và hệ số hiệu chỉnh cũng là tham số được "học", nên
chấm ensemble trên chính dữ liệu đã dùng để chọn chúng sẽ cho con số lạc quan. Tham số
`blend_selection` quy định cách làm:

| Giá trị | Cấu hình của dự báo cuối | Điểm ensemble trên mỗi fold |
|---|---|---|
| `all_folds` (mặc định) | Chọn trên dự báo ngoài mẫu của **cả ba fold gộp lại** | Cấu hình được chọn lại chỉ từ **hai fold còn lại** (leave-one-fold-out) → ngoài mẫu đối với trọng số |
| `primary_fold` | Chọn trên fold A | Áp nguyên cấu hình của fold A → điểm fold A là *trong mẫu* |

`primary_fold` là cách làm của phiên bản đầu, được giữ lại để tái lập tệp dự báo gốc (mục 4.10).
Bảng `outputs/backtest/blend_by_fold.csv` ghi lại cấu hình đã dùng để chấm từng fold, các fold nó
được chọn trên đó và cờ `out_of_sample`.

## 4.8 Khoảng dự báo

Dự báo điểm trả lời "bao nhiêu"; người lập kế hoạch còn cần biết "có thể lệch bao nhiêu". Khoảng
dự báo ở đây là **thực nghiệm** — dựng từ sai số đã quan sát, không giả định phân phối
(`evaluation/intervals.py`):

1. Áp cấu hình ensemble cuối lên dự báo ngoài mẫu của ba fold, tính tỷ số `thực tế / dự báo` của
   từng ngày (3 fold × 365 ngày = 1.095 giá trị cho mỗi mục tiêu).
2. Khoảng mức *p* là hai phân vị (1 − *p*)/2 và (1 + *p*)/2 của các tỷ số đó; pipeline tính sẵn mức
   80% và 95%.
3. Nhân hai phân vị với dự báo điểm của từng ngày.

Dùng tỷ số thay cho hiệu số vì sai số tỷ lệ với mức doanh thu: ngày cao điểm lệch nhiều hơn theo
số tuyệt đối nhưng tương đương theo phần trăm.

**Kiểm chứng độ phủ.** Một khoảng 80% chỉ đáng tin nếu khoảng 80% số ngày thực tế rơi vào trong nó.
`interval_coverage` lặp lại toàn bộ quy trình theo kiểu leave-one-fold-out: cấu hình ensemble *và*
phân vị đều chỉ lấy từ hai fold còn lại, rồi đếm độ phủ trên fold giữ lại. Kết quả nằm trong
`outputs/backtest/interval_coverage.csv` và ở [5. Kết quả](05-ket-qua.md), mục B.4.

## 4.9 Dự báo cuối và giải thích

- **Huấn luyện lại.** Ba mô hình được huấn luyện lại trên toàn bộ 3.833 ngày lịch sử, dự báo 548
  ngày, rồi trộn và hiệu chỉnh bằng cấu hình của mục 4.7. Dự báo từng mô hình thành phần được lưu
  trong `outputs/forecast/forecast_components.csv`, khoảng dự báo trong
  `outputs/forecast/forecast_intervals.csv`.
- **Giải thích.** LightGBM chi phối ensemble nên được chọn làm đối tượng giải thích. Đóng góp của
  từng đặc trưng vào từng dự báo được tính bằng TreeSHAP (có sẵn trong LightGBM qua
  `pred_contrib=True`, không cần thư viện ngoài) trên chính 548 ngày dự báo, rồi **gộp theo nhóm
  nghiệp vụ**: hàng chục cột Fourier và khuyến mãi tương quan chặt với nhau nên xếp hạng từng cột
  riêng lẻ kém ổn định, còn tổng theo nhóm thì ổn định và đọc được. Tính cộng tính của SHAP
  (giá trị cơ sở + tổng đóng góp = dự báo) được kiểm tra ngay trong mã.

## 4.10 Tái lập

- Hạt giống ngẫu nhiên cố định (`RANDOM_STATE = 42`); mọi siêu tham số nằm trong
  `config.ModelSettings`.
- Chạy hai lần cho cùng kết quả (có test: `test_final_forecast_is_reproducible`).
- Phần lõi dự báo (đặc trưng, ba mô hình, cách trộn và hiệu chỉnh) giữ nguyên thuật toán của bản mã
  nguồn ban đầu. Khác biệt duy nhất là *dữ liệu dùng để chọn cấu hình ensemble* (mục 4.7), nên tệp
  dự báo mặc định **khác** tệp dự báo gốc (bản gốc không kèm trong kho mã công khai). Để tái lập
  tệp gốc, khớp tới sai số làm tròn của số thực:

  ```powershell
  $env:PYTHONPATH = "src"; python -m retail_forecasting --blend-selection primary_fold forecast
  ```

## 4.11 Thử nghiệm không được giữ lại

Ghi lại cả những gì đã thử mà không hiệu quả, để người sau không lặp lại:

| Thử nghiệm | Lý do thử | Kết quả | Quyết định |
|---|---|---|---|
| Thêm cờ gộp `holiday_any` (bật vào mọi ngày lễ) cho LightGBM | Mỗi cờ ngày lễ riêng lẻ chỉ bật khoảng 10 lần, ít hơn `min_child_samples = 35` nên cây không dùng được; cờ gộp bật khoảng 110 lần | MAE LightGBM thay đổi +0,2% / −0,6% / −0,6% (doanh thu) và +0,4% / **+5,1%** / −0,1% (giá vốn) trên ba fold | Không đưa vào: không cải thiện nhất quán, và làm xấu rõ một fold |
| Chọn cấu hình ensemble chỉ trên fold A | Fold A gần giai đoạn dự báo nhất | Điểm fold A đẹp (MAE doanh thu 567 nghìn) nhưng trên fold B và C ensemble thua LightGBM đơn lẻ ở doanh thu | Chuyển sang chọn trên cả ba fold; giữ cách cũ dưới tên `primary_fold` |

## 4.12 Giới hạn

| Giới hạn | Hệ quả | Cách đọc kết quả |
|---|---|---|
| Chỉ dùng đặc trưng lịch | Mô hình không phản ứng được với cú sốc không có trong lịch (đổi giá, đối thủ, đứt nguồn hàng) | Dự báo là kịch bản "mọi thứ diễn ra như các năm gần đây" |
| Giả định lịch khuyến mãi lặp lại | Nếu năm 2023 bỏ Urban Blowout, dự báo tháng 8/2023 sẽ lệch | Xem dự báo quanh các đợt khuyến mãi là có điều kiện |
| Mức dự báo nhạy với cách chọn cấu hình | Hai cách chọn ở mục 4.7 cho tổng doanh thu 548 ngày chênh nhau khoảng 6% | Khoảng cách đó là thước đo độ bất định về *mức*. Hình dạng mùa vụ thì ổn định: hai chuỗi dự báo theo ngày tương quan 0,999. Nguyên nhân là mô hình mùa vụ–lịch không có xu hướng nên dự báo mức cao hơn hẳn (tổng 2,30 tỷ so với 1,79 tỷ của LightGBM); mỗi 5 điểm trọng số chuyển sang nó nâng tổng dự báo hơn 1% |
| Doanh thu và giá vốn được dự báo độc lập | Biên lợi nhuận gộp suy ra từ hai dự báo rất nhạy: mỗi dự báo lệch mức 3% theo hai hướng ngược nhau là biên gộp dịch hơn 5 điểm phần trăm | Dùng dự báo để lập kế hoạch doanh thu và giá vốn; không dùng biên gộp suy ra làm mục tiêu |
| Ba fold chồng nhau, cùng nằm trong 2021–2022 | Sai số và độ phủ được ước lượng trên một giai đoạn hẹp | Coi các con số đánh giá là ước lượng cho điều kiện "giống 2021–2022" |
| Khoảng dự báo có độ rộng cố định theo phần trăm, kiểm chứng trên horizon 12 tháng | Với phần dự báo xa hơn 12 tháng, độ phủ thực tế chưa được kiểm chứng và có thể thấp hơn danh nghĩa | Coi khoảng dự báo của nửa đầu 2024 là mức bất định tối thiểu |
| Giai đoạn từ 2020 chỉ có 3 năm | Ít dữ liệu để học mức mới | Trọng số mẫu ưu tiên giai đoạn này nhưng không loại bỏ quá khứ |
