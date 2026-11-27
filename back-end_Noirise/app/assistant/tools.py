from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class ToolDefinition:
    id: str
    name: str
    description: str
    access: str
    endpoint: str | None = None


READ_ONLY_TOOLS: tuple[ToolDefinition, ...] = (
    ToolDefinition(
        id="dashboard_snapshot",
        name="Dashboard snapshot",
        description="Read branch KPIs, open alerts, recent orders, and low-stock highlights.",
        access="read_only",
        endpoint="/admin/dashboard",
    ),
    ToolDefinition(
        id="inventory_stock",
        name="Inventory stock",
        description="Read active ingredient stock, unit, cost, and replenishment signals.",
        access="read_only",
        endpoint="/inventory/stock",
    ),
    ToolDefinition(
        id="food_cost_overview",
        name="Food cost overview",
        description="Read food-cost KPIs, category cost, variance, alerts, and recommendations.",
        access="read_only",
        endpoint="/food-cost/overview",
    ),
    ToolDefinition(
        id="recipes",
        name="Recipe costing",
        description="Read active recipe versions and their ingredient costing.",
        access="read_only",
        endpoint="/recipes",
    ),
    ToolDefinition(
        id="kitchen_bootstrap",
        name="Kitchen operations",
        description="Read the operational kitchen/KDS snapshot when the caller has access.",
        access="read_only",
        endpoint="/kitchen/bootstrap",
    ),
    ToolDefinition(
        id="write_actions",
        name="Write actions",
        description="Create or change business data only after an explicit user confirmation and backend permission check.",
        access="write_requires_confirmation",
        endpoint=None,
    ),
)


def tool_catalog() -> list[ToolDefinition]:
    return list(READ_ONLY_TOOLS)

