"""Cấu hình trung tâm của dự án: đường dẫn, biến mục tiêu, tri thức lịch và siêu tham số.

Mọi hằng số nghiệp vụ (ngày Tết, lịch khuyến mãi, fold kiểm định, trọng số theo giai đoạn)
được khai báo tại đây để các tầng còn lại của pipeline không chứa "magic number".
"""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path

# --------------------------------------------------------------------------- #
# Đường dẫn
# --------------------------------------------------------------------------- #

#: Thư mục gốc của dự án. Có thể ghi đè bằng biến môi trường ``RETAIL_PROJECT_ROOT``.
PROJECT_ROOT = Path(
    os.environ.get("RETAIL_PROJECT_ROOT", Path(__file__).resolve().parents[2])
)


@dataclass(frozen=True)
class ProjectPaths:
    """Toàn bộ đường dẫn vào/ra của pipeline, tính từ một thư mục gốc."""

    root: Path = PROJECT_ROOT

    @property
    def raw(self) -> Path:
        return self.root / "data" / "raw"

    @property
    def processed(self) -> Path:
        return self.root / "data" / "processed"

    @property
    def outputs(self) -> Path:
        return self.root / "outputs"

    @property
    def backtest(self) -> Path:
        return self.outputs / "backtest"

    @property
    def forecast(self) -> Path:
        return self.outputs / "forecast"

    @property
    def explain(self) -> Path:
        return self.outputs / "explain"

    @property
    def sql_queries(self) -> Path:
        return self.root / "sql"

    @property
    def sql_results(self) -> Path:
        return self.outputs / "sql"

    @property
    def web_data(self) -> Path:
        return self.root / "web" / "data"

    @property
    def submission_file(self) -> Path:
        return self.forecast / "submission_calendar_ensemble.csv"

    def ensure(self) -> None:
        """Tạo các thư mục đầu ra nếu chưa tồn tại (không đụng tới ``data/raw``)."""
        for folder in (
            self.processed,
            self.backtest,
            self.forecast,
            self.explain,
            self.sql_results,
            self.web_data,
        ):
            folder.mkdir(parents=True, exist_ok=True)


# --------------------------------------------------------------------------- #
# Bài toán dự báo
# --------------------------------------------------------------------------- #

#: Hai biến mục tiêu được dự báo đồng thời.
TARGETS: tuple[str, ...] = ("Revenue", "COGS")

#: Số ngày cần dự báo (2023-01-01 → 2024-07-01).
FORECAST_HORIZON_DAYS = 548

RANDOM_STATE = 42


@dataclass(frozen=True)
class Fold:
    """Một fold kiểm định theo thời gian (train ≤ ``train_end``, validate trong khoảng còn lại)."""

    name: str
    train_end: str
    valid_start: str
    valid_end: str
    purpose: str = ""


DEFAULT_FOLDS: tuple[Fold, ...] = (
    Fold(
        "A_2022_primary",
        "2021-12-31",
        "2022-01-01",
        "2022-12-31",
        "Năm 2022: năm gần giai đoạn dự báo nhất.",
    ),
    Fold(
        "B_2021_stability",
        "2020-12-31",
        "2021-01-01",
        "2021-12-31",
        "Kiểm tra độ ổn định của mô hình qua một năm khác.",
    ),
    Fold(
        "C_12m_horizon",
        "2021-06-30",
        "2021-07-01",
        "2022-06-30",
        "Cửa sổ 12 tháng liên tục, mô phỏng horizon dài.",
    ),
)

# --------------------------------------------------------------------------- #
# Tri thức lịch (calendar knowledge)
# --------------------------------------------------------------------------- #

#: Mồng 1 Tết Âm lịch cho toàn bộ giai đoạn train, validation và dự báo.
TET_DATES: dict[int, str] = {
    2012: "2012-01-23",
    2013: "2013-02-10",
    2014: "2014-01-31",
    2015: "2015-02-19",
    2016: "2016-02-08",
    2017: "2017-01-28",
    2018: "2018-02-16",
    2019: "2019-02-05",
    2020: "2020-01-25",
    2021: "2021-02-12",
    2022: "2022-02-01",
    2023: "2023-01-22",
    2024: "2024-02-10",
}

