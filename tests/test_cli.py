"""Giao diện dòng lệnh: mã thoát rõ ràng cho từng tình huống."""

from __future__ import annotations

import pytest

from retail_forecasting import __version__
from retail_forecasting.cli import COMMANDS, build_parser, main


def test_pipeline_stages_are_exposed_as_commands():
    assert list(COMMANDS) == ["run", "validate", "analytics", "forecast", "dashboard", "sql"]


def test_blend_selection_defaults_to_all_folds_and_rejects_unknown_values(capsys):
    assert build_parser().parse_args(["forecast"]).blend_selection == "all_folds"
    legacy = build_parser().parse_args(["--blend-selection", "primary_fold", "forecast"])
    assert legacy.blend_selection == "primary_fold"
    with pytest.raises(SystemExit) as error:
        build_parser().parse_args(["--blend-selection", "best_fold", "forecast"])
    assert error.value.code == 2
    assert "best_fold" in capsys.readouterr().err


def test_a_command_is_required():
    with pytest.raises(SystemExit) as error:
        build_parser().parse_args([])
    assert error.value.code == 2


def test_version_flag(capsys):
    with pytest.raises(SystemExit) as error:
        main(["--version"])
    assert error.value.code == 0
    assert __version__ in capsys.readouterr().out


def test_missing_data_directory_returns_exit_code_2(tmp_path):
    assert main(["--root", str(tmp_path), "--quiet", "validate"]) == 2


def test_invalid_data_returns_exit_code_1(tmp_path):
    raw = tmp_path / "data" / "raw"
    raw.mkdir(parents=True)
    (raw / "sales.csv").write_text(
        "Date,Revenue,COGS\n2022-01-01,100,80\n2022-01-03,100,80\n", encoding="utf-8"
    )
    # Chuỗi ngày bị thủng (thiếu 02/01) → DataValidationError → mã thoát 1.
    assert main(["--root", str(tmp_path), "--quiet", "validate"]) == 1


@pytest.mark.data
def test_validate_succeeds_on_the_real_data(project_paths):
    assert main(["--root", str(project_paths.root), "--quiet", "validate"]) == 0
