"""Giao diện dòng lệnh.

Ví dụ::

    python -m retail_forecasting run          # chạy toàn bộ pipeline
    python -m retail_forecasting forecast     # chỉ backtest + dự báo
    python -m retail_forecasting dashboard    # dựng lại dữ liệu web, không huấn luyện lại mô hình
    python -m retail_forecasting sql          # chạy lại các phân tích chính bằng SQL

    # tái lập tệp dự báo của phiên bản đầu (chọn ensemble chỉ trên fold chính)
    python -m retail_forecasting --blend-selection primary_fold forecast
"""

from __future__ import annotations

import argparse
import logging
import sys
from collections.abc import Callable, Sequence
from pathlib import Path

from retail_forecasting import __version__, pipeline
from retail_forecasting.config import MODEL_SETTINGS, PROJECT_ROOT, ProjectPaths
from retail_forecasting.data import DataValidationError
from retail_forecasting.evaluation import BLEND_SELECTIONS

COMMANDS: dict[str, tuple[str, Callable[[ProjectPaths], object]]] = {
    "run": ("Chạy toàn bộ: kiểm định → phân tích → dự báo → dashboard", pipeline.run_pipeline),
    "validate": ("Chỉ kiểm định dữ liệu thô", pipeline.run_validation),
    "analytics": ("Dựng các bảng phân tích vào data/processed/", pipeline.run_analytics),
    "forecast": ("Backtest, dự báo 548 ngày và giải thích mô hình", pipeline.run_forecast),
    "dashboard": ("Đóng gói dữ liệu cho web/ (dùng lại kết quả dự báo đã có)", pipeline.run_dashboard),
    "sql": ("Chạy các truy vấn SQL trong sql/ và ghi kết quả vào outputs/sql/", pipeline.run_sql),
}

#: Các lệnh có chạy backtest nên nhận tuỳ chọn ``--blend-selection``.
_FORECASTING_COMMANDS = ("run", "forecast")


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="retail-forecast",
        description="Fashion Retail Forecasting — phân tích kinh doanh và dự báo doanh thu.",
    )
    parser.add_argument("--version", action="version", version=f"%(prog)s {__version__}")
    parser.add_argument(
        "--root",
        type=Path,
        default=PROJECT_ROOT,
        help="Thư mục gốc của dự án (mặc định: thư mục chứa mã nguồn này).",
    )
    parser.add_argument("-q", "--quiet", action="store_true", help="Chỉ in cảnh báo và lỗi.")
    parser.add_argument(
        "--blend-selection",
        choices=BLEND_SELECTIONS,
        default=MODEL_SETTINGS.blend_selection,
        help=(
            "Dữ liệu chọn trọng số ensemble khi chạy `run`/`forecast`: all_folds (mặc định, chấm "
            "điểm leave-one-fold-out) hoặc primary_fold (tái lập tệp dự báo của phiên bản đầu)."
        ),
    )
    commands = parser.add_subparsers(dest="command", required=True, metavar="LỆNH")
    for name, (description, _) in COMMANDS.items():
        commands.add_parser(name, help=description, description=description)
    return parser


def _configure_output(quiet: bool) -> None:
    # Console Windows mặc định không phải UTF-8; ép lại để log tiếng Việt không gây lỗi.
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8", errors="replace")
    logging.basicConfig(
        level=logging.WARNING if quiet else logging.INFO,
        format="%(asctime)s  %(message)s",
        datefmt="%H:%M:%S",
        stream=sys.stdout,
    )


def main(argv: Sequence[str] | None = None) -> int:
    """Điểm vào của CLI; trả về mã thoát (0 = thành công)."""
    args = build_parser().parse_args(argv)
    _configure_output(args.quiet)
    paths = ProjectPaths(root=args.root.resolve())
    if not paths.raw.exists():
        logging.error("Không tìm thấy thư mục dữ liệu: %s", paths.raw)
        return 2
    options = (
        {"blend_selection": args.blend_selection} if args.command in _FORECASTING_COMMANDS else {}
    )
    try:
        COMMANDS[args.command][1](paths, **options)
    except (DataValidationError, FileNotFoundError) as error:
        logging.error("%s", error)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
