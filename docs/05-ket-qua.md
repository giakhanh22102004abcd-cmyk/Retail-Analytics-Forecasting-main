# 5. Kết quả

> Tài liệu 5/6 · Trước: [4. Phương pháp dự báo](04-phuong-phap-du-bao.md) · Tiếp theo: [6. Thiết kế dashboard](06-thiet-ke-dashboard.md)

Mọi con số dưới đây được sinh bởi pipeline và có thể tra lại trong `data/processed/` (phần A) hoặc
`outputs/` (phần B). Chạy lại `python -m retail_forecasting run` sẽ tái tạo chúng.

## Tóm tắt trong năm dòng

1. **Doanh thu gãy một lần vào năm 2019 (−38,6%) rồi đi ngang**; năm 2022 đạt 1,17 tỷ, thấp hơn
   đỉnh 2016 là 44,4%.
2. **Lợi nhuận mỏng vì khuyến mãi**: hàng không khuyến mãi giữ biên gộp khoảng 20%, hàng có
   khuyến mãi trung bình các năm chỉ 1,5%; riêng chương trình Urban Blowout (−50%) bán dưới giá
   vốn, lỗ gộp 230,5 triệu qua năm lần tổ chức.
3. **Doanh nghiệp sống nhờ khách cũ**: khách mua lần đầu giảm từ 24.407 (2013) xuống 1.328 (2022);
   94,2% người mua năm 2022 là khách quay lại.
4. **Lưu lượng web tăng nhưng không thành đơn hàng**: số phiên +62,7% trong khi số đơn trên 100
   phiên giảm từ 1,13 xuống 0,33.
5. **Dự báo 2023: doanh thu khoảng 1,14 tỷ, gần như đi ngang (−2,8%)**. Trên dữ liệu kiểm định,
   mô hình sai ít hơn 17–26% so với cách lấy lại số của cùng ngày năm trước (MAE doanh thu 542–644
   nghìn mỗi ngày, R² 0,73–0,80); khoảng dự báo 80% phủ đúng 77–82% số ngày thực tế.

---

## Phần A — Phân tích kinh doanh

### A.1 Doanh thu và lợi nhuận

| Chỉ số | Giá trị |
|---|---:|
| Doanh thu 2022 | 1,17 tỷ (+12,1% so với 2021) |
| Lợi nhuận gộp 2022 | 149,33 triệu (+46,5%) |
| Biên lợi nhuận gộp 2022 | 12,8% (+3,0 điểm %) |
| Đỉnh doanh thu | 2,10 tỷ (2016) |
| Tăng trưởng kép 2013–2022 | −3,8%/năm |

- **Mô tả.** Doanh thu tăng đến đỉnh 2016, giữ mức cao đến 2018, mất 38,6% trong năm 2019 và ổn
  định quanh mức mới từ đó.
- **Chẩn đoán.** Đây là một cú gãy mức, không phải trượt dần. Biên lợi nhuận gộp lại dao động kiểu
  răng cưa: trung bình 11,2% ở năm lẻ, 15,3% ở năm chẵn — trùng với lịch các chương trình giảm giá
  sâu chỉ tổ chức vào năm lẻ (mục A.4).
- **Đề xuất.** Doanh thu đã ngừng rơi nhưng lợi nhuận còn mỏng và thất thường; ưu tiên biên lợi
  nhuận trước doanh số.

### A.2 Khách hàng

| Chỉ số | Giá trị |
|---|---:|
| Khách đã đăng ký | 121.930 |
| Chưa từng mua | 27,7% |
| Đang hoạt động (Champions, Loyal, New, Potential) | 39,9% (48.684 khách) |
| Rủi ro rời bỏ (At Risk + Lost) | 28,9% |
| Khách mua từ hai lần trở lên | 74,3% số người mua |
| Giá trị vòng đời trung bình của người mua | 161,5 nghìn |

- **Mô tả.** Nhóm Champions chiếm 20,1% số khách nhưng tạo ra 64,1% doanh thu luỹ kế.
- **Chẩn đoán.** Nguồn khách mới cạn dần: 24.407 khách mua lần đầu năm 2013, chỉ còn 1.328 năm 2022.
  Tỷ lệ quay lại sau một tháng cũng yếu dần theo thế hệ: 9,7% với khách bắt đầu mua năm 2012, 0,9%
  với khách bắt đầu năm 2021.
