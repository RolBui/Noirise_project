from __future__ import annotations

from dataclasses import dataclass

from src.config.settings import Settings, settings

TIER_1_BASELINE = "tier_1_baseline"
TIER_2_SEASONAL = "tier_2_seasonal"
TIER_3_LGBM = "tier_3_lgbm"


@dataclass(frozen=True)
class RoutingDecision:
    ingredient_id: str
    clean_days: int
    tier: str
    reason: str


def route_ingredient_tier(
    ingredient_id: str,
    clean_days: int,
    cfg: Settings = settings,
) -> RoutingDecision:
    """Select the forecasting tier based on available clean history days.

    - <= tier1_max (default 13): Baseline median/mean + minimum_stock guard
    - <= tier2_max (default 59): Weekday seasonal naive / moving average
    -  > tier2_max (default >=60): LightGBM Quantile Regression
    """
    if clean_days <= cfg.cold_start_tier1_max_days:
        return RoutingDecision(
            ingredient_id=ingredient_id,
            clean_days=clean_days,
            tier=TIER_1_BASELINE,
            reason=f"Chỉ có {clean_days} ngày dữ liệu sạch (<= {cfg.cold_start_tier1_max_days}).",
        )
    if clean_days <= cfg.cold_start_tier2_max_days:
        return RoutingDecision(
            ingredient_id=ingredient_id,
            clean_days=clean_days,
            tier=TIER_2_SEASONAL,
            reason=f"Có {clean_days} ngày dữ liệu sạch (<= {cfg.cold_start_tier2_max_days}), dùng Seasonal Moving Avg.",
        )
    return RoutingDecision(
        ingredient_id=ingredient_id,
        clean_days=clean_days,
        tier=TIER_3_LGBM,
        reason=f"Đủ {clean_days} ngày dữ liệu sạch, đủ điều kiện LightGBM Quantile.",
    )
