from __future__ import annotations

import numpy as np
import pandas as pd

FEATURE_COLUMNS = [
    "day_of_week",
    "is_weekend",
    "day_of_month",
    "month",
    "lag_1",
    "lag_7",
    "lag_14",
    "rolling_mean_7",
    "rolling_median_7",
    "rolling_mean_14",
    "rolling_std_14",
    "pos_discount_ratio",
]


def build_time_series_features(
    df: pd.DataFrame,
    target_col: str = "clean_usage",
) -> pd.DataFrame:
    """Create leak-free lag, calendar, and rolling features per ingredient."""
    if df.empty:
        return df.copy()

    frames: list[pd.DataFrame] = []
    for _, group in df.groupby("ingredient_id", sort=False):
        g = group.sort_values("usage_date").copy()
        dt = pd.to_datetime(g["usage_date"])
        g["day_of_week"] = dt.dt.dayofweek.astype(int)
        g["is_weekend"] = (g["day_of_week"] >= 5).astype(int)
        g["day_of_month"] = dt.dt.day.astype(int)
        g["month"] = dt.dt.month.astype(int)

        shifted = g[target_col].astype(float).shift(1)
        g["lag_1"] = g[target_col].astype(float).shift(1)
        g["lag_7"] = g[target_col].astype(float).shift(7)
        g["lag_14"] = g[target_col].astype(float).shift(14)

        g["rolling_mean_7"] = shifted.rolling(window=7, min_periods=1).mean()
        g["rolling_median_7"] = shifted.rolling(window=7, min_periods=1).median()
        g["rolling_mean_14"] = shifted.rolling(window=14, min_periods=1).mean()
        g["rolling_std_14"] = shifted.rolling(window=14, min_periods=2).std().fillna(0.0)

        if "pos_discount_ratio" not in g.columns:
            g["pos_discount_ratio"] = 0.0
        g["target"] = g[target_col].astype(float)
        frames.append(g)

    out = pd.concat(frames, ignore_index=True)
    return out.replace([np.inf, -np.inf], np.nan)


def build_next_day_feature_row(
    history_df: pd.DataFrame,
    target_date,
    target_col: str = "clean_usage",
) -> dict[str, float]:
    """Build a single feature dictionary for forecasting `target_date` from past history."""
    values = history_df.sort_values("usage_date")[target_col].astype(float).tolist()
    dt = pd.Timestamp(target_date)
    day_of_week = int(dt.dayofweek)
    last_7 = values[-7:] if values else [0.0]
    last_14 = values[-14:] if values else [0.0]

    return {
        "day_of_week": float(day_of_week),
        "is_weekend": float(1 if day_of_week >= 5 else 0),
        "day_of_month": float(dt.day),
        "month": float(dt.month),
        "lag_1": float(values[-1]) if len(values) >= 1 else 0.0,
        "lag_7": float(values[-7]) if len(values) >= 7 else (float(values[-1]) if values else 0.0),
        "lag_14": float(values[-14]) if len(values) >= 14 else (float(values[-1]) if values else 0.0),
        "rolling_mean_7": float(np.mean(last_7)),
        "rolling_median_7": float(np.median(last_7)),
        "rolling_mean_14": float(np.mean(last_14)),
        "rolling_std_14": float(np.std(last_14)) if len(last_14) >= 2 else 0.0,
        "pos_discount_ratio": 0.0,
    }
