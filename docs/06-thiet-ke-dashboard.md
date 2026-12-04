# 6. Thiết kế dashboard

> Tài liệu 6/6 · Trước: [5. Kết quả](05-ket-qua.md) · Về [README](../README.md)

Dashboard (`web/index.html`) được thiết kế dựa trên các tài liệu hướng dẫn công khai về thiết kế
dashboard, trực quan hoá dữ liệu và khả năng tiếp cận web. Tài liệu này ghi lại **bảy nguyên tắc**
rút ra từ các nguồn đó, cách từng nguyên tắc được áp dụng, và các kiểm tra đã thực hiện.

Danh sách nguyên tắc và nguồn được khai báo một lần trong
`src/retail_forecasting/reporting/references.py`; trang *Phương pháp* của dashboard hiển thị đúng
danh sách này.

## 6.1 Cấu trúc trang

Bảy trang, mỗi trang trả lời một câu hỏi. Sáu trang đầu dùng chung một khung từ trên xuống; trang
*Phương pháp* trình bày quy trình, dữ liệu, mô hình và tài liệu tham khảo theo bố cục riêng.

```text
┌──────────────────────────────────────────────────────────────┐
│ Tiêu đề trang + câu hỏi trang trả lời                        │
│ [Bộ lọc — chỉ ở trang Dự báo, một hàng, ngay trên nội dung]  │
├───────────────┬───────────────┬───────────────┬──────────────┤
│ KPI 1         │ KPI 2         │ KPI 3         │ KPI 4        │  ← đọc trong 5 giây
├───────────────┴───────────────┴───────────────┴──────────────┤
│ Biểu đồ trọn chiều ngang (chuỗi dài, heatmap nhiều cột)      │  ← khi cần nhiều chỗ
├───────────────────────────────┬──────────────────────────────┤
│ Biểu đồ                       │ Biểu đồ                      │  ← lưới hai cột
├───────────────────────────────┴──────────────────────────────┤
│ Nhận định: Mô tả · Chẩn đoán · Dự báo · Đề xuất              │  ← kết luận
└──────────────────────────────────────────────────────────────┘
```

Mỗi trang có 4–6 biểu đồ, xếp theo câu chuyện của trang. Biểu đồ cần nhiều chỗ chiếm trọn chiều
ngang: chuỗi thời gian dài, heatmap nhiều cột, và hai biểu đồ cột ngang khép lại câu chuyện của
trang (10 sản phẩm lãi nhất và 10 sản phẩm lỗ nhất, kèm nhãn giá trị; các nhóm đặc trưng mà mô hình
dựa vào). Đây là lựa chọn cho từng biểu đồ (thuộc tính `wide` trong `web/assets/js/pages.js`), không
phải quy tắc tự động theo độ dài nhãn. Còn lại xếp lưới hai cột:
trang Tổng quan mở đầu bằng doanh thu và giá vốn theo tháng; trang Dự báo mở đầu bằng ba biểu đồ
đường và kết thúc bằng biểu đồ cột ngang về các nhóm đặc trưng mà mô hình dựa vào; trang Khách hàng
và Sản phẩm đặt biểu đồ rộng ở giữa hoặc cuối; trang Marketing và Vận hành chỉ dùng lưới hai cột.

| Trang | Câu hỏi |
|---|---|
| Tổng quan | Mười năm kinh doanh ra sao, lợi nhuận có bền vững? |
| Khách hàng | Ai là khách hàng giá trị, ai đang rời đi? |
| Sản phẩm | Bán gì hiệu quả, vì sao hàng bị trả? |
| Marketing | Khuyến mãi có đáng không, kênh nào hiệu quả? |
| Vận hành | Giao hàng và tồn kho có vấn đề gì? |
| Dự báo | Doanh thu và giá vốn 18 tháng tới sẽ ra sao? |
| Phương pháp | Dashboard này được xây dựng như thế nào? (pipeline, nguồn dữ liệu, nguyên tắc thiết kế và tài liệu tham khảo) |

## 6.2 Bảy nguyên tắc và cách áp dụng

### 1. Mỗi trang trả lời một câu hỏi kinh doanh

**Áp dụng.** Bảy trang, mỗi trang mở đầu bằng câu hỏi nó trả lời; sáu trang đầu đọc từ trên
xuống theo thứ tự KPI → biểu đồ → nhận định. Người đọc nắm ý chính trong vài giây trước khi xem chi
tiết.

