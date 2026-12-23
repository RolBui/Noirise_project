from __future__ import annotations

from datetime import date, datetime
from uuid import uuid4

from sqlalchemy import (
    Boolean,
    Date,
    DateTime,
    Float,
    Index,
    Integer,
    String,
    Text,
)
from sqlalchemy.engine import Engine
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


def _new_id() -> str:
    return str(uuid4())


class MLBase(DeclarativeBase):
    """Declarative base dedicated to ML output tables only.

    Core operational tables owned by back-end_Noirise are never modified here.
    """


class MLModelRun(MLBase):
    __tablename__ = "ml_model_runs"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_new_id)
    branch_id: Mapped[str] = mapped_column(String(36), nullable=False, index=True)
    run_mode: Mapped[str] = mapped_column(String(32), nullable=False)  # daily | weekly
    model_version: Mapped[str] = mapped_column(String(40), nullable=False)
    status: Mapped[str] = mapped_column(String(24), default="running")  # running | completed | failed
    tier_summary: Mapped[str | None] = mapped_column(Text)  # JSON summary
    metrics_json: Mapped[str | None] = mapped_column(Text)  # JSON metrics
    started_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    finished_at: Mapped[datetime | None] = mapped_column(DateTime)
    error_message: Mapped[str | None] = mapped_column(Text)


class MLForecast(MLBase):
    __tablename__ = "ml_forecasts"
    __table_args__ = (
        Index(
            "ix_ml_forecasts_branch_date_ing",
            "branch_id",
            "forecast_date",
            "ingredient_id",
        ),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_new_id)
    run_id: Mapped[str] = mapped_column(String(36), nullable=False, index=True)
    branch_id: Mapped[str] = mapped_column(String(36), nullable=False, index=True)
    ingredient_id: Mapped[str] = mapped_column(String(36), nullable=False, index=True)
    ingredient_name: Mapped[str] = mapped_column(String(160), nullable=False)
    forecast_date: Mapped[date] = mapped_column(Date, nullable=False)
    predicted_p10: Mapped[float] = mapped_column(Float, nullable=False)
    predicted_p50: Mapped[float] = mapped_column(Float, nullable=False)
    predicted_p90: Mapped[float] = mapped_column(Float, nullable=False)
    safety_stock: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    recommended_order_qty: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    tier_used: Mapped[str] = mapped_column(String(32), nullable=False)  # tier_1_baseline | tier_2_seasonal | tier_3_lgbm
    model_version: Mapped[str] = mapped_column(String(40), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class MLAnomalyAlert(MLBase):
    __tablename__ = "ml_anomaly_alerts"
    __table_args__ = (
        Index("ix_ml_anomalies_branch_date", "branch_id", "detected_date"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_new_id)
    run_id: Mapped[str] = mapped_column(String(36), nullable=False, index=True)
    branch_id: Mapped[str] = mapped_column(String(36), nullable=False, index=True)
    ingredient_id: Mapped[str] = mapped_column(String(36), nullable=False, index=True)
    ingredient_name: Mapped[str] = mapped_column(String(160), nullable=False)
    detected_date: Mapped[date] = mapped_column(Date, nullable=False)
    theoretical_usage: Mapped[float] = mapped_column(Float, nullable=False)
    actual_usage: Mapped[float] = mapped_column(Float, nullable=False)
    variance_qty: Mapped[float] = mapped_column(Float, nullable=False)
    variance_cost: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    anomaly_score: Mapped[float] = mapped_column(Float, nullable=False)
    z_score: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    detector: Mapped[str] = mapped_column(String(40), nullable=False)  # isolation_forest | rolling_zscore | combined
    severity: Mapped[str] = mapped_column(String(24), nullable=False)  # warning | critical
    is_resolved: Mapped[bool] = mapped_column(Boolean, default=False)
    model_version: Mapped[str] = mapped_column(String(40), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class MLComboSuggestion(MLBase):
    __tablename__ = "ml_combo_suggestions"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_new_id)
    run_id: Mapped[str] = mapped_column(String(36), nullable=False, index=True)
    branch_id: Mapped[str] = mapped_column(String(36), nullable=False, index=True)
    combo_title: Mapped[str] = mapped_column(String(200), nullable=False)
    items_json: Mapped[str] = mapped_column(Text, nullable=False)  # JSON list of {menu_item_id, name, qty}
    target_ingredients_json: Mapped[str] = mapped_column(Text, nullable=False)  # JSON expiring ingredients covered
    estimated_cost: Mapped[float] = mapped_column(Float, nullable=False)
    suggested_price: Mapped[float] = mapped_column(Float, nullable=False)
    estimated_saved_waste_value: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    priority_rank: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    model_version: Mapped[str] = mapped_column(String(40), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


def ensure_ml_tables(engine: Engine) -> None:
    """Create ML-owned tables (`ml_*`) if they do not exist."""
    MLBase.metadata.create_all(bind=engine)
