# Noirise backend and database roadmap

## Current build baseline

- Backend: FastAPI + SQLAlchemy.
- Database: PostgreSQL for shared, staging and production environments.
- Migration: Alembic version history in `back-end_Noirise/alembic`.
- Inventory ledger: stock documents, stock document lines, stock balances, movements and audit logs.
- Auth baseline: internal users, supplier users, scoped memberships and DB-backed bearer sessions.
- Product architecture: Noirise Kitchen CostOps with 6 core modules, documented in `foundation/docs/KITCHEN_COSTOPS_ARCHITECTURE.md`.

## Backend principle

Keep one modular backend first. Split by route/domain module, not by premature microservices:

```text
auth
admin
master_data
purchasing
inventory
prep_production
pos_sales
food_cost
staff
reporting
```

Every quantity-changing operation must go through a document and an immutable ledger transaction. Balance tables are read models/cache, not the source of truth.

## Phase 1 - Core platform

1. Alembic migration for every schema change.
2. PostgreSQL for shared, staging and production environments.
3. Auth, roles, permissions and branch scope before exposing real staff or financial data.
4. Standardize list APIs with `items`, `total`, `limit`, `offset`.
5. Add audit log for master data changes and posted business documents.
6. Add idempotency key support for post/confirm endpoints.

## Phase 2 - Master Data

1. Organizations, branches and warehouses.
2. Storage locations.
3. Units and compatible unit conversions.
4. Ingredients as item master data.
5. Ingredient warehouse settings: min, target, max, reorder point.
6. Suppliers and supplier item mapping.
7. Menu items and recipe versions.
8. Guardrails:
   - Do not change base unit directly after movements exist.
   - Do not hard-delete entities with transaction history.
   - Keep recipe history immutable by effective date/version.

## Phase 3 - Purchasing

1. Purchase requests/reorder suggestions.
2. Purchase orders: draft -> sent/confirmed -> partially received/completed/cancelled.
3. Direct purchase receipt for phone/manual deals without PO.
4. Supplier invoice/reference capture.
5. Supplier price history and purchase unit conversion.
6. Receiving workflow:
   - planned qty from PO when available.
   - actual received qty from delivery.
   - invoice/reference number.
   - quality status and notes.
7. Supplier visibility:
   - suppliers see purchase orders only through an explicit channel: supplier portal, email/Zalo/PDF, or API integration.
   - GRN/stock receipt is an internal receiving record and should not be treated as the default supplier-facing document.
   - direct phone/manual purchases may skip PO; stock receipt captures supplier/source, invoice/delivery note, receiver, actual quantity, price and audit trail.
   - optional supplier-facing GRN sharing is for delivery confirmation or payable reconciliation, not for increasing inventory.
8. MVP endpoints implemented:
   - `GET/POST /purchase-orders`
   - `POST /purchase-orders/{id}/send-link`
   - `GET /purchase-orders/public/{token}`
   - `POST /purchase-orders/public/{token}/confirm`
   - `POST /purchase-orders/{id}/receive`
9. Frontend boundary:
   - restaurant/internal users manage receiving in `inventory`.
   - supplier-facing access is an explicit authenticated workflow; public token links are only for single-PO quick access.
   - supplier-auth APIs must filter by `supplier_id` from the logged-in supplier user.
   - supplier-auth APIs must not expose draft POs; suppliers only see POs after the restaurant sends them.
   - do not expose the supplier-facing confirmation UI as an Inventory sidebar module.

## Phase 4 - Inventory Ledger

1. Stock documents as the only write path for stock changes.
2. Receipt: draft -> posted, increases stock and recalculates moving weighted average cost.
3. Issue: draft -> posted, decreases stock.
4. Waste: draft -> posted, decreases stock and creates cost impact.
5. Adjustment: draft -> posted, applies signed quantity differences.
6. Stock count: session -> line count -> adjustment document.
7. Transfers: source issue + destination receipt in one transaction or linked document group.
8. Lots, expiry and FEFO for ingredients that require traceability.
9. Reversal documents for corrections; posted documents are read-only.

## Phase 5 - POS and kitchen

1. Orders, order items, modifiers and discounts.
2. Payments and net sales summary.
3. Kitchen tickets and ticket items.
4. Kitchen ticket print queue and print/reprint audit history.
5. Realtime delivery of newly created orders to the kitchen print queue.
6. Sales data export for Food Cost Intelligence:
   - menu item sold qty.
   - net sales excluding/including VAT according to configured policy.
   - service charge/discount allocation rule.

## Phase 6 - Prep / Production

1. Prep recipes and semi-finished items.
2. Prep batches:
   - consume raw ingredients.
   - produce semi-finished output.
   - record actual yield and waste.
3. Batch cost from consumed ingredient cost.
4. Link menu recipes to semi-finished items when applicable.
5. Guardrail: do not subtract raw ingredients twice when a menu item uses a prep output.

## Phase 7 - Food Cost Intelligence

1. Recipe cost snapshots by effective version.
2. Theoretical COGS from POS sales x recipe quantity.
3. Actual COGS from inventory ledger:

```text
Actual COGS = Opening Inventory + Purchases - Ending Inventory
```

4. Food cost percent:

```text
Food Cost % = Actual COGS / Net Food Sales
```

5. Actual vs theoretical variance by ingredient, menu item, category, supplier, branch and period.
6. Waste impact and price variance.
7. Cost alerts and recommended actions.

## Phase 8 - Reporting and AI assistance

1. Inventory value and stock risk.
2. Stock movement history.
3. Waste by reason, area, shift and ingredient.
4. Food cost by dish, category, period and branch.
5. Gross margin from selling price minus recipe cost.
6. Purchase price trend and supplier comparison.
7. Reorder suggestions using min/target, lead time, incoming stock and recent sales.
8. AI recommendations only after data lineage is reliable.
