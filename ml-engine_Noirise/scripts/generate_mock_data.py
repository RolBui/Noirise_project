from __future__ import annotations

import argparse
from datetime import date, timedelta
from pathlib import Path

import numpy as np
import pandas as pd

from src.config.settings import settings

SYNTHETIC_INGREDIENTS = [
    ("ing-beef", "Thăn ngoại bò", 8.5, 420000.0, 20.0, 5.0),
    ("ing-chicken", "Sụn gà", 6.0, 145000.0, 14.0, 4.0),
    ("ing-salmon", "Cá hồi phi lê", 4.2, 310000.0, 10.0, 3.0),
    ("ing-romaine", "Rau romaine", 5.5, 68000.0, 12.0, 3.0),
    ("ing-lime", "Chanh leo", 3.0, 45000.0, 8.0, 2.0),
]


def generate_synthetic_usage_df(days: int = 180, seed: int = 42) -> pd.DataFrame:
    """Generate 180 days of synthetic restaurant usage (with weekends, promo spikes, shrinkage days)."""
    rng = np.random.default_rng(seed)
    end_date = date.today()
    start_date = end_date - timedelta(days=days - 1)
    rows: list[dict] = []

    for offset in range(days):
        usage_dt = start_date + timedelta(days=offset)
        dow = usage_dt.weekday()
        weekend_boost = 1.32 if dow >= 5 else (1.12 if dow == 4 else 1.0)
        is_opening_promo = offset in (0, 1, 2, 45, 90, 135)
        promo_ratio = float(rng.uniform(0.28, 0.45)) if is_opening_promo else float(rng.uniform(0.0, 0.08))
        promo_multiplier = 1.75 if is_opening_promo else 1.0

        for ing_id, ing_name, base_daily, unit_cost, current_stock, min_stock in SYNTHETIC_INGREDIENTS:
            noise = float(rng.normal(1.0, 0.14))
            theoretical = max(0.0, base_daily * weekend_boost * promo_multiplier * max(noise, 0.25))
            # Occasionally inject an abnormal shrinkage shift
            is_shrinkage_day = (offset % 29 == 0 and offset > 15 and ing_id in ("ing-beef", "ing-salmon"))
            extra_waste = theoretical * float(rng.uniform(0.22, 0.38)) if is_shrinkage_day else theoretical * float(rng.uniform(0.0, 0.06))
            actual = theoretical + extra_waste

            rows.append(
                {
                    "branch_id": "synthetic-branch",
                    "ingredient_id": ing_id,
                    "ingredient_name": ing_name,
                    "current_stock": current_stock,
                    "minimum_stock": min_stock,
                    "latest_unit_cost": unit_cost,
                    "usage_date": usage_dt,
                    "theoretical_usage": round(theoretical, 4),
                    "actual_usage": round(actual, 4),
                    "variance_qty": round(extra_waste, 4),
                    "pos_discount_ratio": round(promo_ratio, 4),
                    "is_injected_anomaly": is_shrinkage_day,
                }
            )

    return pd.DataFrame(rows)


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Sinh dữ liệu giả lập synthetic cho ml-engine_Noirise (KHÔNG ghi đè DB production noirise)."
    )
    parser.add_argument("--days", type=int, default=180, help="Số ngày dữ liệu cần sinh (mặc định: 180).")
    parser.add_argument("--seed", type=int, default=42, help="Random seed.")
    parser.add_argument(
        "--output",
        type=str,
        default=str(settings.data_dir / "mock_usage_180d.csv"),
        help="Đường dẫn file CSV xuất ra.",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        default=True,
        help="Chế độ an toàn: chỉ ghi CSV cục bộ, không kết nối PostgreSQL.",
    )
    args = parser.parse_args()

    df = generate_synthetic_usage_df(days=args.days, seed=args.seed)
    output_path = Path(args.output)
    output_path.parent.mkdir(parents=True, exist_ok=True)
    df.to_csv(output_path, index=False, encoding="utf-8-sig")
    print(f"[synthetic] Đã tạo {len(df)} dòng ({args.days} ngày) tại {output_path}")


if __name__ == "__main__":
    main()
