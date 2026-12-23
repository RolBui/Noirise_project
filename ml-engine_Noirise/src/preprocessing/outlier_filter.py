from __future__ import annotations

import numpy as np
import pandas as pd


def compute_modified_z_score(series: pd.Series) -> pd.Series:
    """Compute Iglewicz & Hoaglin Modified Z-Score using MAD."""
    values = series.astype(float)
    median = float(values.median())
    mad = float(np.median(np.abs(values - median)))
    if mad == 0:
        return pd.Series(0.0, index=series.index)
    return 0.6745 * (values - median) / mad


def filter_outliers(
    df: pd.DataFrame,
    value_col: str = "theoretical_usage",
    discount_threshold: float = 0.25,
    modified_z_threshold: float = 3.5,
) -> pd.DataFrame:
    """Flag opening/promotion spike days and create a winsorized clean series.

    Produces:
      - `is_promo_outlier`: True when pos_discount_ratio >= threshold
      - `is_stat_outlier`: True when |modified_z| > threshold
      - `is_outlier`: union of both flags
      - `clean_usage`: median-winsorized demand safe for forecasting
    """
    if df.empty:
        out = df.copy()
        out["is_promo_outlier"] = False
        out["is_stat_outlier"] = False
        out["is_outlier"] = False
        out["clean_usage"] = 0.0
        return out

    result_frames: list[pd.DataFrame] = []
    for _, group in df.groupby("ingredient_id", sort=False):
        g = group.sort_values("usage_date").copy()
        values = g[value_col].astype(float)
        mod_z = compute_modified_z_score(values)
        discount_ratio = (
            g["pos_discount_ratio"].astype(float)
            if "pos_discount_ratio" in g.columns
            else pd.Series(0.0, index=g.index)
        )

        g["is_promo_outlier"] = discount_ratio >= discount_threshold
        g["is_stat_outlier"] = mod_z.abs() > modified_z_threshold
        g["is_outlier"] = g["is_promo_outlier"] | g["is_stat_outlier"]

        non_outliers = values[~g["is_outlier"]]
        if not non_outliers.empty:
            fallback_median = float(non_outliers.median())
            upper_cap = float(np.percentile(non_outliers, 95))
            lower_cap = float(np.percentile(non_outliers, 5))
        else:
            fallback_median = float(values.median())
            upper_cap = float(values.max())
            lower_cap = float(values.min())

        clean = values.clip(lower=lower_cap, upper=upper_cap)
        clean = clean.where(~g["is_promo_outlier"], fallback_median)
        g["clean_usage"] = clean.clip(lower=0.0)
        result_frames.append(g)

    return pd.concat(result_frames, ignore_index=True)
