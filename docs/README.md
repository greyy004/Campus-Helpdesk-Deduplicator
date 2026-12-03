# Secluva documentation

This documentation explains how to design and build Secluva. The proposal is the requirements source. The repository is currently an initial React and Vite client with a minimal Express and PostgreSQL server.

## Read the documentation

- [System architecture](./architecture.md) defines the layers, components, and tenant boundaries.
- [User and system flows](./flows.md) shows report submission, duplicate review, staff triage, and administration.
- [Data model](./data-model.md) defines entities, relationships, indexes, and tenant isolation.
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

## Current repository state

```text
Campus Helpdesk Deduplicator/
├── client/
│   ├── src/
│   └── package.json
├── server/
│   ├── src/
│   │   └── services/
│   │       └── haversine.js
│   └── package.json
└── docs/
```

The Haversine distance example does not belong to the proposed issue matching system. Do not use geographic coordinates for duplicate detection.