- **Đề xuất.** Bảo vệ nhóm Champions là bảo vệ gần hai phần ba doanh thu; song song, phải mở lại
  nguồn khách mới vì tập khách cũ chỉ có thể co lại theo thời gian.

### A.3 Sản phẩm

| Chỉ số | Giá trị |
|---|---:|
| SKU có phát sinh doanh số | 1.598 / 2.412 |
| SKU lỗ gộp luỹ kế | 359 (22,5% số SKU đã bán) |
| Tỷ trọng doanh thu của Streetwear | 79,9% |
| Tỷ lệ trả hàng (theo số lượng) | 3,4% |
| Điểm đánh giá trung bình | 3,94 / 5 (13,1% đánh giá từ 2 sao trở xuống) |

- **Mô tả.** Doanh thu phụ thuộc gần như hoàn toàn vào một danh mục. Biên gộp theo danh mục dao
  động từ khoảng 11,7% (Casual) đến 19,1% (GenZ).
- **Chẩn đoán.** Lý do trả hàng lớn nhất là sai kích cỡ (35% số lần trả). Tỷ lệ trả hàng theo danh
  mục × kích cỡ chỉ dao động 3,09–3,77%, nên không có "điểm nóng" nào để quy trách nhiệm cho một
  dòng hàng cụ thể.
- **Đề xuất.** Rà soát 359 SKU đang lỗ (định giá lại hoặc ngừng bán); cải thiện bảng kích cỡ là
  cách trực tiếp nhất để giảm trả hàng.

### A.4 Marketing

| Chỉ số | Giá trị |
|---|---:|
| Tổng số đơn | 646.945 |
| Đơn có khuyến mãi | 38,4% |
| Giá bán thấp hơn giá niêm yết (đơn có khuyến mãi) | 18,8% |
| Số tiền thực trả thấp hơn giá niêm yết (đơn có khuyến mãi) | 30,0% |
| Giá trị đơn trung bình | 24,2 nghìn (có khuyến mãi 18,9 nghìn · không khuyến mãi 27,6 nghìn) |

Biên lợi nhuận gộp theo chương trình khuyến mãi (gộp mọi lần tổ chức):

| Chương trình | Mức giảm | Biên gộp | Thực trả so với niêm yết | Biên trên tiền thực thu |
|---|---:|---:|---:|---:|
| Fall Launch | −10% | 10,8% | −19,0% | 0,9% |
| Spring Sale | −12% | 9,1% | −22,6% | −3,3% |
| Rural Special (năm lẻ) | −15% | 7,6% | −27,8% | −8,8% |
| Mid-Year Sale | −18% | 2,3% | −32,8% | −19,2% |
| Year-End Sale | −20% | 0,4% | −36,0% | −24,5% |
| Urban Blowout (năm lẻ) | −50% | **−61,2%** | −50,6% | −63,3% |

Cột *Biên gộp* tính trên doanh thu ghi nhận — định nghĩa của `sales.csv` và của mọi con số lợi nhuận
trong báo cáo. Hai cột cuối tính tới việc khuyến mãi được ghi ở hai nơi trong dữ liệu (xem
[2. Dữ liệu](02-du-lieu.md), mục 2.3): trên tiền thực thu, chỉ một trong sáu chương trình còn biên
dương.

- **Chẩn đoán.** Khuyến mãi là nguyên nhân của biên lợi nhuận răng cưa: hàng bán không khuyến mãi
  giữ biên gộp quanh 19,9% mỗi năm, hàng bán có khuyến mãi trung bình chỉ 1,5% và âm ở các năm lẻ.
  Giảm càng sâu, biên càng mỏng, và Urban Blowout bán dưới giá vốn. Đơn có khuyến mãi cũng có giá
  trị thấp hơn chứ không cao hơn. Trong khi đó số phiên truy cập web tăng 62,7% (2013 → 2022) nhưng số đơn trên 100 phiên giảm
  71,2% (1,13 → 0,33): lưu lượng tăng không mang theo người mua.
- **Điều dữ liệu không cho phép kết luận.** Giá trị đơn trung bình của sáu kênh đặt hàng chỉ lệch
  nhau ±0,38%, nên không thể xếp hạng kênh theo chất lượng đơn hàng.
