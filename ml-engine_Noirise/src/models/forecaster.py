from __future__ import annotations

from datetime import date, timedelta
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd
from scipy.stats import norm

from src.config.settings import Settings, settings
from src.models.cold_start_router import (
    TIER_1_BASELINE,
    TIER_2_SEASONAL,
    TIER_3_LGBM,
    route_ingredient_tier,
)
from src.preprocessing.feature_builder import (
    FEATURE_COLUMNS,
    build_next_day_feature_row,
    build_time_series_features,
)

try:
    import lightgbm as lgb
except ImportError:  # pragma: no cover - optional at syntax-check time
    lgb = None


def _branch_artifact_dir(branch_id: str, cfg: Settings = settings) -> Path:
    path = cfg.artifacts_dir / branch_id
    path.mkdir(parents=True, exist_ok=True)
    return path


def _artifact_path(branch_id: str, ingredient_id: str, cfg: Settings = settings) -> Path:
    return _branch_artifact_dir(branch_id, cfg) / f"lgbm_quantile_{ingredient_id}.joblib"


def compute_newsvendor_safety_stock(
    std_demand: float,
    service_level: float = 0.90,
) -> float:
    """Calculate Newsvendor / Critical-Fractile safety stock buffer."""
    z = float(norm.ppf(min(max(service_level, 0.50), 0.99)))
    return max(0.0, round(z * max(std_demand, 0.0), 4))


def _baseline_forecast(
    values: np.ndarray,
    horizon_days: int,
    start_date: date,
    service_level: float,
) -> list[dict[str, Any]]:
    if len(values) == 0:
        median = 0.0
        std = 0.0
    else:
        median = float(np.median(values))
        std = float(np.std(values)) if len(values) >= 2 else median * 0.2
    safety = compute_newsvendor_safety_stock(std, service_level)
    p10 = max(0.0, median - 1.28 * std)
    p90 = max(median, median + 1.28 * std)
    return [
        {
            "forecast_date": start_date + timedelta(days=offset),
            "predicted_p10": round(p10, 4),
            "predicted_p50": round(median, 4),
            "predicted_p90": round(p90, 4),
            "safety_stock": round(safety, 4),
        }
        for offset in range(1, horizon_days + 1)
    ]


def _seasonal_moving_avg_forecast(
    history_df: pd.DataFrame,
    horizon_days: int,
    start_date: date,
    service_level: float,
) -> list[dict[str, Any]]:
    g = history_df.sort_values("usage_date").copy()
    dt = pd.to_datetime(g["usage_date"])
    g["dow"] = dt.dt.dayofweek
    overall_median = float(g["clean_usage"].median()) if not g.empty else 0.0
    overall_std = float(g["clean_usage"].std()) if len(g) >= 2 else overall_median * 0.2
    if np.isnan(overall_std):
        overall_std = 0.0

    dow_stats = (
        g.groupby("dow")["clean_usage"]
        .agg(["median", "std", "count"])
        .to_dict(orient="index")
    )
    results: list[dict[str, Any]] = []
    for offset in range(1, horizon_days + 1):
        target_dt = start_date + timedelta(days=offset)
        stat = dow_stats.get(target_dt.weekday())
        if stat and stat["count"] >= 2:
            p50 = float(stat["median"])
            std = float(stat["std"]) if pd.notna(stat["std"]) else overall_std
        else:
            p50 = overall_median
            std = overall_std
        safety = compute_newsvendor_safety_stock(std, service_level)
        results.append(
            {
                "forecast_date": target_dt,
                "predicted_p10": round(max(0.0, p50 - 1.28 * std), 4),
                "predicted_p50": round(max(0.0, p50), 4),
                "predicted_p90": round(max(p50, p50 + 1.28 * std), 4),
                "safety_stock": round(safety, 4),
            }
        )
    return results


def train_quantile_models_for_ingredient(
    history_df: pd.DataFrame,
    branch_id: str,
    ingredient_id: str,
    cfg: Settings = settings,
) -> dict[str, Any] | None:
    """Train LightGBM quantile models (p10, p50, p90) and persist to artifacts/."""
    if lgb is None:
        return None
    featured = build_time_series_features(history_df, target_col="clean_usage")
    train_df = featured.dropna(subset=["lag_1", "lag_7", "lag_14", "target"])
    if len(train_df) < 30:
        return None

    X = train_df[FEATURE_COLUMNS]
    y = train_df["target"].astype(float)
    quantiles = {
        "p10": cfg.quantile_lower,
        "p50": cfg.quantile_median,
        "p90": cfg.quantile_upper,
    }
    models: dict[str, Any] = {}
    for key, alpha in quantiles.items():
        model = lgb.LGBMRegressor(
            objective="quantile",
            alpha=alpha,
            n_estimators=120,
            learning_rate=0.05,
            num_leaves=15,
            min_child_samples=8,
            subsample=0.85,
            colsample_bytree=0.85,
            random_state=42,
            verbose=-1,
        )
        model.fit(X, y)
        models[key] = model

    artifact_path = _artifact_path(branch_id, ingredient_id, cfg)
    bundle = {
        "models": models,
        "feature_columns": FEATURE_COLUMNS,
        "model_version": cfg.model_version,
        "trained_rows": len(train_df),
    }
    joblib.dump(bundle, artifact_path)
    return bundle


