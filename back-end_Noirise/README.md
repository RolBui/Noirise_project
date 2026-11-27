# Noirise Backend

FastAPI backend for authentication, POS, kitchen, inventory, menu, recipes and food-cost workflows. The operational assistant is an internal module under `app/assistant` and shares backend authentication, database access and business scope.

## Setup

```bash
npm run api:install
npm run dev:backend
```

Runtime credentials, database connection strings and provider keys belong in the ignored `.env` file. Use `.env.example` as the configuration template.

Before running the demo seed, set `SEED_DEMO_PASSWORD` and `SEED_ROOT_ADMIN_PASSWORD` in the ignored `.env` file. Seed passwords are never stored in source code.

## Database

PostgreSQL is the production database. SQLAlchemy handles persistence and Alembic manages schema migrations:

```bash
npm run db:upgrade
npm run db:revision -- -m "describe the schema change"
```

The local SQLite file is only a development data copy and is not a deployment artifact.

## Tests

```bash
npm run check:backend
npm run test:backend
```
