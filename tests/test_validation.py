"""Kiểm định dữ liệu: pipeline phải dừng sớm khi đầu vào/đầu ra vi phạm giả định."""

from __future__ import annotations

import numpy as np
import pandas as pd
import pytest

from retail_forecasting.data import (
    DataValidationError,
    validate_sales,
    validate_submission,
)
from retail_forecasting.data.validation import validate_submission_template


def test_valid_sales_pass_and_are_sorted(sales):
    shuffled = sales.sample(frac=1, random_state=0)
    validated = validate_sales(shuffled)
    assert validated["Date"].is_monotonic_increasing
    assert len(validated) == len(sales)


def test_wrong_schema_is_rejected(sales):
    with pytest.raises(DataValidationError, match="đúng các cột"):
        validate_sales(sales.rename(columns={"COGS": "Cost"}))


def test_duplicate_dates_are_rejected(sales):
    duplicated = pd.concat([sales, sales.iloc[[5]]], ignore_index=True)
    with pytest.raises(DataValidationError, match="trùng"):
        validate_sales(duplicated)


def test_missing_values_are_rejected(sales):
    sales.loc[10, "Revenue"] = np.nan
    with pytest.raises(DataValidationError, match="thiếu giá trị"):
        validate_sales(sales)


@pytest.mark.parametrize("bad_value", [0.0, -1.0])
def test_non_positive_targets_are_rejected(sales, bad_value):
    sales.loc[10, "COGS"] = bad_value
    with pytest.raises(DataValidationError, match="dương"):
        validate_sales(sales)


def test_gaps_in_the_daily_series_are_rejected(sales):
    with pytest.raises(DataValidationError, match="liên tục"):
        validate_sales(sales.drop(index=100))


def test_template_must_cover_the_full_horizon(template):
    assert validate_submission_template(template) is template
    with pytest.raises(DataValidationError, match="548"):
        validate_submission_template(template.iloc[:-1])


def test_valid_submission_passes(template):
    submission = template.assign(Revenue=100.0, COGS=80.0)
    validate_submission(submission, template)


def test_submission_with_other_dates_is_rejected(template):
    submission = template.assign(Revenue=100.0, COGS=80.0)
    submission["Date"] = submission["Date"] + pd.Timedelta(days=1)
    with pytest.raises(DataValidationError, match="không khớp"):
        validate_submission(submission, template)


@pytest.mark.parametrize(("bad_value", "message"), [(np.nan, "NaN"), (-5.0, "âm")])
def test_submission_with_invalid_values_is_rejected(template, bad_value, message):
    submission = template.assign(Revenue=100.0, COGS=80.0)
    submission.loc[3, "Revenue"] = bad_value
    with pytest.raises(DataValidationError, match=message):
        validate_submission(submission, template)
