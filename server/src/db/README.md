# Database setup

Secluva stores each institution's records in PostgreSQL. The schema uses global user accounts and tenant memberships. A membership owns the user's role and department in one institution.

## Configure a local database

1. Create a PostgreSQL database.
2. Copy `.env.example` to `.env` in the `server` directory.
3. Set `DATABASE_URL` to the local database connection URL.
4. Run `npm run db:migrate` from the `server` directory.

The migration command applies SQL files in `src/db/migrations` by filename order. It records each filename and SHA-256 checksum in `public.schema_migrations`. It rejects edits to a migration that has already run.

Migrations run inside transactions. A PostgreSQL advisory lock prevents two migration commands from changing the schema at the same time.

The migration files group schema changes by domain:

- `001_identity_and_tenants.sql` creates tenant identity, accounts, memberships, departments, and categories.
- `002_ticket_workflow.sql` creates Master Tickets, Child Reports, and ticket history.
- `003_model_support.sql` creates model data and tenant audit records.
- `004_updated_at_triggers.sql` updates timestamps on mutable records.
- `005_platform_admins.sql` records platform-level administrator grants.

## Database query modules

Keep runtime queries in `src/modules/<domain>/<domain>.model.js`. For example, tenant lookups belong in `src/modules/tenant/tenant.model.js`.

Pass a `pg.Pool` or `pg.PoolClient` to model functions. Parameterize query values. Keep request validation in route middleware. Model functions execute queries and return rows.

PostgreSQL constraints protect stored state. Keep primary keys, foreign keys, tenant-scoped relationships, uniqueness, and allowed state or score ranges in the schema.

## Test tenant constraints

Set `TEST_DATABASE_URL` to a disposable PostgreSQL database before running `npm test`. The integration test applies pending migrations and rolls its test records back.

```powershell
$env:TEST_DATABASE_URL = "postgresql://secluva:replace_me@localhost:5432/secluva_test"
npm test
```

Do not point `TEST_DATABASE_URL` at a database with data you need.

## Migration rules

- Add a new numbered SQL file for each schema change.
- Do not edit an applied migration.
- Keep tenant-owned records keyed by `tenant_id`.
- Use composite foreign keys to ensure related records belong to the same tenant.
- Add indexes for the query paths used by the API.
- Back up production data before applying a migration.
- Treat applied migrations as permanent. Restore a backup to reverse a production migration.

The migrations support PostgreSQL 15 or later. They do not enable Row-Level Security. Add Row-Level Security when the API sets tenant context within every database transaction.

## Account and tenant model

`users` stores a person's global login identity. `tenant_memberships` stores that person's tenant-specific role, department, and membership status. A person can join more than one institution without a separate password record for each one.

`platform_admins` grants platform-level access independently of tenant roles. Its `user_id` references a global user. Delete the row to revoke the grant. `granted_by_user_id` may be null when an operator bootstraps the first platform administrator. The schema does not verify that the grantor has platform-admin access.

Foreign keys such as `(tenant_id, master_ticket_id)` prevent a ticket in one tenant from referencing a report, department, or user membership in another tenant. The API must still check tenant authorization on every request.

## Local credentials

Keep real database credentials in `server/.env`. The `.gitignore` excludes `.env` files and permits the example file. Never commit a populated `.env` file.
