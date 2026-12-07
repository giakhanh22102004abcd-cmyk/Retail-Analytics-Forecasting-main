"""Tài liệu tham khảo: phương pháp dự báo và thiết kế web/dashboard, kèm chỗ dự án dùng tới.

Trang "Phương pháp" của dashboard lấy thẳng hai danh sách này. ``docs/06-thiet-ke-dashboard.md`` thì
viết tay theo nó: khi sửa ở đây, sửa cả tài liệu đó; ``tests/test_reporting.py`` báo lỗi nếu tên,
thứ tự nguyên tắc hoặc địa chỉ nguồn ở hai nơi lệch nhau.
"""

from __future__ import annotations

from dataclasses import asdict, dataclass


@dataclass(frozen=True)
class Reference:
    """Một tài liệu tham khảo."""

    title: str
    publisher: str
    url: str


@dataclass(frozen=True)
class DesignPrinciple:
    """Một nguyên tắc thiết kế, cách dự án áp dụng và các nguồn làm căn cứ."""

    name: str
    applied: str
    sources: tuple[Reference, ...]

    def as_dict(self) -> dict:
        return {
            "name": self.name,
            "applied": self.applied,
            "sources": [asdict(source) for source in self.sources],
        }


DESIGN_PRINCIPLES: tuple[DesignPrinciple, ...] = (
    DesignPrinciple(
        "Mỗi trang trả lời một câu hỏi kinh doanh",
        "Mười một trang chia năm nhóm trên thanh bên (Tổng quan · Phân tích · Dự báo · Công cụ · "
        "Tài liệu), mỗi trang mở đầu bằng câu hỏi nó trả lời hoặc việc nó giúp làm. Trang Tóm tắt "
        "gom bốn con số chính, xu hướng doanh thu và kết luận của từng góc nhìn; các trang phân tích "
        "và dự báo đọc từ trên xuống theo thứ tự KPI → điểm chính → biểu đồ; hai trang công cụ đi "
        "theo thứ tự thiết lập → kết quả → tải về. Người đọc nắm ý chính trong vài giây trước khi "
        "xem chi tiết.",
        (
            Reference(
                "10 dashboard design principles and best practices",
                "TechTarget",
                "https://www.techtarget.com/data-technologies/tip/10-dashboard-design-principles-and-best-practices",
            ),
            Reference(
                "Checklist for effective dashboard design",
                "IBM Cognos",
                "https://public.dhe.ibm.com/software/data/sw-library/cognos/mobile/C11/book/Checklist_for_effective_dashboard_design.pdf",
            ),
        ),
    ),
    DesignPrinciple(
        "Phân cấp thị giác: quan trọng nhất ở trên cùng, bên trái",
        "Hàng KPI đặt ngay dưới tiêu đề trang, tiếp theo là phần điểm chính (kết luận đứng trước "
        "bằng chứng), rồi mới tới biểu đồ; biểu đồ xếp lưới hai cột, biểu đồ cần nhiều chỗ (chuỗi "
        "thời gian dài, heatmap nhiều cột) chiếm trọn chiều ngang. Mỗi trang có tối đa bảy biểu "
        "đồ, và giao diện chỉ dùng một màu nhấn cho điều hướng và trạng thái đang chọn.",
        (
            Reference(
                "Dashboards — Data visualization",
                "IBM Carbon Design System",
                "https://www.carbondesignsystem.com/building-blocks/data-visualization/dashboards",
            ),
            Reference(
                "Dashboard good practices",
                "Elastic UI",
                "https://eui.elastic.co/docs/dataviz/dashboard-good-practices/",
            ),
            Reference(
                "Author effective dashboards",
                "ArcGIS Dashboards (Esri)",
                "https://www.fairfaxcounty.gov/euclid/help/en/dashboards/10.9.1/reference/author-effective-dashboards.htm",
            ),
            Reference(
                "5 dashboard design best practices",
                "InfluxData",
                "https://www.influxdata.com/blog/5-dashboard-design-best-practices/",
            ),
            Reference(
                "Dashboard design examples and best practices",
                "Domo",
                "https://www.domo.com/learn/article/dashboard-design-examples-best-practices",
            ),
        ),
    ),
    DesignPrinciple(
        "Chọn dạng biểu đồ theo quan hệ dữ liệu",
        "Thay đổi theo thời gian → đường; xếp hạng → cột ngang đã sắp xếp; phần trong tổng thể "
        "→ cột chồng 100%; ma trận hai chiều → heatmap. Không dùng biểu đồ tròn và không dùng "
        "hai trục tung: hai thước đo khác thang được tách thành hai biểu đồ.",
        (
            Reference(
                "Visual Vocabulary",
                "Financial Times",
                "https://github.com/Financial-Times/chart-doctor/blob/main/visual-vocabulary/README.md",
            ),
            Reference(
                "Data visualisation guide — Visual vocabulary",
                "data.europa.eu",
                "https://data.europa.eu/apps/data-visualisation-guide/visual-vocabulary",
            ),
            Reference(
                "Best practices for data visualisation — Choosing a chart",
                "Royal Statistical Society",
                "https://royal-statistical-society.github.io/datavisguide/docs/choosing.html",
            ),
            Reference(
                "Simple charts",
                "IBM Carbon Design System",
                "https://www.carbondesignsystem.com/building-blocks/data-visualization/simple-charts",
            ),
        ),
    ),
    DesignPrinciple(
        "Màu sắc có nhiệm vụ, không dùng để trang trí",
        "Bốn vai trò tách bạch: màu phân loại (thứ tự cố định theo chuỗi dữ liệu), thang tuần "
        "tự một sắc độ cho độ lớn, thang phân kỳ xanh–đỏ cho giá trị âm/dương, và màu trạng "
        "thái luôn kèm ký hiệu + chữ. Bảng màu được kiểm tra bằng công cụ cho người mù màu ở cả "
        "giao diện sáng và tối.",
        (
            Reference(
                "Color palettes — Data visualization",
                "IBM Carbon Design System",
                "https://www.carbondesignsystem.com/building-blocks/data-visualization/color-palettes",
            ),
            Reference(
                "Data visualization",
                "Material Design",
                "https://material.io/design/communication/data-visualization.html",
            ),
        ),
    ),
    DesignPrinciple(
        "Khả năng tiếp cận (accessibility)",
        "Chữ của giao diện và chữ in trong ô màu đạt tương phản tối thiểu 4,5:1. Màu chuỗi dữ "
        "liệu đạt ít nhất 4,7:1 so với nền thẻ ở giao diện tối; ở giao diện sáng, cam, xanh "
        "ngọc, vàng và hồng chỉ đạt 2,0–2,9:1, dưới mức 3:1 dành cho thành phần đồ hoạ, nên màu "
        "không bao giờ là kênh duy nhất: luôn có chú giải, nhãn trực tiếp hoặc ký hiệu, và mỗi "
        "biểu đồ có bảng số liệu tương đương. Điều hướng được bằng bàn phím.",
        (
            Reference(
                "Understanding SC 1.4.3: Contrast (Minimum)",
                "W3C — WCAG 2.2",
                "https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html",
            ),
            Reference(
                "Understanding SC 1.4.11: Non-text Contrast",
                "W3C — WCAG 2.2",
                "https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast",
            ),
            Reference(
                "Contrast and Color Accessibility",
                "WebAIM",
                "https://webaim.org/articles/contrast/",
            ),
            Reference(
                "Data visualization accessibility",
                "Material Design",
                "https://m2.material.io/blog/data-visualization-accessibility",
            ),
        ),
    ),
    DesignPrinciple(
        "Giải phẫu biểu đồ nhất quán",
        "Mọi biểu đồ có cùng cấu trúc: tiêu đề nêu nội dung kèm nút giải thích thuật ngữ, phụ đề "
        "nêu đơn vị, chú giải phía trên (bấm để ẩn/hiện từng chuỗi), lưới mảnh, trục gọn, tooltip "
        "khi rê chuột, nút chuyển sang bảng số liệu và tải CSV, và dòng nguồn ghi bảng dữ liệu gốc. "
        "Nét mảnh, không hiệu ứng 3D, không gắn số lên mọi điểm dữ liệu.",
        (
            Reference(
                "Chart anatomy",
                "IBM Carbon Design System",
                "https://www.carbondesignsystem.com/building-blocks/data-visualization/chart-anatomy",
            ),
            Reference(
                "Data visualization — Basics",
                "IBM Design Language",
                "https://www.ibm.com/design/language/data-visualization/design/basics/",
            ),
            Reference(
                "Six Principles for Designing Any Chart",
                "Google Design",
                "https://medium.com/google-design/redefining-data-visualization-at-google-9bdcf2e447c6",
            ),
        ),
    ),
    DesignPrinciple(
        "Bố cục đáp ứng (responsive)",
        "Lưới CSS co giãn theo chiều rộng của vùng nội dung (container query): KPI bốn cột trên "
        "màn hình rộng và hai cột trên điện thoại, biểu đồ hai cột rồi một cột; biểu đồ vẽ lại "
        "theo chiều rộng thực tế. Dưới 960 px thanh bên thành ngăn kéo mở bằng nút menu. Giao "
        "diện sáng/tối theo thiết lập hệ thống và có nút chuyển.",
        (
            Reference(
                "Responsive web design basics",
                "web.dev (Google)",
                "https://web.dev/articles/responsive-web-design-basics",
            ),
            Reference(
                "Learn Responsive Design",
                "web.dev (Google)",
                "https://web.dev/learn/design/intro",
            ),
        ),
    ),
)


