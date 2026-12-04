from __future__ import annotations

from datetime import datetime, time, timedelta, timezone
from typing import Annotated, Literal
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, Query
from sqlalchemy import and_, or_, select, func
from sqlalchemy.orm import Session, selectinload

from app import models
from app.core.auth import AuthenticatedUser, require_permission
from app.db.session import get_db
from app.services import get_default_branch, recipe_cost


router = APIRouter()


def branch_period_start(branch: models.Branch, days_ago: int = 0) -> datetime:
    try:
        branch_timezone = ZoneInfo(branch.timezone)
    except (KeyError, ValueError):
        branch_timezone = ZoneInfo("Asia/Bangkok")
    local_now = datetime.now(timezone.utc).astimezone(branch_timezone)
    local_date = local_now.date() - timedelta(days=days_ago)
    local_start = datetime.combine(local_date, time.min, tzinfo=branch_timezone)
    return local_start.astimezone(timezone.utc).replace(tzinfo=None)


def branch_local_date(branch: models.Branch, value: datetime) -> str:
    try:
        branch_timezone = ZoneInfo(branch.timezone)
    except (KeyError, ValueError):
        branch_timezone = ZoneInfo("Asia/Bangkok")
    utc_value = value.replace(tzinfo=timezone.utc)
    return utc_value.astimezone(branch_timezone).date().isoformat()


def ticket_value(ticket: models.KitchenTicket) -> float:
    return sum(item.quantity * item.unit_price for item in ticket.items)


