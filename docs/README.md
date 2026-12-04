# Secluva documentation

This documentation explains how to build Secluva. The proposal is the requirements source. The React client is still a Vite starter, and the Express server currently exposes a health endpoint.

## Read the documentation

- [System architecture](./architecture.md) defines the layers, components, and tenant boundaries.
- [Repository structure](./repository-structure.md) explains the current folders and where future features belong.
- [User and system flows](./flows.md) shows report submission, duplicate review, staff triage, and administration.
- [Data model](./data-model.md) defines entities, relationships, indexes, and tenant isolation.
- [Database setup](../server/src/db/README.md) explains how to configure PostgreSQL and apply migrations.
- [Algorithm design](./algorithms.md) explains text processing, duplicate detection, classification, and priority ranking.
- [Implementation plan](./implementation-plan.md) provides phases, deliverables, and validation work.
- [API and module boundaries](./api-and-modules.md) defines planned routes and module responsibilities.

## Project summary

Secluva is a multi-tenant campus helpdesk. It centralizes issue reports and groups related reports into Master Tickets. Each report remains stored as an individual Child Report.

The custom algorithm pipeline has five parts:

1. Normalize and tokenize report text.
2. Build tenant-scoped TF-IDF vectors.
3. Assign reports to matching Master Tickets.
4. Suggest departments and urgency.
5. Rank active Master Tickets by urgency and activity.

The project uses React, Node.js, Express.js, and PostgreSQL. It must implement the core text and ranking algorithms in the application. It must not use external AI, NLP, embedding, clustering, classification, or similarity services.

## Run the current API

From the repository root, run:

```powershell
cd server
npm install
npm run dev
```

The API listens on port `3000` by default. Check `http://localhost:3000/api/health` for its status. The React client is still the Vite starter screen.

## Current repository state

```text
Secluva/
├── client/
│   ├── src/
│   └── package.json
├── server/
│   ├── src/
│   │   ├── app.js
│   │   ├── server.js
│   │   ├── db/
│   │   │   ├── migrations/
│   │   │   │   ├── 001_identity_and_tenants.sql
│   │   │   │   ├── 002_ticket_workflow.sql
│   │   │   │   ├── 003_model_support.sql
│   │   │   │   └── 004_updated_at_triggers.sql
│   │   │   ├── README.md
│   │   │   ├── migrate.js
│   │   │   └── pool.js
│   │   ├── modules/
│   │   │   ├── category/category.model.js
│   │   │   ├── department/department.model.js
│   │   │   ├── tenant/tenant.model.js
│   │   │   ├── tenant-membership/tenant-membership.model.js
│   │   │   └── user/user.model.js
│   │   └── services/
│   │       └── haversine.js
│   ├── test/
│   │   ├── db-schema.integration.test.js
│   │   └── health.test.js
│   └── package.json
└── docs/
```

The Haversine distance example does not belong to the proposed issue matching system. Do not use geographic coordinates for duplicate detection.
