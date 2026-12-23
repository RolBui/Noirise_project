from __future__ import annotations

from typing import Any

import numpy as np
import pandas as pd

from src.config.settings import Settings, settings
from src.evaluation.metrics import mae, pinball_loss, rmse, wmape
from src.models.forecaster import forecast_ingredient
from src.preprocessing.outlier_filter import filter_outliers


def run_walk_forward_backtest(
    usage_df: pd.DataFrame,
    test_days: int = 30,
    cfg: Settings = settings,
    dataset_label: str = "synthetic",
) -> dict[str, Any]:
    """Compare Naive Moving Avg vs Cold-Start ML Router using strict walk-forward splits.

    Note: Results from synthetic CSV data validate pipeline correctness only and
    must not be reported as production restaurant accuracy.
    """
    if usage_df.empty:
        return {"dataset_label": dataset_label, "status": "no_data"}

    filtered = filter_outliers(
        usage_df,
        value_col="theoretical_usage",
        discount_threshold=cfg.discount_outlier_threshold,
        modified_z_threshold=cfg.modified_z_threshold,
    )

    naive_true: list[float] = []
    naive_pred: list[float] = []
    ml_true: list[float] = []
    ml_p10: list[float] = []
    ml_p50: list[float] = []
    ml_p90: list[float] = []

    for ing_id, group in filtered.groupby("ingredient_id", sort=False):
        g = group.sort_values("usage_date").reset_index(drop=True)
        if len(g) < test_days + 21:
            continue

        split_idx = len(g) - test_days
        for step in range(split_idx, len(g)):
            history = g.iloc[:step].copy()
            actual = float(g.iloc[step]["theoretical_usage"])
            naive_val = float(history["theoretical_usage"].tail(7).mean())
            naive_true.append(actual)
            naive_pred.append(naive_val)

            rows, _ = forecast_ingredient(
                history_df=history,
                branch_id=str(history.iloc[-1]["branch_id"]),
                ingredient_id=str(ing_id),
                ingredient_name=str(history.iloc[-1]["ingredient_name"]),
                current_stock=float(history.iloc[-1]["current_stock"]),
                horizon_days=1,
                cfg=cfg,
                force_retrain=(step == split_idx),
            )
            if rows:
                ml_true.append(actual)
                ml_p10.append(rows[0]["predicted_p10"])
                ml_p50.append(rows[0]["predicted_p50"])
                ml_p90.append(rows[0]["predicted_p90"])

    y_naive = np.array(naive_true)
    p_naive = np.array(naive_pred)
    y_ml = np.array(ml_true)
    p10 = np.array(ml_p10)
    p50 = np.array(ml_p50)
    p90 = np.array(ml_p90)

    return {
        "dataset_label": dataset_label,
        "test_days": test_days,
        "samples": int(len(y_ml)),
        "moving_avg_7d": {
            "mae": round(mae(y_naive, p_naive), 4),
            "rmse": round(rmse(y_naive, p_naive), 4),
            "wmape_percent": round(wmape(y_naive, p_naive), 2),
        },
        "ml_cold_start_router": {
            "mae": round(mae(y_ml, p50), 4),
            "rmse": round(rmse(y_ml, p50), 4),
            "wmape_percent": round(wmape(y_ml, p50), 2),
            "pinball_p10": round(pinball_loss(y_ml, p10, cfg.quantile_lower), 4),
            "pinball_p50": round(pinball_loss(y_ml, p50, cfg.quantile_median), 4),
            "pinball_p90": round(pinball_loss(y_ml, p90, cfg.quantile_upper), 4),
        },
    }