- **Đề xuất.** Dừng hoặc thiết kế lại Urban Blowout; đặt sàn biên lợi nhuận cho Year-End và
  Mid-Year; đo hiệu quả lưu lượng web bằng đơn hàng thay vì số phiên.

### A.5 Vận hành

| Chỉ số | Giá trị |
|---|---:|
| Số lần giao hàng | 566.067 |
| Thời gian xử lý · giao · tổng | 1,5 · 4,5 · 6,0 ngày |
| Giao từ 6 ngày trở lên | 33,3% |
| Lượt kiểm kê có ngày hết hàng | 67,3% |
| Lượt kiểm kê bị gắn cờ tồn dư | 76,3% |
| Cả hai cùng lúc | 50,6% |
| Tỷ lệ đáp ứng đơn (fill rate) | 96,1% |

- **Mô tả.** Giao hàng ổn định: thời gian giao phân bố đều trong 2–7 ngày và giống nhau giữa các
  vùng.
- **Chẩn đoán.** Vấn đề nằm ở tồn kho: số ngày tồn kho trung vị tăng từ 96 (2012) lên 330 (2022)
  trong khi tỷ lệ bán hết giảm từ 23,7% xuống 13,7%. Hàng nằm kho ngày càng lâu nhưng hơn nửa số
  lượt kiểm kê vẫn có ngày hết hàng — dấu hiệu nhập sai cơ cấu (thừa mã bán chậm, thiếu mã bán
  chạy) chứ không phải thiếu hàng nói chung.
- **Đề xuất.** Phân bổ lại hàng theo tốc độ bán của từng SKU; dùng dự báo theo mùa (phần B) để lên
  kế hoạch nhập hàng trước mùa cao điểm tháng 4–6.

---

## Phần B — Dự báo

Cách đánh giá được mô tả ở [4. Phương pháp dự báo](04-phuong-phap-du-bao.md), mục 4.6–4.8. Hai điều
cần nhớ khi đọc các bảng dưới: **baseline** là cách dự báo "cùng ngày năm trước", và điểm của
**ensemble** trên mỗi fold dùng trọng số chọn từ hai fold còn lại, nên không fold nào tự chấm điểm
cho mình.

### B.1 Sai số kiểm định

MAE mỗi ngày (thấp hơn là tốt hơn; in đậm là tốt nhất của mỗi dòng):

**Doanh thu**

| Fold | Baseline | Ridge | LightGBM | Mùa vụ–lịch | Ensemble | Ensemble so với baseline |
|---|---:|---:|---:|---:|---:|---:|
| A — năm 2022 | 837.704 | 706.847 | 689.127 | 1.329.657 | **643.700** | −23,2% |
| B — năm 2021 | 704.202 | 584.597 | **522.052** | 1.493.904 | 542.232 | −23,0% |
| C — 07/2021–06/2022 | 799.740 | 635.216 | 617.544 | 1.290.413 | **604.593** | −24,4% |

**Giá vốn**

| Fold | Baseline | Ridge | LightGBM | Mùa vụ–lịch | Ensemble | Ensemble so với baseline |
|---|---:|---:|---:|---:|---:|---:|
| A — năm 2022 | 701.958 | 648.856 | 560.329 | 1.033.404 | **520.364** | −25,9% |
| B — năm 2021 | 543.122 | 513.163 | 480.216 | 1.270.367 | **445.012** | −18,1% |
| C — 07/2021–06/2022 | 638.874 | 596.174 | 549.593 | 1.064.669 | **528.408** | −17,3% |

Ba thước đo của ensemble, đặt cạnh R² của baseline:

| Fold | Biến | MAE | RMSE | R² | R² của baseline |
|---|---|---:|---:|---:|---:|
| A | Doanh thu | 643.700 | 875.534 | 0,726 | 0,518 |
| A | Giá vốn | 520.364 | 697.611 | 0,771 | 0,566 |
| B | Doanh thu | 542.232 | 729.032 | 0,803 | 0,620 |
| B | Giá vốn | 445.012 | 612.008 | 0,818 | 0,716 |
| C | Doanh thu | 604.593 | 807.335 | 0,767 | 0,541 |
| C | Giá vốn | 528.408 | 697.689 | 0,779 | 0,638 |

### B.2 Cấu hình ensemble

