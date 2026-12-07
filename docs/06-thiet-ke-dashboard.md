# 6. Thiết kế dashboard

> Tài liệu 6/6 · Trước: [5. Kết quả](05-ket-qua.md) · Về [README](../README.md)

Dashboard (`web/index.html`) được thiết kế dựa trên các tài liệu hướng dẫn công khai về thiết kế
dashboard, trực quan hoá dữ liệu và khả năng tiếp cận web. Tài liệu này ghi lại **bảy nguyên tắc**
rút ra từ các nguồn đó, cách từng nguyên tắc được áp dụng, và các kiểm tra đã thực hiện.

Danh sách nguyên tắc và nguồn được khai báo một lần trong
`src/retail_forecasting/reporting/references.py`. Dashboard chỉ hiện kết quả (con số, điểm chính,
biểu đồ, bảng, công cụ); phương pháp, nguồn và đánh giá kỹ thuật nằm trong tài liệu này, README và
Notion, không đưa lên trang.

## 6.1 Cấu trúc trang

Mười hai trang chia năm nhóm trên thanh bên bên trái: Tổng quan · Phân tích · Dự báo · Ứng dụng ·
Công cụ. Trang
*Tóm tắt* là điểm bắt đầu: bốn con số chính, xu hướng doanh thu kèm dự báo, và kết luận của từng góc
nhìn (mỗi thẻ dẫn tới trang chi tiết).

Sáu trang phân tích, dự báo và hai trang *Ứng dụng* dùng chung một khung từ trên xuống; ba trang
*Công cụ* (mục 6.6) đi theo thứ tự thiết lập → kết quả → tải về. Trang chỉ trình bày kết quả: không có đoạn dẫn giải, không
có dòng nguồn hay tên bảng dưới biểu đồ, không có lệnh hay đường dẫn tệp.

```text
┌───────────┬──────────────────────────────────────────────────┐
│ Thanh bên │ [Tìm kiếm · Ctrl K]                   [Sáng/Tối] │
│           ├──────────────────────────────────────────────────┤
│ Tổng quan │ Tiêu đề trang = câu hỏi trang trả lời            │
│ Phân tích │ [Bộ lọc — chỉ ở trang Dự báo]                    │
│ Dự báo    ├───────────┬───────────┬───────────┬──────────────┤
│ Ứng dụng  │ KPI 1     │ KPI 2     │ KPI 3     │ KPI 4        │  ← đọc trong 5 giây
│ Công cụ   ├───────────┴───────────┴───────────┴──────────────┤
│           │ Điểm chính: Mô tả · Chẩn đoán · Dự báo · Đề xuất │  ← kết luận trước
│           ├──────────────────────────────────────────────────┤
│           │ Biểu đồ trọn chiều ngang (chuỗi dài, heatmap)    │  ← khi cần nhiều chỗ
│           ├────────────────────────┬─────────────────────────┤
│           │ Biểu đồ                │ Biểu đồ                 │  ← bằng chứng
│           ├────────────────────────┴─────────────────────────┤
│           │ ▸ Lưu ý khi đọc số (gập sẵn, bấm để mở)          │  ← lời thường
│           ├──────────────────────────────────────────────────┤
│           │ ← Trang trước                 Trang tiếp theo →  │
└───────────┴──────────────────────────────────────────────────┘
```

Năm trang phân tích và hai trang ứng dụng kết thúc bằng mục **Lưu ý khi đọc số** (thuộc tính
`caveats` của trang trong `web/assets/js/pages.js`), ba trang công cụ có mục **Lưu ý khi dùng**: số liệu gồm gì, chưa gồm gì,
đừng rút kết luận gì, viết bằng lời thường. Mục này gập sẵn (`<details>`, hàm `RF.ui.caveats`), chỉ
hiện tiêu đề và số ý; ai cần thì bấm để mở. Định nghĩa cột và số kiểm chứng của từng lưu ý
được đánh giá chi tiết trên Notion (mục 7.4 và 7.7), không đưa lên trang.

Thanh trên cùng luôn có ô tìm kiếm: gõ có dấu hay không dấu đều tìm được trang và biểu đồ (phím
tắt `Ctrl K` hoặc `/`); chọn một biểu đồ sẽ mở đúng trang và cuộn tới biểu đồ đó. Mỗi
trang và mỗi biểu đồ có địa chỉ riêng (`#forecast/chart-forecast-daily`) để gửi cho người khác.