def _load_or_train_bundle(
    history_df: pd.DataFrame,
    branch_id: str,
    ingredient_id: str,
    cfg: Settings = settings,
    force_retrain: bool = False,
) -> dict[str, Any] | None:
    path = _artifact_path(branch_id, ingredient_id, cfg)
    if path.exists() and not force_retrain:
        return joblib.load(path)
    return train_quantile_models_for_ingredient(history_df, branch_id, ingredient_id, cfg)


def forecast_ingredient(
    history_df: pd.DataFrame,
    branch_id: str,
    ingredient_id: str,
    ingredient_name: str,
    current_stock: float,
    horizon_days: int | None = None,
    cfg: Settings = settings,
    force_retrain: bool = False,
) -> tuple[list[dict[str, Any]], str]:
    """Generate quantile demand forecast and recommended order quantity for one ingredient."""
    horizon = horizon_days or cfg.forecast_horizon_days
    g = history_df.sort_values("usage_date").copy()
    clean_days = int((~g["is_outlier"]).sum()) if "is_outlier" in g.columns else len(g)
    start_date: date = g["usage_date"].max()
    decision = route_ingredient_tier(ingredient_id, clean_days, cfg)
    tier_used = decision.tier

    if tier_used == TIER_1_BASELINE:
        rows = _baseline_forecast(
            g["clean_usage"].to_numpy(dtype=float),
            horizon,
            start_date,
            cfg.service_level_default,
        )
    elif tier_used == TIER_2_SEASONAL:
        rows = _seasonal_moving_avg_forecast(
            g,
            horizon,
            start_date,
            cfg.service_level_default,
        )
    else:
        bundle = _load_or_train_bundle(g, branch_id, ingredient_id, cfg, force_retrain=force_retrain)
        if bundle is None:
            tier_used = TIER_2_SEASONAL
            rows = _seasonal_moving_avg_forecast(
                g,
                horizon,
                start_date,
                cfg.service_level_default,
            )
        else:
            models = bundle["models"]
            rolling_history = g[["usage_date", "clean_usage"]].copy()
            recent_std = float(g["clean_usage"].tail(14).std()) if len(g) >= 2 else 0.0
            if np.isnan(recent_std):
                recent_std = 0.0
            safety = compute_newsvendor_safety_stock(recent_std, cfg.service_level_default)

            rows = []
            for offset in range(1, horizon + 1):
                target_dt = start_date + timedelta(days=offset)
                feat_row = build_next_day_feature_row(rolling_history, target_dt, target_col="clean_usage")
                X_pred = pd.DataFrame([feat_row])[FEATURE_COLUMNS]
                p10 = max(0.0, float(models["p10"].predict(X_pred)[0]))
                p50 = max(p10, float(models["p50"].predict(X_pred)[0]))
                p90 = max(p50, float(models["p90"].predict(X_pred)[0]))
                rows.append(
                    {
                        "forecast_date": target_dt,
                        "predicted_p10": round(p10, 4),
                        "predicted_p50": round(p50, 4),
                        "predicted_p90": round(p90, 4),
                        "safety_stock": round(safety, 4),
                    }
                )
                rolling_history = pd.concat(
                    [
                        rolling_history,
                        pd.DataFrame([{"usage_date": target_dt, "clean_usage": p50}]),
                    ],
                    ignore_index=True,
                )

    total_p50 = sum(r["predicted_p50"] for r in rows)
    target_stock = total_p50 + (rows[-1]["safety_stock"] if rows else 0.0)
    recommended_total_order = max(0.0, round(target_stock - max(current_stock, 0.0), 4))

    for idx, row in enumerate(rows):
        row["branch_id"] = branch_id
        row["ingredient_id"] = ingredient_id
        row["ingredient_name"] = ingredient_name
        row["recommended_order_qty"] = recommended_total_order if idx == 0 else 0.0
        row["tier_used"] = tier_used
        row["model_version"] = cfg.model_version

    return rows, tier_used