| Dùng để | Chọn trên fold | Biến | Ridge | LightGBM | Mùa vụ–lịch | Hệ số hiệu chỉnh |
|---|---|---|---:|---:|---:|---:|
| Chấm fold A | B + C | Doanh thu | 0,30 | 0,65 | 0,05 | 1,002 |
| Chấm fold A | B + C | Giá vốn | 0,00 | 0,85 | 0,15 | 0,993 |
| Chấm fold B | A + C | Doanh thu | 0,05 | 0,75 | 0,20 | 0,991 |
| Chấm fold B | A + C | Giá vốn | 0,00 | 0,80 | 0,20 | 1,003 |
| Chấm fold C | A + B | Doanh thu | 0,00 | 0,85 | 0,15 | 0,993 |
| Chấm fold C | A + B | Giá vốn | 0,00 | 0,85 | 0,15 | 1,017 |
| **Dự báo cuối** | A + B + C | Doanh thu | 0,15 | 0,75 | 0,10 | 1,007 |
| **Dự báo cuối** | A + B + C | Giá vốn | 0,00 | 0,85 | 0,15 | 1,012 |

- LightGBM luôn giữ 65–85% trọng số: nó là xương sống của ensemble.
- Trọng số của hai mô hình còn lại **đổi theo fold** (với doanh thu, Ridge từ 0 đến 0,30). Dữ liệu
  không đủ để xác định chắc chắn phần của các mô hình phụ; đó là lý do cấu hình cuối được chọn trên
  cả ba fold thay vì một fold.
- Hệ số hiệu chỉnh nằm trong khoảng ±2% quanh 1: khi gộp các fold, hỗn hợp không lệch mức một cách
  có hệ thống.

### B.3 Đọc kết quả một cách trung thực

- **Mô hình thắng baseline rõ ràng và nhất quán.** MAE của ensemble thấp hơn baseline 23,0–24,4% ở
  doanh thu và 17,3–25,9% ở giá vốn, trên cả ba fold; R² 0,73–0,82 so với 0,52–0,72 của baseline.
- **Lợi ích của việc trộn là có thật nhưng nhỏ.** So với LightGBM đơn lẻ, ensemble tốt hơn trên cả
  ba fold ở giá vốn (trung bình 498 nghìn so với 530 nghìn, thấp hơn 6,1%), còn ở doanh thu chỉ thắng
  hai trên ba fold (597 nghìn so với 610 nghìn, thấp hơn 2,1%) và thua ở fold B.
- **Mô hình giỏi về hình dạng, yếu về mức.** Phần thắng baseline đến từ việc xếp đúng ngày cao, ngày
  thấp trong năm. Về *tổng cả năm* thì không: doanh thu năm 2022 thực tế tăng 12,1%, và ensemble
  huấn luyện đến hết 2021 dự báo tổng năm thấp hơn thực tế 12,3% — không tốt hơn baseline (thấp hơn
  10,8%). Ở fold B và C, tổng dự báo lệch +4,3% và +1,5%. Một mô hình chỉ dùng lịch không thể biết
  trước năm tới là năm phục hồi hay năm suy giảm.
- **Sai số theo tháng.** Cộng dự báo theo tháng, sai số tuyệt đối trung bình của ensemble là 10,2%
  ở doanh thu và 7,4% ở giá vốn (baseline: 13,6% và 9,1%).
- **Mức sai số tương đối theo ngày.** MAE bằng khoảng 19,7% doanh thu trung bình ngày (18,3% với giá
  vốn): đủ để lập kế hoạch theo tuần và tháng, chưa đủ để điều hành theo từng ngày.
- **Ba fold không độc lập.** Fold C trùng một phần với A và B; mọi con số ở đây mô tả giai đoạn
  2021–2022.

### B.4 Khoảng dự báo và độ phủ

Độ rộng của khoảng, tính theo phần trăm quanh dự báo điểm:

| Biến | Khoảng 80% | Khoảng 95% |
|---|---|---|
| Doanh thu | −28,7% đến +35,9% | −42,5% đến +66,8% |
| Giá vốn | −27,8% đến +33,6% | −42,2% đến +67,6% |

Ví dụ: một ngày được dự báo 3,35 triệu doanh thu (mức trung bình của giai đoạn dự báo) có khoảng
80% từ 2,39 đến 4,55 triệu. Tính theo phần trăm, khoảng rộng hơn về phía trên vì sai số có tính
nhân (mô hình học trên thang log): cận trên bằng dự báo nhân 1,36, cận dưới bằng dự báo chia 1,40 —
gần đối xứng trên thang log.