Mỗi trang phân tích có 5–7 biểu đồ, xếp theo câu chuyện của trang. Biểu đồ cần nhiều chỗ chiếm trọn
chiều ngang: chuỗi thời gian dài, heatmap nhiều cột, và các biểu đồ khép lại câu chuyện của trang
(10 sản phẩm lãi nhất và 10 sản phẩm lỗ nhất; tác động của hết hàng lên tỷ lệ đáp ứng; dự báo thử
lại 2021–2022 đặt cạnh số thực tế). Đây là lựa chọn cho từng biểu đồ (thuộc tính `wide` trong
`web/assets/js/pages.js`), không phải quy tắc tự động theo độ dài nhãn. Còn lại xếp lưới hai cột,
và số biểu đồ hẹp trên mỗi trang là số chẵn để không còn ô trống ở hàng cuối.

| Nhóm | Trang | Câu hỏi |
|---|---|---|
| Tổng quan | Tóm tắt | Bức tranh chung trong một trang |
| Phân tích | Doanh thu | Mười năm kinh doanh ra sao, lợi nhuận có bền vững? |
| Phân tích | Khách hàng | Ai là khách hàng giá trị, ai đang rời đi? |
| Phân tích | Sản phẩm | Bán gì hiệu quả, vì sao hàng bị trả? |
| Phân tích | Marketing | Khuyến mãi có đáng không, kênh nào hiệu quả? |
| Phân tích | Vận hành | Giao hàng và tồn kho có vấn đề gì? |
| Dự báo | Dự báo | Doanh thu và giá vốn 18 tháng tới sẽ ra sao? |
| Ứng dụng | Khách ưu tiên | Năm tới nên chăm sóc khách nào trước? |
| Ứng dụng | Mã hàng ưu tiên | Năm tới nên giữ hàng cho mã nào trước? |
| Công cụ | Lập kế hoạch | Lập kế hoạch doanh thu và nhập hàng |
| Công cụ | Dự báo dữ liệu riêng | Dự báo từ dữ liệu bán hàng của bạn |
| Công cụ | Xếp hạng khách | Xếp hạng khách từ tệp đơn hàng của bạn |

Thuật ngữ (doanh thu, RFM, cohort, khoảng dự báo…) được giải thích tại chỗ bằng nút ⓘ cạnh KPI,
tiêu đề biểu đồ và ô nhập; không có trang thuật ngữ riêng.

## 6.2 Bảy nguyên tắc và cách áp dụng

### 1. Mỗi trang trả lời một câu hỏi kinh doanh

**Áp dụng.** Mười hai trang chia năm nhóm trên thanh bên (Tổng quan · Phân tích · Dự báo · Ứng dụng ·
Công cụ),
mỗi trang mở đầu bằng câu hỏi nó trả lời hoặc việc nó giúp làm. Trang Tóm tắt gom bốn
con số chính, xu hướng doanh thu và kết luận của từng góc nhìn; các trang phân tích và dự báo đọc từ
trên xuống theo thứ tự KPI → điểm chính → biểu đồ; ba trang công cụ đi theo thứ tự thiết lập → kết
quả → tải về. Người đọc nắm ý chính trong vài giây trước khi xem chi tiết.

