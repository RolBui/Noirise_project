from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parents[2]
load_dotenv(BASE_DIR / ".env")


def _get_int(name: str, default: int) -> int:
    raw = os.getenv(name)
    if raw is None or not raw.strip():
        return default
    return int(raw.strip())


def _get_float(name: str, default: float) -> float:
    raw = os.getenv(name)
    if raw is None or not raw.strip():
        return default
    return float(raw.strip())


@dataclass(frozen=True)
class Settings:
    database_url: str
    artifacts_dir: Path
    data_dir: Path
    # Ngưỡng 3 tầng Cold-Start theo số ngày dữ liệu sạch
    cold_start_tier1_max_days: int
    cold_start_tier2_max_days: int
    # Dự báo nhu cầu nguyên liệu
    forecast_horizon_days: int
    rolling_window_days: int
    quantile_lower: float
    quantile_median: float
    quantile_upper: float
    service_level_default: float
    # Lọc ngoại lai & cảnh báo thất thoát
    discount_outlier_threshold: float
    modified_z_threshold: float
    rolling_z_threshold: float
    if_contamination: float
    # Tối ưu combo đẩy lô cận date
    expiry_alert_days: int
    combo_max_suggestions: int
    model_version: str


def load_settings() -> Settings:
    db_url = os.getenv(
        "DATABASE_URL",
        "postgresql+psycopg://postgres:CHANGE_ME@localhost:5432/noirise",
    )
    artifacts_dir = Path(os.getenv("ML_ARTIFACTS_DIR", str(BASE_DIR / "artifacts")))
    data_dir = Path(os.getenv("ML_DATA_DIR", str(BASE_DIR / "data")))
    artifacts_dir.mkdir(parents=True, exist_ok=True)
    data_dir.mkdir(parents=True, exist_ok=True)
    return Settings(
        database_url=db_url,
        artifacts_dir=artifacts_dir,
        data_dir=data_dir,
        cold_start_tier1_max_days=_get_int("ML_COLD_START_TIER1_MAX_DAYS", 13),
        cold_start_tier2_max_days=_get_int("ML_COLD_START_TIER2_MAX_DAYS", 59),
        forecast_horizon_days=_get_int("ML_FORECAST_HORIZON_DAYS", 7),
        rolling_window_days=_get_int("ML_ROLLING_WINDOW_DAYS", 14),
        quantile_lower=_get_float("ML_QUANTILE_LOWER", 0.10),
        quantile_median=_get_float("ML_QUANTILE_MEDIAN", 0.50),
        quantile_upper=_get_float("ML_QUANTILE_UPPER", 0.90),
        service_level_default=_get_float("ML_SERVICE_LEVEL_DEFAULT", 0.90),
        discount_outlier_threshold=_get_float("ML_DISCOUNT_OUTLIER_THRESHOLD", 0.25),
        modified_z_threshold=_get_float("ML_MODIFIED_Z_THRESHOLD", 3.5),
        rolling_z_threshold=_get_float("ML_ROLLING_Z_THRESHOLD", 2.5),
        if_contamination=_get_float("ML_IF_CONTAMINATION", 0.05),
        expiry_alert_days=_get_int("ML_EXPIRY_ALERT_DAYS", 5),
        combo_max_suggestions=_get_int("ML_COMBO_MAX_SUGGESTIONS", 5),
        model_version=os.getenv("ML_MODEL_VERSION", "v1.0.0"),
    )


settings = load_settings()