Độ phủ đo trên fold giữ lại (cấu hình ensemble và phân vị chỉ lấy từ hai fold còn lại):

| Fold giữ lại | Biến | Khoảng 80% phủ | Khoảng 95% phủ |
|---|---|---:|---:|
| A | Doanh thu | 77,0% | 94,2% |
| A | Giá vốn | 79,7% | 93,4% |
| B | Doanh thu | 79,5% | 95,6% |
| B | Giá vốn | 81,6% | 97,0% |
| C | Doanh thu | 77,5% | 91,0% |
| C | Giá vốn | 79,2% | 94,0% |

Độ phủ đo được nằm sát mức danh nghĩa (77–82% cho mức 80%, 91–97% cho mức 95%), hơi thiếu ở doanh
thu. Giới hạn: mỗi fold dài 12 tháng, nên với sáu tháng cuối của giai đoạn dự báo độ phủ chưa được
kiểm chứng.

### B.5 Dự báo 548 ngày

| Chỉ số | Giá trị |
|---|---:|
| Tổng doanh thu dự báo (01/01/2023 – 01/07/2024) | 1,84 tỷ |
| Tổng giá vốn dự báo | 1,65 tỷ |
| Doanh thu năm 2023 | 1,14 tỷ (−2,8% so với 2022) |
| Giá vốn năm 2023 | 1,04 tỷ (+2,3%) |
| Tháng cao điểm / thấp điểm (doanh thu bình quân ngày) | 4/2024 / 12/2023, chênh 2,8 lần |

- **Về mức: đọc là "đi ngang", không phải "giảm 2,8%".** Cách chọn cấu hình ensemble của phiên bản
  đầu (chỉ trên fold A) cho doanh thu 2023 là 1,21 tỷ (+3,6%) và tổng 548 ngày là 1,95 tỷ — cao hơn
  6%. Cộng với sai số tổng năm đã thấy ở mục B.3, kết luận vững nhất là doanh thu 2023 nằm quanh
  mức của 2022, trong khoảng vài phần trăm lên hoặc xuống.
- **Về biên lợi nhuận gộp.** Hai dự báo cho biên gộp suy ra 8,2% trong năm 2023 (2022: 12,8%; năm lẻ
  gần nhất, 2021: 9,8%). Con số này là hiệu của hai dự báo độc lập nên rất nhạy với sai số mức và
  chỉ nên xem là định hướng: năm lẻ, có Urban Blowout, biên gộp thấp hơn năm chẵn.
- **Tháng 8/2023.** Mô hình dự báo biên gộp **âm (−23,4%)** trong tháng diễn ra Urban Blowout theo
  lịch năm lẻ. Đây là hệ quả trực tiếp của giả định lịch khuyến mãi lặp lại, đồng thời là con số
  định lượng cho đề xuất ở mục A.4: nếu chương trình này bị dừng, tháng 8/2023 sẽ khác hẳn dự báo.

### B.6 Mô hình dựa vào đâu

Tỷ trọng đóng góp SHAP của LightGBM trên 548 ngày dự báo:

| Nhóm đặc trưng | Doanh thu | Giá vốn |
|---|---:|---:|
| Mùa vụ năm | 33,0% | 33,7% |
| Xu hướng và giai đoạn | 26,6% | 25,8% |
| Vị trí trong tháng | 20,3% | 22,6% |
| Lịch cơ bản | 8,4% | 9,5% |
| Chu kỳ tuần | 5,9% | 6,2% |
| Khuyến mãi | 4,3% | 1,2% |
| Tết Âm lịch | 1,2% | 0,8% |
| Năm chẵn/lẻ | 0,2% | 0,1% |
| Ngày lễ | 0,0% | 0,0% |

Ba nhóm đầu chiếm khoảng 80%: dự báo chủ yếu là *mức của giai đoạn hiện tại × hình dạng mùa vụ ×
vị trí trong tháng*. Khuyến mãi ảnh hưởng tới doanh thu nhiều hơn giá vốn (4,3% so với 1,2%), khớp
với việc khuyến mãi làm thay đổi giá bán chứ không thay đổi giá vốn đơn vị.

