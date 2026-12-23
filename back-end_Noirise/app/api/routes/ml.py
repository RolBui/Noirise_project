from __future__ import annotations

import json
from typing import Any

from fastapi import APIRouter, Depends
from sqlalchemy import inspect, text
from sqlalchemy.orm import Session

from app.core.auth import AuthenticatedUser, require_any_permission
from app.db.session import get_db
from app.services import get_default_branch

router = APIRouter()


def _context_branch_id(context: AuthenticatedUser, db: Session) -> str:
    return context.branch_id or get_default_branch(db).id


def _has_table(db: Session, table_name: str) -> bool:
    bind = db.get_bind()
    return inspect(bind).has_table(table_name)


def _safe_json_loads(raw: str | None) -> dict[str, Any] | list[Any]:
    if not raw:
        return {}
    try:
        return json.loads(raw)
    except Exception:
        return {}


def _latest_completed_run(db: Session, branch_id: str) -> dict[str, Any] | None:
    if not _has_table(db, "ml_model_runs"):
        return None
    row = db.execute(
        text(
            """
            SELECT
                id,
                branch_id,
                run_mode,
                model_version,
                status,
                tier_summary,
                metrics_json,
                started_at,
                finished_at,
                error_message
            FROM ml_model_runs
            WHERE branch_id = :branch_id
              AND status = 'completed'
            ORDER BY COALESCE(finished_at, started_at) DESC
            LIMIT 1
            """
        ),
        {"branch_id": branch_id},
    ).mappings().first()
    if not row:
        return None
    return {
        "id": row["id"],
        "branch_id": row["branch_id"],
        "run_mode": row["run_mode"],
        "model_version": row["model_version"],
        "status": row["status"],
        "tier_summary": _safe_json_loads(row["tier_summary"]),
        "metrics": _safe_json_loads(row["metrics_json"]),
        "started_at": row["started_at"].isoformat() if row["started_at"] else None,
        "finished_at": row["finished_at"].isoformat() if row["finished_at"] else None,
        "error_message": row["error_message"],
    }


@router.get("/runs/latest")
def get_latest_ml_run(
    context: AuthenticatedUser = Depends(
        require_any_permission("reports.view", "inventory.view")
    ),
    db: Session = Depends(get_db),
) -> dict[str, Any] | None:
    branch_id = _context_branch_id(context, db)
    return _latest_completed_run(db, branch_id)