**Nguồn.**
[TechTarget — 10 dashboard design principles and best practices](https://www.techtarget.com/data-technologies/tip/10-dashboard-design-principles-and-best-practices) ·
[IBM Cognos — Checklist for effective dashboard design](https://public.dhe.ibm.com/software/data/sw-library/cognos/mobile/C11/book/Checklist_for_effective_dashboard_design.pdf)

### 2. Phân cấp thị giác: quan trọng nhất ở trên cùng, bên trái

**Áp dụng.** Hàng KPI đặt ngay dưới tiêu đề trang, tiếp theo là phần điểm chính (kết luận đứng
trước bằng chứng), rồi mới tới biểu đồ; biểu đồ xếp lưới hai cột, biểu đồ cần nhiều chỗ (chuỗi thời
gian dài, heatmap nhiều cột) chiếm trọn chiều ngang. Mỗi trang có tối đa bảy biểu đồ, và giao diện
chỉ dùng một màu nhấn (xanh dương) cho điều hướng và trạng thái đang chọn; mọi màu khác thuộc về dữ
liệu.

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

### 5. Dễ đọc với mọi người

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

### 6. Mọi biểu đồ cùng một cấu trúc

**Áp dụng.** Mọi biểu đồ có cùng cấu trúc: tiêu đề nêu nội dung kèm nút ⓘ giải thích thuật ngữ,
phụ đề nêu đơn vị, chú giải phía trên (bấm để ẩn/hiện từng chuỗi), lưới mảnh, trục gọn, tooltip khi
rê chuột, nút chuyển sang bảng số liệu và tải CSV. Nét mảnh, không hiệu ứng 3D, không gắn số lên mọi điểm dữ liệu.

**Nguồn.**
[IBM Carbon Design System — Chart anatomy](https://www.carbondesignsystem.com/building-blocks/data-visualization/chart-anatomy) ·
[IBM Design Language — Data visualization: Basics](https://www.ibm.com/design/language/data-visualization/design/basics/) ·
[Google Design — Six Principles for Designing Any Chart](https://medium.com/google-design/redefining-data-visualization-at-google-9bdcf2e447c6)

### 7. Dùng được trên mọi màn hình

**Áp dụng.** Lưới CSS co giãn theo chiều rộng của vùng nội dung (container query, vì thanh bên
chiếm một phần màn hình): KPI bốn cột trên màn hình rộng và hai cột trên điện thoại, biểu đồ hai cột
rồi một cột; biểu đồ vẽ lại theo chiều rộng thực tế; khi khung hẹp hơn lúc vẽ (ví dụ khi in) thì cả
biểu đồ thu nhỏ theo `viewBox` thay vì bị cắt mép. Dưới 960 px thanh bên thành ngăn kéo mở bằng nút
menu. Giao diện sáng/tối theo thiết lập hệ thống và có nút chuyển.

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
| Vùng bất định | Khoảng dự báo quanh đường dự báo | Cùng màu với đường dự báo ở độ đậm 18%; bộ lọc *Khoảng dự báo* chọn 80%, 95% hoặc cả hai, và khi hiện cả hai thì khoảng 95% nằm ngoài, nhạt hơn (10%). Vùng mờ vẽ **sau** đường; chú giải, tooltip (cận dưới – cận trên) và bảng số liệu đều nêu tên khoảng, nên vùng mờ không phải là kênh duy nhất mang thông tin |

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
| Không truyền thông tin chỉ bằng màu | Biểu đồ từ hai chuỗi trở lên luôn có chú giải; chuỗi bị ẩn có chữ gạch ngang và ô màu rỗng, không chỉ mờ đi; chỉ báo tăng/giảm của KPI có mũi tên và nhãn chữ |
| Chữ đủ tương phản | Chữ trong ô heatmap là đen hoặc trắng, chọn theo độ sáng của ô; chữ trên thanh phân đoạn là màu gần đen. Cả hai đạt từ 4,5:1 ở giao diện sáng và tối |
| Có phương án thay thế cho biểu đồ | Mỗi biểu đồ có nút chuyển sang **bảng số liệu** tương đương và nút tải CSV (số thô, mở được bằng Excel) |
| Dùng được bằng bàn phím | Liên kết "bỏ qua tới nội dung"; thanh bên là danh sách liên kết, trang hiện tại đánh dấu `aria-current`; ô tìm kiếm là combobox theo mẫu ARIA (mũi tên, Enter, Esc); chú giải là nút bật/tắt có `aria-pressed`; bộ lọc là nhóm nút radio; ngăn kéo trên điện thoại đóng bằng Esc và trả tiêu điểm về nút menu |
| Phân biệt được với người mù màu | Bảng màu được kiểm tra bằng công cụ mô phỏng mù màu (các cặp màu liền kề đều qua ngưỡng tách biệt); những cặp có tương phản thấp với nền được bù bằng chú giải và bảng số liệu |
| Hỗ trợ trình đọc màn hình | Tài liệu khai báo `lang="vi"`; mỗi biểu đồ SVG có vai trò `img` và nhãn mô tả (`aria-label`); biểu tượng là SVG trang trí được ẩn bằng `aria-hidden`, nút chỉ có biểu tượng luôn có `aria-label`; thông báo (đã tải CSV) đọc qua vùng `role="status"` |
| Tôn trọng thiết lập của người dùng | Giao diện sáng/tối theo `prefers-color-scheme`, lựa chọn thủ công được ghi nhớ; chuyển động tắt theo `prefers-reduced-motion` |

## 6.5 Lựa chọn kỹ thuật

| Lựa chọn | Lý do |
|---|---|
| HTML + CSS + JavaScript thuần, không framework | Một báo cáo tĩnh không cần trạng thái phức tạp; không có bước build, không có phụ thuộc phải cập nhật |
| Biểu đồ SVG tự vẽ, không thư viện ngoài | Kiểm soát hoàn toàn giải phẫu biểu đồ và khả năng tiếp cận; chạy offline; không tải mã từ CDN |
| Biểu tượng là SVG nội tuyến (`web/assets/js/icons.js`), không dùng emoji hay phông biểu tượng | Hiển thị giống nhau trên mọi hệ điều hành, đổi màu theo giao diện |
| Phông Be Vietnam Pro | Thiết kế cho dấu tiếng Việt; tải từ Google Fonts khi có mạng, khi offline dùng phông hệ thống |
| Dữ liệu là một tệp `.js` gán vào biến toàn cục | Mở được bằng cách nhấp đúp tệp HTML (trình duyệt chặn `fetch` trên `file://`) |
| Điều hướng bằng `#trang/neo` trên địa chỉ | Nút quay lại của trình duyệt hoạt động; gửi được đường dẫn tới đúng một biểu đồ hoặc thuật ngữ |
| Container query cho lưới | Bố cục theo chiều rộng vùng nội dung chứ không theo cửa sổ, vì thanh bên chiếm một phần màn hình |
| Thuộc tính tuỳ biến CSS cho màu và khoảng cách | Đổi giao diện sáng/tối bằng một thuộc tính trên thẻ `<html>`; biểu đồ đọc màu từ CSS khi vẽ lại |
| Câu chữ nhận định sinh từ Python | Con số trong câu chữ và trên biểu đồ cùng một nguồn, không thể lệch |

## 6.6 Trang ứng dụng, trang công cụ và nội dung dành cho người dùng

**Trang web chỉ chứa thứ người dùng cần để dùng.** Con số, mức thấp – mức cao, mức tin cậy nói
bằng lời thường ("thử dự báo lại 24 tháng, mỗi tháng lệch trung bình 10,5%") và khi nào cần tự điều
chỉnh. Đánh giá kỹ thuật (MAE và R² từng fold, so sánh từng mô hình, trọng số ensemble, SHAP) không
nằm trên trang mà ở `docs/05-ket-qua.md`, các tệp trong `outputs/backtest/`, `outputs/explain/` và
bản đánh giá trên Notion. Trang *Dự báo* vì vậy chỉ còn bộ lọc chỉ tiêu và khoảng 80% / 95%, bốn
KPI (tổng năm tới, tháng cao điểm, tháng thấp điểm, lệch trung bình mỗi tháng) và ba biểu đồ (lịch
sử và dự báo theo tháng; dự báo theo ngày kèm khoảng; dự báo thử lại 2021–2022 cạnh số thực tế).

**Lập kế hoạch** (`#plan`). Đầu vào: kỳ kế hoạch (tháng từ – đến), kịch bản (thận trọng, cơ sở,
tích cực), dự phòng nhập hàng (0–50%), hàng tồn đầu kỳ (triệu đồng, theo giá vốn; để 0 nếu không
tính), đặt hàng trước khi bán (cùng tháng, 1 hoặc 2 tháng). Đầu ra: bốn KPI, cảnh báo tháng lỗ gộp,
biểu đồ doanh thu kế hoạch – ngân sách nhập hàng – cùng kỳ năm trước kèm vùng thận trọng – tích
cực, bảng 12 tháng có dòng tổng (thêm cột *Lấy từ hàng tồn* khi có nhập hàng tồn), tải CSV và in. Kịch bản lấy từ
sai lệch theo tháng của chính dự báo trên 24 tháng thử lại (2021–2022): thận trọng là mức chỉ khoảng
1/10 số tháng bán thấp hơn, tích cực là mức chỉ khoảng 1/10 số tháng vượt qua. Giá vốn đi theo tỷ lệ
giá vốn / doanh thu dự báo của từng tháng; hàng cần có = giá vốn × (1 + dự phòng). Hàng tồn đầu kỳ
được trừ lần lượt vào hàng cần có của các tháng đầu, tính từ tháng đầu kỳ và kéo dài cả các tháng
đặt trước sau cuối kỳ (`RF.core.useStock`); phần còn thiếu mới là ngân sách nhập hàng. Tiền chi của
tháng *m* là ngân sách của tháng *m + thời gian đặt trước*.

**Dự báo dữ liệu riêng** (`#own-data`). Người dùng chọn tệp CSV doanh thu theo ngày (hoặc theo đơn
hàng, các dòng cùng ngày được cộng dồn). Trình duyệt tự nhận dấu phân cách, kiểu số Việt Nam
(`1.234.567,5`), ngày `31/12/2022` hoặc `2022-12-31`, tự đoán cột và cho đổi lại. Kiểm tra báo lỗi
kèm lý do (ít hơn 2 năm dữ liệu) và lưu ý kèm số dòng (dòng không đọc được, ngày trống, ngày âm).
Kết quả: mức tin cậy (tốt / trung bình / thấp), bốn KPI, biểu đồ thực tế – dự báo theo tháng kèm
vùng dao động, biểu đồ thử dự báo lại 12 tháng gần nhất, bảng dự báo theo tháng và nút tải dự báo
theo ngày. Tệp không rời khỏi máy: mọi phép tính chạy trong `web/assets/js/forecast-core.js`.

**Khách ưu tiên** (`#priority`) và **Mã hàng ưu tiên** (`#assortment`). Hai trang trả lời câu hỏi
"năm tới làm gì trước" và đặt bằng chứng kiểm chứng ngay cạnh: xếp khách bằng dữ liệu đến hết năm
trước rồi xem năm sau ai mua (7 năm thử, so với chọn ngẫu nhiên và chọn theo lần mua gần nhất); nhóm
A chọn theo năm trước giữ bao nhiêu doanh thu năm sau (9 năm thử). Mỗi trang kết thúc bằng phần dùng
được ngay: kế hoạch theo 10 nhóm khách cho năm 2023 kèm việc nên làm, và danh sách mã lọc theo nhóm
A / B / C, tải CSV được. Danh sách từng khách không đưa lên web (dữ liệu cá nhân); trang Khách ưu
tiên dẫn sang công cụ *Xếp hạng khách* để doanh nghiệp tự lập danh sách trên dữ liệu của mình.

**Xếp hạng khách** (`#customer-tool`). Người dùng chọn tệp đơn hàng (mã khách, ngày mua, số tiền; cột
trạng thái nếu có để bỏ đơn huỷ, trả lại). Trình duyệt tự đoán cột và cho đổi lại, gộp nhiều đơn
cùng ngày của một khách thành một lần mua, báo dòng lỗi kèm số dòng, cần ít nhất 50 khách. Kết quả:
kết luận "dùng được / có ích nhưng chưa tách rõ / chưa tốt hơn ngẫu nhiên" dựa trên phép thử trên 12
tháng cuối của chính tệp; bốn KPI; biểu đồ phần doanh thu của 10% / 20% / 30% khách đầu bảng cạnh
chọn ngẫu nhiên và chọn theo lần mua gần nhất; tỷ lệ mua lại theo nhóm; khi tệp đủ 3 năm, thử lại số
dự kiến một năm trước (cảnh báo nếu lệch quá 15%); kế hoạch theo nhóm và danh sách khách lọc theo
việc nên làm, tải CSV. Tệp dưới 2 năm vẫn được xếp hạng nhưng không có kiểm chứng và số dự kiến.
Cách tính nằm trong `web/assets/js/customer-core.js`, giống hệt `analytics/customer_value.py`; dữ liệu
mẫu do máy tự sinh (2.353 khách, 2020–2022) và được ghi rõ là không phải số thật.

Lõi tính của trang *Dự báo dữ liệu riêng* là bản rút gọn chạy được trong trình duyệt: trung bình đều của số cùng ngày
năm trước và một hồi quy Ridge trên 34 đặc trưng lịch (mùa vụ Fourier, thứ trong tuần, đầu – cuối
tháng, 10 ngày lễ, 4 giai đoạn quanh Tết), mức doanh thu lấy theo 365 ngày gần nhất. Cách kiểm tra
và giới hạn của lõi này được đánh giá chi tiết trên Notion; `tests/test_web_tools.py` chạy đúng tệp
đó bằng Node.

## 6.7 Các kiểm tra đã thực hiện

| Kiểm tra | Kết quả |
|---|---|
| Hiển thị cả 12 trang, không lỗi trên bảng điều khiển của trình duyệt | Đạt |
| Trang chỉ hiện kết quả: không có mã, lệnh, đường dẫn tệp hay dòng nguồn; mục lưu ý gập sẵn; địa chỉ cũ `#method`, `#glossary` mở trang Tóm tắt | Đạt |
| Giao diện sáng và tối | Đạt |
| Bộ lọc trang Dự báo (chỉ tiêu, khoảng 80% / 95% / cả hai) cập nhật KPI và biểu đồ | Đạt |
| Lập kế hoạch: đổi kỳ, kịch bản, dự phòng, đặt hàng trước cập nhật ngay; dự phòng 80% hiện lỗi ngay dưới ô, kết quả mờ đi, nút tải và in bị khoá | Đạt |
| Lập kế hoạch: hàng tồn đầu kỳ 150 triệu trừ đủ tháng 1–2 và một phần tháng 3/2023, ngân sách giảm đúng phần đó, cột *Lấy từ hàng tồn* hiện trong bảng và CSV; số âm báo lỗi ngay dưới ô | Đạt |
| Dự báo dữ liệu riêng: dữ liệu mẫu 730 ngày cho mức tin cậy, KPI, hai biểu đồ, bảng tháng và tệp tải về; tệp 3 dòng bị từ chối kèm lý do và số dòng lỗi | Đạt |
| Xếp hạng khách: dữ liệu mẫu tự nhận đúng bốn cột, bỏ 412 đơn huỷ, cho kết luận, KPI, bốn biểu đồ, cảnh báo số dự kiến, danh sách lọc theo nhóm; tệp CSV tải về đủ 2.353 khách; tệp 2 khách bị từ chối kèm lý do | Đạt |
| Khách ưu tiên, Mã hàng ưu tiên: biểu đồ kiểm chứng, kế hoạch theo nhóm, danh sách mã lọc A / B / C và tải CSV | Đạt |
| Biểu đồ khoảng dự báo: vùng mờ, tooltip cận dưới – cận trên, hai cột cận trong bảng số liệu, giao diện sáng và tối | Đạt |
| Tooltip khi rê chuột, chuyển biểu đồ ↔ bảng số liệu, bấm chú giải để ẩn/hiện chuỗi (luôn giữ ít nhất một chuỗi) | Đạt |
| Tải CSV: đúng tên tệp, đủ dòng, có BOM cho Excel, hiện thông báo | Đạt |
| Tìm kiếm không dấu (`ton kho` → "tồn kho"), chọn kết quả bằng bàn phím, mở đúng biểu đồ | Đạt |
| Nút ⓘ mở giải thích thuật ngữ, đóng bằng Esc hoặc bấm ra ngoài | Đạt |
| Chiều rộng 390 px và 1024 px, cả 12 trang (hai trang công cụ đọc tệp chạy với dữ liệu mẫu), giao diện sáng và tối: không tràn ngang, không tiêu đề hay con số KPI nào bị cắt | Đạt (kiểm tra tự động trên trang) |
| Ngăn kéo điều hướng ở 390 px: mở, đóng bằng Esc, phần nội dung phía sau bị khoá (`inert`) khi ngăn kéo mở | Đạt |
| Tương phản chữ trong ô màu, đo trên trang ở giao diện sáng và tối | Đạt: thấp nhất 4,60:1 (ô heatmap) và 4,77:1 (thanh phân đoạn) |
| Kiểm tra bảng màu cho người mù màu, giao diện sáng và tối | Đạt (có cảnh báo tương phản với nền ở một số màu, đã bù bằng chú giải và bảng số liệu) |

Chưa thực hiện: kiểm thử với trình đọc màn hình thực tế và kiểm thử trên nhiều trình duyệt khác
nhau (các kiểm tra trên chạy trên trình duyệt nhân Chromium).