Nhóm ngày lễ đóng góp đúng bằng 0, và đây là hệ quả của cấu hình chứ không phải phát hiện về hành
vi mua sắm: mỗi cờ ngày lễ chỉ bật 10–11 lần trong toàn bộ lịch sử, ít hơn số mẫu tối thiểu của
một lá (`min_child_samples = 35`), nên LightGBM không thể tách nhánh theo các cờ này. Hiệu ứng
ngày lễ, nếu có, chỉ được bắt gián tiếp qua các đặc trưng mùa vụ năm. Hai mô hình tuyến tính vẫn
dùng được các cờ này.

---

## Phần C — Ứng dụng: năm tới làm gì trước

Hai phân tích trả lời câu hỏi doanh nghiệp làm được ngay, mỗi phân tích có phép thử ngoài mẫu: chọn
bằng dữ liệu đến hết năm trước, chấm bằng số thực tế của năm sau. Mã nguồn:
`src/retail_forecasting/analytics/customer_value.py` và `assortment.py`; bảng kết quả trong
`data/processed/` (`customer_priority_*`, `product_*`).

### C.1 Khách ưu tiên

Điểm của mỗi khách = hạng phần trăm của độ gần đây + số lần mua + tổng chi (Fader, Hardie & Lee,
2005, *Journal of Marketing Research* 42(4)), chia 10 nhóm bằng nhau. Bỏ đơn huỷ; nhiều đơn cùng
ngày của một khách tính là một lần mua.

| Năm thử | Khách cũ | 10% đầu bảng | 30% đầu bảng | Chỉ theo lần mua gần nhất (10%) | BG/NBD (10%) | Mua lại nhóm 1 / nhóm 10 |
|---|---:|---:|---:|---:|---:|---|
| 2016 | 67.070 | 30,1% | 61,5% | 19,7% | 30,7% | 89,4% / 23,5% |
| 2017 | 73.476 | 30,6% | 63,1% | 20,1% | 31,8% | 87,6% / 18,1% |
| 2018 | 78.264 | 31,6% | 65,2% | 20,3% | 32,8% | 85,5% / 15,1% |
| 2019 | 81.988 | 31,8% | 65,8% | 20,6% | 33,2% | 69,6% / 8,6% |
| 2020 | 83.896 | 32,7% | 66,2% | 21,5% | 33,2% | 64,4% / 6,6% |
| 2021 | 85.422 | 33,3% | 68,2% | 21,0% | 33,1% | 64,2% / 5,8% |
| 2022 | 86.795 | 34,1% | 68,3% | 21,6% | 33,9% | 64,8% / 5,9% |

Chọn ngẫu nhiên 10% khách thì được 10% doanh thu; xếp hạng RFM được gấp 3,0–3,4 lần, ổn định cả ở năm
gãy 2019. Khách cũ tạo 90,1–95,8% doanh thu mỗi năm, nên danh sách này phủ gần hết doanh thu.

**Vì sao dùng RFM thay vì BG/NBD.** Mô hình BG/NBD kèm Gamma–Gamma (Fader, Hardie & Lee, 2005,
*Marketing Science* 24(2); Fader & Hardie, 2013) xếp hạng tốt ngang RFM (30,7–33,9% so với 30,1–34,1%)
nhưng tổng doanh thu dự kiến lệch xa hơn: −7,3% (2016), +6,9%, +9,1%, +74,2% (2019), +60,1%,
+39,9%, +15,8% (2022). Mô hình giả định khách không quay lại sau khi rời bỏ và mức mua ổn định, điều
không còn đúng sau cú gãy 2019.

**Số dự kiến theo nhóm.** Mỗi nhóm lấy tỷ lệ mua lại và doanh thu mỗi khách của chính nhóm đó trong
năm vừa qua. Thử quy tắc này năm trước dự báo năm sau, tổng doanh thu lệch +18,6% (2017), +8,0%,
+69,0% (2019), +10,1%, +2,5%, −10,0% (2022). Kế hoạch 2023: 22.002 khách mua lại, 984,08 triệu; nhóm
1–3 (30% khách) chiếm 68,3% số đó.

