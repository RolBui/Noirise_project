# Noirise operations architecture

Noirise connects menu, sales, kitchen execution, inventory and food cost to one backend and one database.

```text
Master data -> POS order -> Kitchen ticket -> Stock movement -> Food cost analysis
```

## Runtime structure

| Area | Location | Responsibility |
| --- | --- | --- |
| Frontend | `front-end_Noirise` | One Next.js application with admin, POS, kitchen, inventory and staff routes. |
| Backend | `back-end_Noirise/app` | FastAPI routes, authentication, business services and persistence. |
| Assistant | `back-end_Noirise/app/assistant` | Read-scoped operational analysis using backend context and configured provider. |
| Shared UI | `foundation/packages/ui` | Tokens, controls, shells and table/form primitives. |

## Business boundaries

- Admin owns master data, staff access, settings and reports.
- POS owns table and order entry.
- Kitchen owns ticket review and printing.
- Inventory owns receipts, issues, stock counts and ledger.
- Food cost uses recipe versions, posted inventory movements and POS sales.
- The assistant proposes analysis and next steps; write actions require backend permission and confirmation.

## Accounting rules

```text
Actual COGS = Opening inventory + Purchases - Ending inventory
Food cost % = Actual COGS / Net food sales
Theoretical COGS = Sold quantity x active recipe cost
Variance = Actual usage/cost - theoretical usage/cost
```

Posted stock documents are immutable. Corrections use reversal documents with an audit trail. Every business query is scoped by the authenticated branch.