#: Ngày lễ/sự kiện mua sắm cố định theo dương lịch: tên → (tháng, ngày).
FIXED_HOLIDAYS: dict[str, tuple[int, int]] = {
    "new_year": (1, 1),
    "womens_day": (3, 8),
    "reunification": (4, 30),
    "labor_day": (5, 1),
    "national_day": (9, 2),
    "vn_womens_day": (10, 20),
    "double_11": (11, 11),
    "double_12": (12, 12),
    "christmas_eve": (12, 24),
    "christmas": (12, 25),
}

#: Ngưỡng (ngày) để coi một ngày là "gần Tết"; ngoài ngưỡng nhận giá trị ``TET_FAR_VALUE``.
TET_WINDOW_DAYS = 45
TET_FAR_VALUE = 99


@dataclass(frozen=True)
class PromoWindow:
    """Một chiến dịch khuyến mãi lặp lại hằng năm, suy ra từ ``promotions.csv``."""

    name: str
    start_month: int
    start_day: int
    duration_days: int  # tính cả ngày bắt đầu
    discount: float
    recurrence: str  # "annual" hoặc "odd" (chỉ chạy năm lẻ)


# Mỗi chương trình lấy ngày bắt đầu thường gặp và độ dài dài nhất qua các năm. Trong
# promotions.csv, ngày bắt đầu lệch nhiều nhất 1 ngày và độ dài lệch nhiều nhất 2 ngày
# (docs/04, mục 4.2).
PROMO_SCHEDULE: tuple[PromoWindow, ...] = (
    PromoWindow("spring_sale", 3, 18, 31, 12.0, "annual"),
    PromoWindow("mid_year", 6, 23, 30, 18.0, "annual"),
    PromoWindow("fall_launch", 8, 30, 34, 10.0, "annual"),
    PromoWindow("year_end", 11, 18, 46, 20.0, "annual"),
    PromoWindow("urban_blowout", 7, 30, 35, 50.0, "odd"),
    PromoWindow("rural_special", 1, 30, 31, 15.0, "odd"),
)

#: Mốc thời gian neo cho đặc trưng xu hướng ``t_years``.
TREND_ANCHOR = "2020-01-01"

# --------------------------------------------------------------------------- #
# Mô hình & ensemble
# --------------------------------------------------------------------------- #


@dataclass(frozen=True)
class EraWeights:
    """Trọng số mẫu theo giai đoạn kinh doanh (regime) cho LightGBM."""

    default: float = 1.0
    clean_2014_2018: float = 1.35  # mùa vụ rõ nhất → học "shape"
    transition_2019: float = 0.65  # năm chuyển mức → giảm ảnh hưởng
    recent_2020_plus: float = 1.75  # regime gần giai đoạn dự báo nhất → học "level"


@dataclass(frozen=True)
class ModelSettings:
    """Siêu tham số của ba họ mô hình và tầng ensemble."""

    ridge_alpha: float = 20.0
    seasonal_alpha: float = 8.0
    lightgbm: dict = field(
        default_factory=lambda: {
            "objective": "regression_l1",
            "n_estimators": 700,
            "learning_rate": 0.025,
            "num_leaves": 24,
            "max_depth": 6,
            "min_child_samples": 35,
            "subsample": 0.9,
            "colsample_bytree": 0.85,
            "reg_lambda": 2.0,
            "verbosity": -1,
            "n_jobs": -1,
        }
    )
    era_weights: EraWeights = field(default_factory=EraWeights)
    blend_step: float = 0.05  # bước lưới khi tìm trọng số ensemble
    calibration_bounds: tuple[float, float] = (0.80, 1.25)  # vùng an toàn của hệ số hiệu chỉnh
    #: Dữ liệu dùng để chọn cấu hình ensemble: ``"all_folds"`` gộp mọi fold (điểm ensemble của
    #: từng fold được chấm bằng cấu hình chọn trên các fold còn lại); ``"primary_fold"`` chỉ dùng
    #: fold đầu tiên — cách làm của phiên bản đầu, giữ lại để tái lập tệp dự báo gốc.
    blend_selection: str = "all_folds"
    interval_levels: tuple[float, ...] = (0.80, 0.95)  # mức tin cậy của khoảng dự báo


MODEL_SETTINGS = ModelSettings()
