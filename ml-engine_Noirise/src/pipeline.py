from __future__ import annotations

import json
from collections import Counter
from datetime import datetime
from typing import Any

from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session

from src.config.settings import Settings, settings
from src.connectors.db import create_db_engine
from src.connectors.ml_tables import (
    MLAnomalyAlert,
    MLComboSuggestion,
    MLForecast,
    MLModelRun,
    ensure_ml_tables,
)
from src.models.anomaly import detect_usage_anomalies
from src.models.combo_optimizer import optimize_expiring_combos
from src.models.forecaster import forecast_ingredient
from src.preprocessing.outlier_filter import filter_outliers
from src.preprocessing.usage_loader import (
    fetch_active_menu_recipes,
    fetch_branch_ids,
    fetch_daily_usage,
    fetch_expiring_lots,
)


def _execute_branch_pipeline(
    engine: Engine,
    branch_id: str,
    run_mode: str,
    cfg: Settings,
) -> dict[str, Any]:
    with Session(engine) as session:
        run_record = MLModelRun(
            branch_id=branch_id,
            run_mode=run_mode,
            model_version=cfg.model_version,
            status="running",
            started_at=datetime.utcnow(),
        )
        session.add(run_record)
        session.commit()
        session.refresh(run_record)
        run_id = run_record.id

    try:
        usage_df = fetch_daily_usage(engine, branch_id, lookback_days=210)
        tier_counter: Counter[str] = Counter()
        forecast_rows: list[dict[str, Any]] = []
        anomaly_rows: list[dict[str, Any]] = []

        if not usage_df.empty:
            filtered = filter_outliers(
                usage_df,
                value_col="theoretical_usage",
                discount_threshold=cfg.discount_outlier_threshold,
                modified_z_threshold=cfg.modified_z_threshold,
            )
            for ing_id, group in filtered.groupby("ingredient_id", sort=False):
                meta = group.iloc[-1]
                rows, tier_used = forecast_ingredient(
                    history_df=group,
                    branch_id=branch_id,
                    ingredient_id=str(ing_id),
                    ingredient_name=str(meta["ingredient_name"]),
                    current_stock=float(meta["current_stock"]),
                    horizon_days=cfg.forecast_horizon_days,
                    cfg=cfg,
                    force_retrain=(run_mode == "weekly"),
                )
                tier_counter[tier_used] += 1
                forecast_rows.extend(rows)

            anomaly_rows = detect_usage_anomalies(filtered, cfg=cfg, recent_days_only=7)

        expiring_lots = fetch_expiring_lots(engine, branch_id, within_days=cfg.expiry_alert_days)
        active_recipes = fetch_active_menu_recipes(engine, branch_id)
        combo_rows = optimize_expiring_combos(expiring_lots, active_recipes, branch_id, cfg=cfg)

        with Session(engine) as session:
            for item in forecast_rows:
                session.add(MLForecast(run_id=run_id, **item))
            for item in anomaly_rows:
                session.add(MLAnomalyAlert(run_id=run_id, **item))
            for item in combo_rows:
                session.add(MLComboSuggestion(run_id=run_id, **item))

            run_db = session.get(MLModelRun, run_id)
            if run_db is not None:
                run_db.status = "completed"
                run_db.finished_at = datetime.utcnow()
                run_db.tier_summary = json.dumps(dict(tier_counter), ensure_ascii=False)
                run_db.metrics_json = json.dumps(
                    {
                        "forecasts_written": len(forecast_rows),
                        "anomalies_written": len(anomaly_rows),
                        "combos_written": len(combo_rows),
                    },
                    ensure_ascii=False,
                )
                session.add(run_db)
            session.commit()

        return {
            "branch_id": branch_id,
            "run_id": run_id,
            "status": "completed",
            "tiers": dict(tier_counter),
            "forecasts": len(forecast_rows),
            "anomalies": len(anomaly_rows),
            "combos": len(combo_rows),
        }
    except Exception as exc:
        with Session(engine) as session:
            run_db = session.get(MLModelRun, run_id)
            if run_db is not None:
                run_db.status = "failed"
                run_db.finished_at = datetime.utcnow()
                run_db.error_message = str(exc)
                session.add(run_db)
                session.commit()
        raise


def run_daily_predict(
    database_url: str | None = None,
    branch_id: str | None = None,
    cfg: Settings = settings,
) -> list[dict[str, Any]]:
    engine = create_db_engine(database_url)
    ensure_ml_tables(engine)
    targets = [branch_id] if branch_id else fetch_branch_ids(engine)
    return [_execute_branch_pipeline(engine, b_id, "daily", cfg) for b_id in targets]


def run_weekly_retrain(
    database_url: str | None = None,
    branch_id: str | None = None,
    cfg: Settings = settings,
) -> list[dict[str, Any]]:
    engine = create_db_engine(database_url)
    ensure_ml_tables(engine)
    targets = [branch_id] if branch_id else fetch_branch_ids(engine)
    return [_execute_branch_pipeline(engine, b_id, "weekly", cfg) for b_id in targets]