@router.get("")
def dashboard_snapshot(
    context: AuthenticatedUser = Depends(require_permission("reports.view")),
    db: Session = Depends(get_db),
    dashboard_range: Annotated[
        Literal["7d", "30d", "1y"], Query(alias="range")
    ] = "7d",
) -> dict:
    branch = (
        db.get(models.Branch, context.branch_id)
        if context.branch_id
        else get_default_branch(db)
    )
    today_start = branch_period_start(branch)
    tomorrow_start = branch_period_start(branch, days_ago=-1)
    trend_days = {"7d": 7, "30d": 30, "1y": 365}[dashboard_range]
    trend_start = branch_period_start(branch, days_ago=trend_days - 1)

    tickets = db.scalars(
        select(models.KitchenTicket)
        .where(
            models.KitchenTicket.branch_id == branch.id,
            models.KitchenTicket.opened_at >= trend_start,
        )
        .options(selectinload(models.KitchenTicket.items))
        .order_by(models.KitchenTicket.opened_at.desc())
    ).unique().all()
    today_tickets = [
        ticket
        for ticket in tickets
        if today_start <= ticket.opened_at < tomorrow_start
    ]

    pos_orders = db.scalars(
        select(models.PosOrder)
        .where(
            models.PosOrder.branch_id == branch.id,
            models.PosOrder.created_at >= trend_start,
            models.PosOrder.status != "cancelled",
        )
        .options(selectinload(models.PosOrder.items))
        .order_by(models.PosOrder.created_at.desc())
    ).unique().all()
    today_pos_orders = [
        order
        for order in pos_orders
        if today_start <= order.created_at < tomorrow_start
    ]

    table_sessions = db.scalars(
        select(models.DiningTableSession).where(
            models.DiningTableSession.branch_id == branch.id,
            models.DiningTableSession.opened_at >= trend_start,
        )
    ).all()
    guest_count_today = sum(
        int(session.covers or 0)
        for session in table_sessions
        if today_start <= session.opened_at < tomorrow_start
    )

    ingredients = db.scalars(
        select(models.Ingredient)
        .where(
            models.Ingredient.branch_id == branch.id,
            models.Ingredient.active.is_(True),
        )
        .options(
            selectinload(models.Ingredient.unit),
            selectinload(models.Ingredient.supplier),
        )
        .order_by(models.Ingredient.name)
    ).all()
    low_stock = [
        ingredient
        for ingredient in ingredients
        if ingredient.current_stock <= ingredient.minimum_stock
    ]
    critical_stock = [
        ingredient
        for ingredient in low_stock
        if ingredient.current_stock <= ingredient.minimum_stock * 0.5
    ]

    recipes = db.scalars(
        select(models.Recipe)
        .where(
            models.Recipe.branch_id == branch.id,
            models.Recipe.active.is_(True),
        )
        .options(
            selectinload(models.Recipe.menu_item),
            selectinload(models.Recipe.ingredients)
            .selectinload(models.RecipeIngredient.ingredient),
        )
    ).unique().all()
    food_cost_values = [
        recipe_cost(recipe) / recipe.menu_item.selling_price * 100
        for recipe in recipes
        if recipe.menu_item.selling_price > 0
    ]
    average_food_cost = (
        sum(food_cost_values) / len(food_cost_values)
        if food_cost_values
        else 0
    )

    waste_records = db.scalars(
        select(models.WasteRecord).where(
            models.WasteRecord.branch_id == branch.id,
            models.WasteRecord.created_at >= today_start,
            models.WasteRecord.created_at < tomorrow_start,
        )
    ).all()
    direct_waste_cost_today = sum(record.total_cost for record in waste_records)
    stocktake_loss_cost_today = db.scalar(
        select(func.sum(models.InventoryMovement.total_cost))
        .outerjoin(
            models.StockDocument,
            models.StockDocument.id == models.InventoryMovement.document_id,
        )
        .where(
            models.InventoryMovement.branch_id == branch.id,
            models.InventoryMovement.created_at >= today_start,
            models.InventoryMovement.created_at < tomorrow_start,
            or_(
                models.InventoryMovement.movement_type == "stocktake_loss",
                and_(
                    models.InventoryMovement.movement_type == "adjustment",
                    models.InventoryMovement.quantity < 0,
                    models.StockDocument.reference_type == "stock_count",
                ),
            ),
        )
    ) or 0
    waste_cost_today = direct_waste_cost_today + stocktake_loss_cost_today

    stored_alerts = db.scalars(
        select(models.FoodCostAlert)
        .where(
            models.FoodCostAlert.branch_id == branch.id,
            models.FoodCostAlert.status == "open",
        )
        .order_by(models.FoodCostAlert.created_at.desc())
        .limit(4)
    ).all()
    alerts = [
        {
            "id": alert.id,
            "severity": alert.severity,
            "title": alert.title,
            "description": alert.description,
            "cost_impact": alert.cost_impact,
            "action": alert.action,
        }
        for alert in stored_alerts
    ]
    if not alerts:
        alerts = [
            {
                "id": f"stock-{ingredient.id}",
                "severity": (
                    "critical" if ingredient in critical_stock else "warning"
                ),
                "title": f"{ingredient.name} dưới mức tồn tối thiểu",
                "description": (
                    f"Tồn hiện tại {ingredient.current_stock:g} "
                    f"{ingredient.unit.symbol}, tối thiểu "
                    f"{ingredient.minimum_stock:g} {ingredient.unit.symbol}."
                ),
                "cost_impact": 0,
                "action": "Kiểm tra tồn kho",
            }
            for ingredient in low_stock[:4]
        ]

    revenue_by_day: dict[str, dict[str, float | int | str]] = {}
    for days_ago in range(trend_days - 1, -1, -1):
        day_start = branch_period_start(branch, days_ago=days_ago)
        day_key = branch_local_date(branch, day_start)
        revenue_by_day[day_key] = {
            "date": day_key,
            "order_value": 0.0,
            "order_count": 0,
            "guest_count": 0,
        }

    for session in table_sessions:
        day_key = branch_local_date(branch, session.opened_at)
        if day_key in revenue_by_day:
            revenue_by_day[day_key]["guest_count"] = int(
                revenue_by_day[day_key]["guest_count"]
            ) + int(session.covers or 0)

    if pos_orders:
        for order in pos_orders:
            day_key = branch_local_date(branch, order.created_at)
            if day_key not in revenue_by_day:
                continue
            revenue_by_day[day_key]["order_value"] = float(
                revenue_by_day[day_key]["order_value"]
            ) + float(order.total_amt)
            revenue_by_day[day_key]["order_count"] = int(
                revenue_by_day[day_key]["order_count"]
            ) + 1

        order_value_today = sum(float(order.total_amt) for order in today_pos_orders)
        order_tax_today = sum(float(order.tax_amt) for order in today_pos_orders)
        order_count_today = len(today_pos_orders)
    else:
        for ticket in tickets:
            day_key = branch_local_date(branch, ticket.opened_at)
            if day_key not in revenue_by_day:
                continue
            revenue_by_day[day_key]["order_value"] = float(
                revenue_by_day[day_key]["order_value"]
            ) + ticket_value(ticket)
            revenue_by_day[day_key]["order_count"] = int(
                revenue_by_day[day_key]["order_count"]
            ) + 1

        order_value_today = sum(ticket_value(ticket) for ticket in today_tickets)
        order_tax_today = 0.0
        order_count_today = len(today_tickets)

    return {
        "generated_at": datetime.utcnow().isoformat(),
        "branch": {
            "id": branch.id,
            "name": branch.name,
            "currency": branch.currency,
            "timezone": branch.timezone,
        },
        "kpis": {
            "order_value_today": order_value_today,
            "order_tax_today": order_tax_today,
            "order_count_today": order_count_today,
            "guest_count_today": guest_count_today,
            "unprinted_order_count": sum(
                ticket.print_status != "printed" for ticket in today_tickets
            ),
            "average_food_cost_percent": average_food_cost,
            "waste_cost_today": waste_cost_today,
            "inventory_value": sum(
                ingredient.current_stock * ingredient.latest_unit_cost
                for ingredient in ingredients
            ),
            "low_stock_count": len(low_stock),
            "critical_stock_count": len(critical_stock),
        },
        "order_trend": list(revenue_by_day.values()),
        "alerts": alerts,
        "recent_orders": (
            [
                {
                    "id": order.id,
                    "ticket_no": order.order_code,
                    "order_code": order.order_code,
                    "table_name": order.table_name,
                    "order_type": order.order_type,
                    "cashier_name": order.cashier_name,
                    "opened_at": order.created_at.isoformat(),
                    "item_count": sum(item.quantity for item in order.items),
                    "items_summary": ", ".join(
                        f"{item.quantity}x {item.item_name}"
                        for item in order.items[:3]
                    )
                    + (f" (+{len(order.items) - 3})" if len(order.items) > 3 else ""),
                    "payment_method": order.payment_method,
                    "status": order.status,
                    "subtotal": float(order.subtotal),
                    "discount_amt": float(order.discount_amt),
                    "discount_code": order.discount_code,
                    "tax_amt": float(order.tax_amt),
                    "order_value": float(order.total_amt),
                    "print_status": "printed" if order.status == "completed" else "pending",
                    "items": [
                        {
                            "item_name": item.item_name,
                            "quantity": item.quantity,
                            "unit_price": float(item.unit_price),
                            "note": item.note,
                        }
                        for item in order.items
                    ],
                }
                for order in pos_orders[:50]
            ]
            if pos_orders
            else [
                {
                    "id": ticket.id,
                    "ticket_no": ticket.ticket_no,
                    "table_name": ticket.table_name,
                    "opened_at": ticket.opened_at.isoformat(),
                    "item_count": sum(item.quantity for item in ticket.items),
                    "order_value": ticket_value(ticket),
                    "print_status": ticket.print_status,
                }
                for ticket in tickets[:10]
            ]
        ),
        "low_stock_items": [
            {
                "id": ingredient.id,
                "name": ingredient.name,
                "current_stock": ingredient.current_stock,
                "minimum_stock": ingredient.minimum_stock,
                "unit_symbol": ingredient.unit.symbol,
                "status": (
                    "critical" if ingredient in critical_stock else "low"
                ),
            }
            for ingredient in low_stock[:8]
        ],
    }