Trên tệp đơn hàng ngắn, số dự kiến dễ cao hơn thực tế: với dữ liệu mẫu tự sinh 3 năm của công cụ
*Xếp hạng khách*, thử lại năm trước lệch +44,3% (cùng con số khi tính bằng `customer_value.py`), vì
lượng khách cũ đã ngừng mua tăng dần theo thời gian mà tệp ngắn chưa phản ánh. Công cụ vì vậy luôn
hiện kết quả thử lại này và cảnh báo khi lệch quá 15%.

### C.2 Mã hàng ưu tiên

ABC theo doanh thu năm (A: các mã đầu bảng cộng đủ 80%, B tới 95%); nhịp bán theo tuần với ngưỡng
ADI 1,32 và CV² 0,49 (Syntetos, Boylan & Croston, 2005). Teunter, Babai & Syntetos (2010) cho thấy
đặt một mức phục vụ chung cho cả nhóm ABC không tối ưu chi phí, nên ở đây ABC chỉ dùng để chọn chỗ
chú ý trước.

| Năm chọn → năm thử | Mã có bán | Mã nhóm A | Phần doanh thu năm sau | Vẫn là A năm sau |
|---|---:|---:|---:|---:|
| 2013 → 2014 | 639 | 165 (25,8%) | 67,7% | 61,2% |
| 2014 → 2015 | 666 | 147 (22,1%) | 71,1% | 78,2% |
| 2015 → 2016 | 686 | 147 (21,4%) | 66,6% | 80,3% |
| 2016 → 2017 | 704 | 153 (21,7%) | 69,7% | 72,5% |
| 2017 → 2018 | 714 | 149 (20,9%) | 70,3% | 77,2% |
| 2018 → 2019 | 736 | 162 (22,0%) | 71,3% | 64,2% |
| 2019 → 2020 | 750 | 145 (19,3%) | 74,3% | 76,6% |
| 2020 → 2021 | 790 | 141 (17,8%) | 68,3% | 70,2% |
| 2021 → 2022 | 787 | 150 (19,1%) | 75,0% | 66,0% |

Năm 2022: 131 mã nhóm A (18,0% số mã có bán) tạo 80,0% doanh thu. Mỗi mã nhóm A hết hàng trung bình
13,2 ngày trong năm, nhóm B 10,8 ngày, nhóm C 4,7 ngày: chỗ hụt hàng rơi đúng vào nhóm tạo nhiều doanh
thu nhất. Lấy trung bình tháng năm 2021 làm dự báo cho từng tháng năm 2022, sai số tuyệt đối có trọng
số (WAPE) là 50,7% với 25 mã bán đều, 86,6% với mã dao động mạnh, 94,7% với mã ngắt quãng và 89,4% với
mã ngắt quãng, dao động mạnh: phần lớn mã (536/787) bán ngắt quãng và cần cách dự báo riêng.

### C.3 Giới hạn

- Hai phép thử đo khả năng **chọn đúng chỗ** (khách sẽ mua, mã sẽ bán), chưa đo hiệu quả của hành
  động: chăm sóc nhóm 1 có làm họ mua nhiều hơn không cần thử nghiệm có nhóm đối chứng.
- Số ngày hết hàng lấy từ bảng kiểm kê cuối tháng (mỗi mã một lần mỗi tháng), không phải tồn kho
  hằng ngày.
- Khuyến mãi không được phân tích nhân quả: các chương trình lặp lại đúng cùng cửa sổ lịch mỗi năm nên
  không có nhóm so sánh sạch.

---

## Giới hạn của phân tích

- **Tương quan, không phải nhân quả.** Biên lợi nhuận thấp ở dòng hàng có khuyến mãi là quan sát;
  dữ liệu không cho biết doanh số sẽ ra sao nếu không khuyến mãi.
- **Một số chiều của dữ liệu gần như đồng nhất** (kênh đặt hàng, vùng giao hàng, tỷ lệ trả hàng);
  báo cáo không rút kết luận từ các chiều này (xem [2. Dữ liệu](02-du-lieu.md), mục 2.5).
- **Doanh thu là doanh thu gộp** theo ngày đặt hàng, chưa trừ đơn huỷ và trả hàng.
- **Dự báo dựa trên giả định** lịch khuyến mãi và mức kinh doanh của giai đoạn từ 2020 tiếp tục;
  khoảng dự báo mới chỉ được kiểm chứng trên horizon 12 tháng (xem
  [4. Phương pháp dự báo](04-phuong-phap-du-bao.md), mục 4.12).