**Nguồn.**
[TechTarget — 10 dashboard design principles and best practices](https://www.techtarget.com/data-technologies/tip/10-dashboard-design-principles-and-best-practices) ·
[IBM Cognos — Checklist for effective dashboard design](https://public.dhe.ibm.com/software/data/sw-library/cognos/mobile/C11/book/Checklist_for_effective_dashboard_design.pdf)

### 2. Phân cấp thị giác: quan trọng nhất ở trên cùng, bên trái

**Áp dụng.** Hàng KPI đặt ngay dưới tiêu đề trang, trước mọi biểu đồ; biểu đồ xếp lưới hai cột,
biểu đồ cần nhiều chỗ (chuỗi thời gian dài, heatmap nhiều cột) chiếm trọn chiều ngang. Số lượng
biểu đồ mỗi trang được giới hạn (4–6) để tránh quá tải.

**Nguồn.**
[IBM Carbon Design System — Dashboards](https://www.carbondesignsystem.com/building-blocks/data-visualization/dashboards) ·
[Elastic UI — Dashboard good practices](https://eui.elastic.co/docs/dataviz/dashboard-good-practices/) ·
[ArcGIS Dashboards (Esri) — Author effective dashboards](https://www.fairfaxcounty.gov/euclid/help/en/dashboards/10.9.1/reference/author-effective-dashboards.htm) ·
[InfluxData — 5 dashboard design best practices](https://www.influxdata.com/blog/5-dashboard-design-best-practices/) ·
[Domo — Dashboard design examples and best practices](https://www.domo.com/learn/article/dashboard-design-examples-best-practices)

### 3. Chọn dạng biểu đồ theo quan hệ dữ liệu

**Áp dụng.** Thay đổi theo thời gian → đường; xếp hạng → cột ngang đã sắp xếp; phần trong tổng thể
→ cột chồng 100%; ma trận hai chiều → heatmap. Không dùng biểu đồ tròn và không dùng hai trục
tung: hai thước đo khác thang được tách thành hai biểu đồ.

| Quan hệ cần thể hiện | Dạng biểu đồ | Ví dụ trong dashboard |
|---|---|---|
| Thay đổi theo thời gian | Đường | Doanh thu và giá vốn theo tháng |
| So sánh giữa các nhóm | Cột nhóm | MAE của bốn mô hình trên ba fold |
| Xếp hạng | Cột ngang đã sắp xếp | Biên lợi nhuận theo chương trình khuyến mãi |
| Phần trong tổng thể qua thời gian | Cột chồng 100% | Cơ cấu doanh thu theo danh mục |
| Hai chiều phân loại × một độ lớn | Heatmap | Tỷ lệ trả hàng theo danh mục × kích cỡ |
| Một con số quan trọng | Thẻ KPI | Doanh thu năm gần nhất |

**Nguồn.**
[Financial Times — Visual Vocabulary](https://github.com/Financial-Times/chart-doctor/blob/main/visual-vocabulary/README.md) ·
[data.europa.eu — Data visualisation guide: Visual vocabulary](https://data.europa.eu/apps/data-visualisation-guide/visual-vocabulary) ·
[Royal Statistical Society — Best practices for data visualisation: Choosing a chart](https://royal-statistical-society.github.io/datavisguide/docs/choosing.html) ·
[IBM Carbon Design System — Simple charts](https://www.carbondesignsystem.com/building-blocks/data-visualization/simple-charts)

### 4. Màu sắc có nhiệm vụ, không dùng để trang trí

**Áp dụng.** Bốn vai trò tách bạch: màu phân loại (thứ tự cố định theo chuỗi dữ liệu), thang tuần
tự một sắc độ cho độ lớn, thang phân kỳ xanh–đỏ cho giá trị âm/dương, và màu trạng thái luôn kèm ký
hiệu + chữ. Chi tiết ở mục 6.3.

**Nguồn.**
[IBM Carbon Design System — Color palettes](https://www.carbondesignsystem.com/building-blocks/data-visualization/color-palettes) ·
[Material Design — Data visualization](https://material.io/design/communication/data-visualization.html)

### 5. Khả năng tiếp cận (accessibility)

**Áp dụng.** Chữ của giao diện và chữ in trong ô màu đạt tương phản tối thiểu 4,5:1. Màu chuỗi dữ
liệu đạt ít nhất 4,7:1 so với nền thẻ ở giao diện tối; ở giao diện sáng, cam, xanh ngọc, vàng và
hồng chỉ đạt 2,0–2,9:1, dưới mức 3:1 dành cho thành phần đồ hoạ, nên màu không bao giờ là kênh duy
nhất: luôn có chú giải, nhãn trực tiếp hoặc ký hiệu, và mỗi biểu đồ có bảng số liệu tương đương.
Điều hướng được bằng bàn phím. Chi tiết ở mục 6.4.

**Nguồn.**
[W3C — WCAG 2.2, Understanding SC 1.4.3: Contrast (Minimum)](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) ·
[W3C — WCAG 2.2, Understanding SC 1.4.11: Non-text Contrast](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast) ·
[WebAIM — Contrast and Color Accessibility](https://webaim.org/articles/contrast/) ·
[Material Design — Data visualization accessibility](https://m2.material.io/blog/data-visualization-accessibility)

### 6. Giải phẫu biểu đồ nhất quán

**Áp dụng.** Mọi biểu đồ có cùng cấu trúc: tiêu đề nêu nội dung, phụ đề nêu đơn vị, chú giải phía
trên, lưới mảnh, trục gọn, tooltip khi rê chuột. Nét mảnh, không hiệu ứng 3D, không gắn số lên mọi
điểm dữ liệu.

**Nguồn.**
[IBM Carbon Design System — Chart anatomy](https://www.carbondesignsystem.com/building-blocks/data-visualization/chart-anatomy) ·
[IBM Design Language — Data visualization: Basics](https://www.ibm.com/design/language/data-visualization/design/basics/) ·
[Google Design — Six Principles for Designing Any Chart](https://medium.com/google-design/redefining-data-visualization-at-google-9bdcf2e447c6)

### 7. Bố cục đáp ứng (responsive)

**Áp dụng.** Lưới CSS co giãn: hai cột trên màn hình rộng, một cột trên điện thoại; biểu đồ vẽ lại
theo chiều rộng thực tế; khi khung hẹp hơn lúc vẽ (ví dụ khi in) thì cả biểu đồ thu nhỏ theo
`viewBox` thay vì bị cắt mép; thanh điều hướng cuộn ngang khi hẹp. Giao diện sáng/tối theo thiết
lập hệ thống và có nút chuyển.

**Nguồn.**
[web.dev (Google) — Responsive web design basics](https://web.dev/articles/responsive-web-design-basics) ·
[web.dev (Google) — Learn Responsive Design](https://web.dev/learn/design/intro)

## 6.3 Hệ màu

| Vai trò | Dùng khi | Quy tắc |
|---|---|---|
| Phân loại | Phân biệt các chuỗi (doanh thu / giá vốn, bốn mô hình, bốn danh mục) | Thứ tự cố định, gắn với chuỗi dữ liệu chứ không với thứ hạng (**màu đi theo thực thể**): danh mục và kênh lấy màu theo thứ tự khai báo cố định, nên đổi bộ lọc không làm đổi màu của chuỗi nào; trên trang Dự báo mỗi mô hình giữ một màu ở mọi biểu đồ (ensemble mang màu 2, cùng màu cam với đường dự báo) |
| Tuần tự | Độ lớn trên heatmap | Một sắc xanh, nhạt → đậm |
| Phân kỳ | Giá trị có dấu (biên lợi nhuận âm/dương) | Xanh cho dương, đỏ cho âm |
| Chữ | Mọi nhãn, số, chú giải | Luôn dùng màu mực của giao diện, không bao giờ dùng màu của chuỗi dữ liệu |
| Mốc so sánh | Baseline "cùng ngày năm trước" trên biểu đồ sai số | Màu xám trung tính của giao diện, không lấy một màu trong bảng phân loại: baseline là mốc để so, không phải một phương án ngang hàng với các mô hình |
| Vùng bất định | Khoảng dự báo quanh đường dự báo | Cùng màu với đường dự báo ở độ đậm 18%, vẽ **sau** đường; chú giải, tooltip (cận dưới – cận trên) và bảng số liệu đều nêu tên khoảng, nên vùng mờ không phải là kênh duy nhất mang thông tin |

Bảng màu phân loại (theo thứ tự sử dụng):

| # | Giao diện sáng | Giao diện tối |
|---:|---|---|
| 1 | `#257de0` | `#338ced` |
| 2 | `#f47230` | `#e76624` |
| 3 | `#00b894` | `#00a888` |
| 4 | `#f2a600` | `#d28e05` |
| 5 | `#ee7fac` | `#e24d8b` |
| 6 | `#008a17` | `#0aac23` |
| 7 | `#6a4ce2` | `#9887ef` |
| 8 | `#ec4647` | `#eb6263` |

Giao diện tối là một bảng màu **được chọn riêng** trên nền tối, không phải phép đảo màu tự động.

## 6.4 Khả năng tiếp cận

| Yêu cầu | Cách đáp ứng |
|---|---|
| Không truyền thông tin chỉ bằng màu | Biểu đồ từ hai chuỗi trở lên luôn có chú giải; chỉ báo tăng/giảm của KPI có mũi tên và nhãn chữ |
| Chữ đủ tương phản | Chữ trong ô heatmap là đen hoặc trắng, chọn theo độ sáng của ô; chữ trên thanh phân đoạn là màu gần đen. Cả hai đạt từ 4,5:1 ở giao diện sáng và tối |
| Có phương án thay thế cho biểu đồ | Mỗi biểu đồ có nút chuyển sang **bảng số liệu** tương đương |
| Dùng được bằng bàn phím | Thanh điều hướng là danh sách tab (phím mũi tên, Home, End); có liên kết "bỏ qua tới nội dung"; bộ lọc là nhóm nút radio |
| Phân biệt được với người mù màu | Bảng màu được kiểm tra bằng công cụ mô phỏng mù màu (các cặp màu liền kề đều qua ngưỡng tách biệt); những cặp có tương phản thấp với nền được bù bằng chú giải và bảng số liệu |
| Hỗ trợ trình đọc màn hình | Tài liệu khai báo `lang="vi"`; mỗi biểu đồ SVG có vai trò `img` và nhãn mô tả (`aria-label`); ký hiệu trang trí được ẩn bằng `aria-hidden` |
| Tôn trọng thiết lập của người dùng | Giao diện sáng/tối theo `prefers-color-scheme`, lựa chọn thủ công được ghi nhớ |

## 6.5 Lựa chọn kỹ thuật

| Lựa chọn | Lý do |
|---|---|
| HTML + CSS + JavaScript thuần, không framework | Một báo cáo tĩnh không cần trạng thái phức tạp; không có bước build, không có phụ thuộc phải cập nhật |
| Biểu đồ SVG tự vẽ, không thư viện ngoài | Kiểm soát hoàn toàn giải phẫu biểu đồ và khả năng tiếp cận; chạy offline; không tải mã từ CDN |
| Dữ liệu là một tệp `.js` gán vào biến toàn cục | Mở được bằng cách nhấp đúp tệp HTML (trình duyệt chặn `fetch` trên `file://`) |
| Thuộc tính tuỳ biến CSS cho màu và khoảng cách | Đổi giao diện sáng/tối bằng một thuộc tính trên thẻ `<html>`; biểu đồ đọc màu từ CSS khi vẽ lại |
| Câu chữ nhận định sinh từ Python | Con số trong câu chữ và trên biểu đồ cùng một nguồn, không thể lệch |

## 6.6 Các kiểm tra đã thực hiện

| Kiểm tra | Kết quả |
|---|---|
| Hiển thị cả bảy trang, không lỗi trên bảng điều khiển của trình duyệt | Đạt |
| Giao diện sáng và tối | Đạt |
| Bộ lọc trang Dự báo (biến mục tiêu, fold) cập nhật KPI và biểu đồ | Đạt |
| Biểu đồ khoảng dự báo: vùng mờ, tooltip cận dưới – cận trên, hai cột cận trong bảng số liệu, giao diện sáng và tối | Đạt |
| Tooltip khi rê chuột, chuyển biểu đồ ↔ bảng số liệu | Đạt |
| Chiều rộng 375 px (điện thoại), cả bảy trang, giao diện sáng và tối: không tràn ngang, không chữ nào bị cắt ở mép | Đạt |
| Tương phản chữ trong ô màu, đo trên trang ở giao diện sáng và tối | Đạt: thấp nhất 4,60:1 (ô heatmap) và 4,77:1 (thanh phân đoạn) |
| Kiểm tra bảng màu cho người mù màu, giao diện sáng và tối | Đạt (có cảnh báo tương phản với nền ở một số màu, đã bù bằng chú giải và bảng số liệu) |

Chưa thực hiện: kiểm thử với trình đọc màn hình thực tế và kiểm thử trên nhiều trình duyệt khác
nhau.
