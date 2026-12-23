from __future__ import annotations

from datetime import date, datetime, timedelta

import pandas as pd
from sqlalchemy import text
from sqlalchemy.engine import Engine


def fetch_branch_ids(engine: Engine) -> list[str]:
    query = text("SELECT id FROM branches ORDER BY code")
    with engine.connect() as conn:
        return [row[0] for row in conn.execute(query).all()]


def fetch_daily_usage(
    engine: Engine,
    branch_id: str,
    lookback_days: int = 210,
) -> pd.DataFrame:
    """Load daily theoretical/actual ingredient usage directly from inventory_movements.

    This preserves a single source of truth with back-end_Noirise instead of
    duplicating BOM deduction calculations.
    """
    since = datetime.utcnow() - timedelta(days=lookback_days)
    usage_sql = text(
        """
        SELECT
            m.branch_id,
            m.ingredient_id,
            i.name AS ingredient_name,
            i.current_stock,
            i.minimum_stock,
            i.latest_unit_cost,
            DATE(m.created_at) AS usage_date,
            SUM(
                CASE
                    WHEN m.movement_type IN ('sale_deduction', 'theoretical_usage', 'recipe_deduction')
                    THEN ABS(COALESCE(m.quantity_base, m.quantity))
                    ELSE 0
                END
            ) AS theoretical_usage,
            SUM(
                CASE
                    WHEN m.movement_type IN ('sale_deduction', 'theoretical_usage', 'recipe_deduction')
                    THEN ABS(COALESCE(m.quantity_base, m.quantity))
                    WHEN m.movement_type IN ('waste', 'spoilage', 'stocktake_loss')
                    THEN ABS(COALESCE(m.quantity_base, m.quantity))
                    WHEN m.movement_type = 'adjustment' AND m.quantity < 0
                    THEN ABS(COALESCE(m.quantity_base, m.quantity))
                    ELSE 0
                END
            ) AS actual_usage,
            SUM(
                CASE
                    WHEN m.movement_type IN ('waste', 'spoilage', 'stocktake_loss')
                    THEN ABS(COALESCE(m.quantity_base, m.quantity))
                    WHEN m.movement_type = 'adjustment' AND m.quantity < 0
                    THEN ABS(COALESCE(m.quantity_base, m.quantity))
                    ELSE 0
                END
            ) AS variance_qty
        FROM inventory_movements m
        JOIN ingredients i ON i.id = m.ingredient_id
        WHERE m.branch_id = :branch_id
          AND i.active = TRUE
          AND m.created_at >= :since
        GROUP BY
            m.branch_id,
            m.ingredient_id,
            i.name,
            i.current_stock,
            i.minimum_stock,
            i.latest_unit_cost,
            DATE(m.created_at)
        ORDER BY m.ingredient_id, usage_date
        """
    )

    promo_sql = text(
        """
        SELECT
            DATE(created_at) AS usage_date,
            SUM(COALESCE(discount_amt, 0)) AS total_discount,
            SUM(COALESCE(subtotal, 0)) AS total_subtotal
        FROM pos_orders
        WHERE branch_id = :branch_id
          AND status <> 'cancelled'
          AND created_at >= :since
        GROUP BY DATE(created_at)
        """
    )

    with engine.connect() as conn:
        df = pd.read_sql(usage_sql, conn, params={"branch_id": branch_id, "since": since})
        promo_df = pd.read_sql(promo_sql, conn, params={"branch_id": branch_id, "since": since})

    if df.empty:
        return pd.DataFrame(
            columns=[
                "branch_id",
                "ingredient_id",
                "ingredient_name",
                "current_stock",
                "minimum_stock",
                "latest_unit_cost",
                "usage_date",
                "theoretical_usage",
                "actual_usage",
                "variance_qty",
                "pos_discount_ratio",
            ]
        )

    df["usage_date"] = pd.to_datetime(df["usage_date"]).dt.date
    if not promo_df.empty:
        promo_df["usage_date"] = pd.to_datetime(promo_df["usage_date"]).dt.date
        promo_df["pos_discount_ratio"] = promo_df.apply(
            lambda r: float(r["total_discount"]) / float(r["total_subtotal"])
            if float(r["total_subtotal"]) > 0
            else 0.0,
            axis=1,
        )
        df = df.merge(promo_df[["usage_date", "pos_discount_ratio"]], on="usage_date", how="left")
    else:
        df["pos_discount_ratio"] = 0.0

    df["pos_discount_ratio"] = df["pos_discount_ratio"].fillna(0.0).astype(float)
    for col in ("current_stock", "minimum_stock", "latest_unit_cost", "theoretical_usage", "actual_usage", "variance_qty"):
        df[col] = df[col].fillna(0.0).astype(float)

    return _fill_missing_dates(df)


