from __future__ import annotations

import json
from typing import Any

import pandas as pd

from src.config.settings import Settings, settings

try:
    import pulp
except ImportError:  # pragma: no cover - optional at syntax-check time
    pulp = None


def optimize_expiring_combos(
    expiring_lots_df: pd.DataFrame,
    recipes_df: pd.DataFrame,
    branch_id: str,
    cfg: Settings = settings,
) -> list[dict[str, Any]]:
    """Suggest menu combos via Linear Programming (PuLP) to clear expiring lots.

    Returns an empty list safely when no expiring lots with non-NULL expiry_date
    exist or when active recipe mappings are unavailable.
    """
    if pulp is None or expiring_lots_df.empty or recipes_df.empty:
        return []

    stock_by_ing = (
        expiring_lots_df.groupby("ingredient_id", as_index=False)
        .agg(
            ingredient_name=("ingredient_name", "first"),
            quantity_available=("quantity_available", "sum"),
            unit_cost=("unit_cost", "mean"),
        )
        .set_index("ingredient_id")
    )
    expiring_ids = set(stock_by_ing.index.tolist())
    candidate_recipes = recipes_df[recipes_df["ingredient_id"].isin(expiring_ids)].copy()
    if candidate_recipes.empty:
        return []

    menu_meta = (
        recipes_df.groupby("menu_item_id", as_index=False)
        .agg(
            menu_item_name=("menu_item_name", "first"),
            selling_price=("selling_price", "first"),
        )
        .set_index("menu_item_id")
    )

    # Calculate BOM cost per menu item
    recipes_df = recipes_df.copy()
    recipes_df["line_cost"] = recipes_df["qty_per_serving"] * recipes_df["latest_unit_cost"]
    dish_costs = recipes_df.groupby("menu_item_id")["line_cost"].sum().to_dict()

    dish_ids = sorted(candidate_recipes["menu_item_id"].unique().tolist())
    usage_map: dict[tuple[str, str], float] = {}
    for _, row in candidate_recipes.iterrows():
        key = (str(row["menu_item_id"]), str(row["ingredient_id"]))
        usage_map[key] = usage_map.get(key, 0.0) + float(row["qty_per_serving"])

    # LP: maximize saved expiring ingredient value without exceeding available expiring stock
    problem = pulp.LpProblem("Noirise_Expiring_Combo_Optimizer", pulp.LpMaximize)
    qty_vars = {
        dish_id: pulp.LpVariable(f"dish_{idx}", lowBound=0, upBound=15, cat="Integer")
        for idx, dish_id in enumerate(dish_ids)
    }

    objective_terms = []
    for dish_id in dish_ids:
        saved_value_per_dish = sum(
            usage_map.get((dish_id, ing_id), 0.0) * float(stock_by_ing.loc[ing_id, "unit_cost"])
            for ing_id in expiring_ids
        )
        objective_terms.append(saved_value_per_dish * qty_vars[dish_id])

    problem += pulp.lpSum(objective_terms)

    for ing_id in expiring_ids:
        available = float(stock_by_ing.loc[ing_id, "quantity_available"])
        ing_usage = pulp.lpSum(
            usage_map.get((dish_id, ing_id), 0.0) * qty_vars[dish_id]
            for dish_id in dish_ids
        )
        problem += ing_usage <= available

    problem.solve(pulp.PULP_CBC_CMD(msg=False))

    selected: list[tuple[str, int, float]] = []
    for dish_id in dish_ids:
        val = int(round(pulp.value(qty_vars[dish_id]) or 0))
        if val > 0:
            saved_val = sum(
                usage_map.get((dish_id, ing_id), 0.0) * float(stock_by_ing.loc[ing_id, "unit_cost"])
                for ing_id in expiring_ids
            ) * val
            selected.append((dish_id, val, saved_val))

    if not selected:
        return []

    selected.sort(key=lambda row: row[2], reverse=True)
    suggestions: list[dict[str, Any]] = []
    for rank, (dish_id, qty, saved_val) in enumerate(selected[: cfg.combo_max_suggestions], start=1):
        dish_name = str(menu_meta.loc[dish_id, "menu_item_name"])
        selling_price = float(menu_meta.loc[dish_id, "selling_price"])
        unit_cost = float(dish_costs.get(dish_id, 0.0))
        covered = [
            {
                "ingredient_id": ing_id,
                "ingredient_name": str(stock_by_ing.loc[ing_id, "ingredient_name"]),
                "cleared_qty": round(usage_map[(dish_id, ing_id)] * qty, 4),
            }
            for ing_id in expiring_ids
            if (dish_id, ing_id) in usage_map
        ]
        discount_factor = 0.85 if qty >= 2 else 0.90
        suggested_price = round((selling_price * qty * discount_factor) / 1000) * 1000
        suggestions.append(
            {
                "branch_id": branch_id,
                "combo_title": f"Combo ưu tiên {qty}x {dish_name}",
                "items_json": json.dumps(
                    [{"menu_item_id": dish_id, "name": dish_name, "qty": qty}],
                    ensure_ascii=False,
                ),
                "target_ingredients_json": json.dumps(covered, ensure_ascii=False),
                "estimated_cost": round(unit_cost * qty, 0),
                "suggested_price": float(suggested_price),
                "estimated_saved_waste_value": round(saved_val, 0),
                "priority_rank": rank,
                "model_version": cfg.model_version,
            }
        )

    return suggestions
