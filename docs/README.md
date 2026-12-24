# Secluva documentation

This documentation explains how to build Secluva. The proposal is the requirements source. The React client covers sign-in, reporting, the staff queue and ticket actions, analytics, and admin screens. The Express server implements the API and the algorithms.

## Read the documentation

- [System architecture](./architecture.md) defines the layers, components, and who owns each piece of state.
- [Repository structure](./repository-structure.md) explains the current folders and where future features belong.
- [User and system flows](./flows.md) shows report submission, duplicate review, staff triage, and administration.
- [Data model](./data-model.md) defines the 8 tables, 5 views, and evaluation data.
- [Database setup](../server/src/db/README.md) explains how to configure PostgreSQL and apply migrations.
- [Algorithm design](./algorithms.md) explains text processing, duplicate detection, classification, and priority ranking.
- [Evaluation results](./evaluation-results.md) reports precision, recall, the threshold sweep, and feature ablations on a hand-written dataset. Rerun with `npm run eval` in `server/`.
- [Implementation plan](./implementation-plan.md) provides phases, deliverables, and validation work.
- [API and module boundaries](./api-and-modules.md) defines planned routes and module responsibilities.

## Project summary

Secluva is a single-campus helpdesk. It centralizes issue reports and groups related reports into Master Tickets. Each report remains stored as an individual Child Report.

The custom algorithm pipeline has five parts:

1. Normalize and tokenize report text.
2. Build TF-IDF vectors.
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

The API listens on port `3000` by default. Check `http://localhost:3000/api/health` for its status. Run the client with `cd client && npm install && npm run dev` and open http://localhost:5173 (see [client/README.md](../client/README.md)).

Set `DATABASE_URL` and `SESSION_SECRET` in `server/.env` (copy `.env.example`), run `npm run db:migrate`, and create the first admin with `ADMIN_EMAIL=... ADMIN_PASSWORD=... npm run admin:create`. See [API and module boundaries](./api-and-modules.md) for the routes.

## Current repository state

```text
Secluva/
├── client/                      # React app: shared/ and features/ (auth, reports, tickets, admin)
├── server/
│   ├── src/
│   │   ├── app.js, server.js
│   │   ├── middleware/              # auth, validation, error mapping
│   │   ├── algorithms/               # text, similarity, clustering, classification, priority
│   │   ├── db/
│   │   │   ├── migrations/001_schema.sql
│   │   │   ├── migrate.js, pool.js, transaction.js
│   │   │   └── README.md
│   │   ├── modules/
│   │   │   ├── user, department, category/      # *.model.js
│   │   │   ├── reports/                          # model, fileReport, submitReport
│   │   │   ├── tickets/                          # model, rules, workflow service
│   │   │   ├── evaluation/                       # precision and recall
│   │   │   └── model-state/                      # settings, vocabulary, weights
│   │   └── services/haversine.js
│   └── test/
│       ├── algorithms.*.test.js
│       ├── tickets.rules.test.js
│       ├── workflow.integration.test.js
│       ├── auth.test.js
│       ├── submit-report.integration.test.js
│       ├── api.integration.test.js
│       └── health.test.js
└── docs/
```

The Haversine distance example does not belong to the proposed issue matching system. Do not use geographic coordinates for duplicate detection.