def _fill_missing_dates(df: pd.DataFrame) -> pd.DataFrame:
    """Reindex each ingredient across a contiguous daily timeline filling missing days with 0."""
    frames: list[pd.DataFrame] = []
    global_max = df["usage_date"].max()
    for ing_id, group in df.groupby("ingredient_id", sort=False):
        start_date: date = group["usage_date"].min()
        idx = pd.date_range(start=start_date, end=global_max, freq="D").date
        meta = group.iloc[-1]
        base = pd.DataFrame({"usage_date": idx})
        merged = base.merge(group, on="usage_date", how="left")
        merged["branch_id"] = meta["branch_id"]
        merged["ingredient_id"] = ing_id
        merged["ingredient_name"] = meta["ingredient_name"]
        merged["current_stock"] = float(meta["current_stock"])
        merged["minimum_stock"] = float(meta["minimum_stock"])
        merged["latest_unit_cost"] = float(meta["latest_unit_cost"])
        for col in ("theoretical_usage", "actual_usage", "variance_qty", "pos_discount_ratio"):
            merged[col] = merged[col].fillna(0.0).astype(float)
        frames.append(merged)
    return pd.concat(frames, ignore_index=True)


def fetch_expiring_lots(
    engine: Engine,
    branch_id: str,
    within_days: int = 5,
) -> pd.DataFrame:
    """Load stock lots expiring soon, safely skipping NULL expiry_date rows."""
    horizon = datetime.utcnow() + timedelta(days=within_days)
    query = text(
        """
        SELECT
            l.id AS lot_id,
            l.ingredient_id,
            i.name AS ingredient_name,
            l.lot_no,
            l.expiry_date,
            COALESCE(sb.quantity, i.current_stock, 0) AS quantity_available,
            COALESCE(sb.average_unit_cost, i.latest_unit_cost, 0) AS unit_cost
        FROM inventory_lots l
        JOIN ingredients i ON i.id = l.ingredient_id
        LEFT JOIN stock_balances sb
          ON sb.lot_id = l.id AND sb.branch_id = :branch_id
        WHERE i.branch_id = :branch_id
          AND i.active = TRUE
          AND l.status = 'available'
          AND l.expiry_date IS NOT NULL
          AND l.expiry_date <= :horizon
        ORDER BY l.expiry_date ASC
        """
    )
    with engine.connect() as conn:
        df = pd.read_sql(query, conn, params={"branch_id": branch_id, "horizon": horizon})
    if df.empty:
        return df
    df["quantity_available"] = df["quantity_available"].fillna(0.0).astype(float)
    df["unit_cost"] = df["unit_cost"].fillna(0.0).astype(float)
    return df[df["quantity_available"] > 0].copy()


def fetch_active_menu_recipes(engine: Engine, branch_id: str) -> pd.DataFrame:
    """Load active recipe BOM rows for combo optimization."""
    query = text(
        """
        SELECT
            m.id AS menu_item_id,
            m.name AS menu_item_name,
            m.selling_price,
            ri.ingredient_id,
            ri.quantity * (1.0 + COALESCE(ri.waste_percent, 0.0) / 100.0) AS qty_per_serving,
            i.latest_unit_cost
        FROM recipes r
        JOIN menu_items m ON m.id = r.menu_item_id
        JOIN recipe_ingredients ri ON ri.recipe_id = r.id
        JOIN ingredients i ON i.id = ri.ingredient_id
        WHERE r.branch_id = :branch_id
          AND r.active = TRUE
          AND m.active = TRUE
          AND r.status IN ('active', 'approved')
        """
    )
    with engine.connect() as conn:
        return pd.read_sql(query, conn, params={"branch_id": branch_id})
