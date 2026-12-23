from __future__ import annotations

from typing import Any

import numpy as np
import pandas as pd
from sklearn.ensemble import IsolationForest

from src.config.settings import Settings, settings


def detect_usage_anomalies(
    usage_df: pd.DataFrame,
    cfg: Settings = settings,
    recent_days_only: int = 7,
) -> list[dict[str, Any]]:
    """Detect abnormal shrinkage/variance using Rolling Z-Score + Isolation Forest."""
    if usage_df.empty:
        return []

    alerts: list[dict[str, Any]] = []
    global_max_date = usage_df["usage_date"].max()

    for ingredient_id, group in usage_df.groupby("ingredient_id", sort=False):
        g = group.sort_values("usage_date").copy()
        variance = g["actual_usage"].astype(float) - g["theoretical_usage"].astype(float)
        g["variance_calc"] = variance
        g["variance_ratio"] = np.where(
            g["theoretical_usage"].astype(float) > 0,
            variance / g["theoretical_usage"].astype(float),
            0.0,
        )

        # Rolling Z-Score trên lượng lệch (variance)
        window = max(7, cfg.rolling_window_days)
        rolling_mean = variance.shift(1).rolling(window=window, min_periods=5).mean()
        rolling_std = variance.shift(1).rolling(window=window, min_periods=5).std()
        z_scores = (variance - rolling_mean) / rolling_std.replace(0, np.nan)
        g["z_score"] = z_scores.fillna(0.0)

        # Isolation Forest (chỉ kích hoạt khi đủ tối thiểu 21 ngày dữ liệu)
        if len(g) >= 21 and float(variance.std()) > 0:
            iso_features = g[["theoretical_usage", "actual_usage", "variance_calc", "variance_ratio"]].fillna(0.0)
            iso = IsolationForest(
                contamination=cfg.if_contamination,
                random_state=42,
            )
            preds = iso.fit_predict(iso_features)
            scores = iso.decision_function(iso_features)
            g["if_flag"] = preds == -1
            g["if_score"] = (-scores).astype(float)  # điểm càng cao càng bất thường
        else:
            g["if_flag"] = False
            g["if_score"] = 0.0

        cutoff_date = pd.Timestamp(global_max_date) - pd.Timedelta(days=recent_days_only - 1)
        recent = g[pd.to_datetime(g["usage_date"]) >= cutoff_date]

        for _, row in recent.iterrows():
            var_qty = float(row["variance_calc"])
            z_val = float(row["z_score"])
            if_flagged = bool(row["if_flag"])
            z_flagged = z_val >= cfg.rolling_z_threshold and var_qty > 0
            if not (z_flagged or (if_flagged and var_qty > 0)):
                continue

            if z_flagged and if_flagged:
                detector = "combined"
            elif if_flagged:
                detector = "isolation_forest"
            else:
                detector = "rolling_zscore"

            severity = "critical" if (z_val >= cfg.rolling_z_threshold + 1.0 or (z_flagged and if_flagged)) else "warning"
            unit_cost = float(row["latest_unit_cost"])
            alerts.append(
                {
                    "branch_id": str(row["branch_id"]),
                    "ingredient_id": str(ingredient_id),
                    "ingredient_name": str(row["ingredient_name"]),
                    "detected_date": row["usage_date"],
                    "theoretical_usage": round(float(row["theoretical_usage"]), 4),
                    "actual_usage": round(float(row["actual_usage"]), 4),
                    "variance_qty": round(var_qty, 4),
                    "variance_cost": round(var_qty * unit_cost, 0),
                    "anomaly_score": round(max(float(row["if_score"]), abs(z_val) / 5.0), 4),
                    "z_score": round(z_val, 3),
                    "detector": detector,
                    "severity": severity,
                    "model_version": cfg.model_version,
                }
            )

    alerts.sort(key=lambda item: (item["severity"] == "critical", item["variance_cost"]), reverse=True)
    return alerts