@router.get("/forecasts")
def list_ml_forecasts(
    context: AuthenticatedUser = Depends(
        require_any_permission("reports.view", "inventory.view")
    ),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    branch_id = _context_branch_id(context, db)
    if not _has_table(db, "ml_forecasts"):
        return []
    latest_run = _latest_completed_run(db, branch_id)
    if not latest_run:
        return []
    rows = db.execute(
        text(
            """
            SELECT
                ingredient_id,
                ingredient_name,
                COUNT(*) AS horizon_days,
                ROUND(CAST(SUM(predicted_p10) AS numeric), 2) AS total_p10,
                ROUND(CAST(SUM(predicted_p50) AS numeric), 2) AS total_p50,
                ROUND(CAST(SUM(predicted_p90) AS numeric), 2) AS total_p90,
                MAX(safety_stock) AS safety_stock,
                MAX(recommended_order_qty) AS recommended_order_qty,
                MAX(tier_used) AS tier_used,
                MAX(model_version) AS model_version,
                MAX(created_at) AS run_at
            FROM ml_forecasts
            WHERE branch_id = :branch_id
              AND run_id = :run_id
            GROUP BY ingredient_id, ingredient_name
            ORDER BY recommended_order_qty DESC, ingredient_name ASC
            """
        ),
        {"branch_id": branch_id, "run_id": latest_run["id"]},
    ).mappings().all()
    return [
        {
            "ingredient_id": r["ingredient_id"],
            "ingredient_name": r["ingredient_name"],
            "horizon_days": int(r["horizon_days"] or 0),
            "total_p10": float(r["total_p10"] or 0),
            "total_p50": float(r["total_p50"] or 0),
            "total_p90": float(r["total_p90"] or 0),
            "safety_stock": float(r["safety_stock"] or 0),
            "recommended_order_qty": float(r["recommended_order_qty"] or 0),
            "tier_used": r["tier_used"] or "tier_1_baseline",
            "model_version": r["model_version"] or "v1.0.0",
            "run_at": r["run_at"].isoformat() if r["run_at"] else None,
        }
        for r in rows
    ]


@router.get("/anomalies")
def list_ml_anomalies(
    context: AuthenticatedUser = Depends(
        require_any_permission("reports.view", "inventory.view")
    ),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    branch_id = _context_branch_id(context, db)
    if not _has_table(db, "ml_anomaly_alerts"):
        return []
    latest_run = _latest_completed_run(db, branch_id)
    if not latest_run:
        return []
    rows = db.execute(
        text(
            """
            SELECT
                id,
                ingredient_id,
                ingredient_name,
                detected_date,
                theoretical_usage,
                actual_usage,
                variance_qty,
                variance_cost,
                anomaly_score,
                z_score,
                detector,
                severity,
                is_resolved,
                model_version,
                created_at
            FROM ml_anomaly_alerts
            WHERE branch_id = :branch_id
              AND run_id = :run_id
              AND is_resolved = FALSE
            ORDER BY
                CASE WHEN severity = 'critical' THEN 0 ELSE 1 END,
                variance_cost DESC,
                detected_date DESC
            """
        ),
        {"branch_id": branch_id, "run_id": latest_run["id"]},
    ).mappings().all()
    return [
        {
            "id": r["id"],
            "ingredient_id": r["ingredient_id"],
            "ingredient_name": r["ingredient_name"],
            "detected_date": r["detected_date"].isoformat() if r["detected_date"] else None,
            "theoretical_usage": float(r["theoretical_usage"] or 0),
            "actual_usage": float(r["actual_usage"] or 0),
            "variance_qty": float(r["variance_qty"] or 0),
            "variance_cost": float(r["variance_cost"] or 0),
            "anomaly_score": float(r["anomaly_score"] or 0),
            "z_score": float(r["z_score"] or 0),
            "detector": r["detector"] or "rolling_zscore",
            "severity": r["severity"] or "warning",
            "is_resolved": bool(r["is_resolved"]),
            "model_version": r["model_version"] or "v1.0.0",
            "created_at": r["created_at"].isoformat() if r["created_at"] else None,
        }
        for r in rows
    ]


@router.get("/combo-suggestions")
def list_ml_combo_suggestions(
    context: AuthenticatedUser = Depends(
        require_any_permission("reports.view", "inventory.view")
    ),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    branch_id = _context_branch_id(context, db)
    if not _has_table(db, "ml_combo_suggestions"):
        return []
    latest_run = _latest_completed_run(db, branch_id)
    if not latest_run:
        return []
    rows = db.execute(
        text(
            """
            SELECT
                id,
                combo_title,
                items_json,
                target_ingredients_json,
                estimated_cost,
                suggested_price,
                estimated_saved_waste_value,
                priority_rank,
                model_version,
                created_at
            FROM ml_combo_suggestions
            WHERE branch_id = :branch_id
              AND run_id = :run_id
            ORDER BY priority_rank ASC
            """
        ),
        {"branch_id": branch_id, "run_id": latest_run["id"]},
    ).mappings().all()
    return [
        {
            "id": r["id"],
            "combo_title": r["combo_title"],
            "items": _safe_json_loads(r["items_json"]),
            "target_ingredients": _safe_json_loads(r["target_ingredients_json"]),
            "estimated_cost": float(r["estimated_cost"] or 0),
            "suggested_price": float(r["suggested_price"] or 0),
            "estimated_saved_waste_value": float(r["estimated_saved_waste_value"] or 0),
            "priority_rank": int(r["priority_rank"] or 1),
            "model_version": r["model_version"] or "v1.0.0",
            "created_at": r["created_at"].isoformat() if r["created_at"] else None,
        }
        for r in rows
    ]
