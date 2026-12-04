# Noirise

Noirise is a restaurant operations platform for menu management, POS ordering, kitchen execution, inventory and food-cost analysis.

## Repository layout

| Path                     | Purpose                                                                                           |
| ------------------------ | ------------------------------------------------------------------------------------------------- |
| `front-end_Noirise`      | One Next.js application for admin, POS, kitchen, inventory and staff workflows.                   |
| `back-end_Noirise`       | One FastAPI application with SQLAlchemy, PostgreSQL support, migrations and the assistant module. |
| `front-end_Noirise/foundation/packages/ui` | Shared UI primitives and design tokens.                                                           |
| `scripts`                | Cross-platform development, seed and test runners.                                                |

## Configuration

Copy each `.env.example` to `.env` in the corresponding application directory. Runtime credentials, database connection strings and provider keys must stay in ignored environment files.

## Development

Run the frontend and backend from separate terminals:

```bash
npm run dev:backend
npm run dev:frontend
```

Database schema changes are managed with Alembic. Apply migrations before starting a deployed backend:

```bash
npm run db:upgrade
```

## Verification

```bash
npm run lint
npm run build
npm run check
```
