# Database setup

Secluva stores one campus's records in PostgreSQL 15 or later.

## Configure a local database

1. Create a PostgreSQL database.
2. Copy `.env.example` to `.env` in the `server` directory.
3. Set `DATABASE_URL` to the local database connection URL.
4. Run `npm run db:migrate` from the `server` directory.

The migration command (`migrate.js`, about 40 lines) runs each SQL file in `src/db/migrations` once, in filename order, each inside a transaction. It records applied filenames in `public.schema_migrations`. It does not check checksums or take locks, so run it from one place at a time.

The whole schema is `001_schema.sql`: 8 tables (`departments`, `categories`, `users`, `master_tickets`, `child_reports`, `placements`, `ticket_events`, `model_state`) and 5 views. See [Data model](../../../docs/data-model.md).

**If you have an older development database** from the multi-tenant schema or the earlier migration runner, drop it and create a new one.

## Where code lives

- `migrate.js`, `pool.js`, `transaction.js` are the database infrastructure. `withTransaction(pool, fn)` runs `fn` in one transaction.
- Queries live in `src/modules/<domain>/<domain>.model.js`. Pass a `pg.Pool` or `pg.PoolClient`, parameterize every value, and return rows.
- The rules for changing tickets and reports live in `src/modules/tickets/tickets.service.js` and `tickets.rules.js`. Change ticket status, department, urgency, or a report's status and ticket only through that service, so every change has its `ticket_events` row.

The schema protects shape and history: foreign keys, CHECK constraints, unique emails, and append-only `ticket_events` and `model_state`. It does not stop code from changing a status directly. That is an accepted limit for this project.

## Tests

`npm test` runs the rule tests. Set `TEST_DATABASE_URL` to a disposable PostgreSQL database to also run the workflow integration test. It applies the migration and adds its own uniquely named records.

```powershell
$env:TEST_DATABASE_URL = "postgresql://secluva:replace_me@localhost:5432/secluva_test"
npm test
```

Do not point `TEST_DATABASE_URL` at a database with data you need.

## Migration rules

- Add a new numbered SQL file for each schema change after `001`.
- Do not edit an applied migration; the runner will not run it again.
- Back up production data before applying a migration.
- Never delete tickets, reports, or departments. Retire departments and categories with `is_active = false`.

## Local credentials

Keep real database credentials in `server/.env`. The `.gitignore` excludes `.env` files and permits the example file. Never commit a populated `.env` file.