@dataclass(frozen=True)
class MethodReference:
    """Một tài liệu học thuật làm căn cứ cho phần phương pháp, và chỗ dự án dùng tới nó."""

    authors: str
    year: int
    title: str
    venue: str
    url: str
    used_for: str


#: Cùng danh sách và thứ tự với mục "Tài liệu tham khảo" trong README.md.
METHOD_REFERENCES: tuple[MethodReference, ...] = (
    MethodReference(
        "Hyndman R. J., Athanasopoulos G.",
        2021,
        "Forecasting: Principles and Practice, 3rd ed.",
        "OTexts",
        "https://otexts.com/fpp3/",
        "Kiểm định theo thời gian, baseline mùa vụ, khoảng dự báo",
    ),
    MethodReference(
        "Bergmeir C., Benítez J. M.",
        2012,
        "On the use of cross-validation for time series predictor evaluation",
        "Information Sciences 191, 192–213",
        "https://doi.org/10.1016/j.ins.2011.12.028",
        "Không trộn quá khứ và tương lai khi kiểm định",
    ),
    MethodReference(
        "Ke G. và cs.",
        2017,
        "LightGBM: A Highly Efficient Gradient Boosting Decision Tree",
        "NeurIPS 2017",
        "https://proceedings.neurips.cc/paper/2017/hash/6449f44a102fde848669bdd9eb6b76fa-Abstract.html",
        "Mô hình cây trong ensemble",
    ),
    MethodReference(
        "Hoerl A. E., Kennard R. W.",
        1970,
        "Ridge Regression: Biased Estimation for Nonorthogonal Problems",
        "Technometrics 12(1), 55–67",
        "https://doi.org/10.1080/00401706.1970.10488634",
        "Mô hình Ridge",
    ),
    MethodReference(
        "Lundberg S. M., Lee S.-I.",
        2017,
        "A Unified Approach to Interpreting Model Predictions",
        "NeurIPS 2017",
        "https://proceedings.neurips.cc/paper/2017/hash/8a20a8621978632d76c43dfd28b67767-Abstract.html",
        "Giải thích đóng góp của từng nhóm đặc trưng",
    ),
)


def method_references_payload() -> list[dict]:
    """Tài liệu phương pháp ở dạng JSON-serializable cho dashboard."""
    return [asdict(reference) for reference in METHOD_REFERENCES]


def principles_payload() -> list[dict]:
    """Danh sách nguyên tắc ở dạng JSON-serializable cho dashboard."""
    return [principle.as_dict() for principle in DESIGN_PRINCIPLES]
