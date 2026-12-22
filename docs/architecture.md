# System architecture

Secluva serves a single campus. It uses a React client, an Express.js API, a Node.js runtime, and PostgreSQL.

## Logical architecture

```mermaid
flowchart TB
    Reporter[Student or faculty portal]
    Staff[Staff triage dashboard]
    Admin[Campus admin panel]
    API[Express.js API]
    Auth[Authentication and authorization]
    Reports[Reports service]
    Workflow[Tickets workflow service]
    Text[Text processing]
    Similarity[TF-IDF and similarity]
    Cluster[Leader clustering]
    Classify[Department classifier]
    Priority[Priority ranking]
    Eval[Evaluation]
    DB[(PostgreSQL)]

    Reporter --> API
    Staff --> API
    Admin --> API
    API --> Auth
    Auth --> Reports
    Auth --> Workflow
    Reports --> Text
    Text --> Similarity
    Similarity --> Cluster
    Reports --> Classify
    Workflow --> Priority
    Reports --> DB
    Workflow --> DB
    Cluster --> DB
    Classify --> DB
    Priority --> DB
    Eval --> DB
```

## Application layers

The client contains role-specific interfaces:

- Student and faculty report submission and history
- Staff triage queue and ticket detail
- Campus administration and analytics

The API owns authentication, authorization, validation, and algorithm orchestration.

Two services own the state changes:

- `reports.service` files a Child Report with the placement the algorithm chose.
- `tickets.service` is the workflow service. It owns every rule about how tickets and reports change: status steps, department and urgency, moving a report, merging, closing, withdrawing, and staff verdicts.

PostgreSQL stores the records, model state, and the evaluation views. It protects history (events and model state are append-only) and shape (foreign keys and CHECK constraints). It does not replace the algorithm modules or the workflow service.

## One owner per piece of state

Each decision runs in one transaction in `tickets.service`: lock the ticket row, check the rules in `tickets.rules`, write the change, and insert the `ticket_events` row that records it. The service is the only code that changes ticket status, department, urgency, or a report's status and ticket. This is the accepted design for an academic project: the database does not stop other code from bypassing the service, so nothing else should write those columns.

## Request pipeline

```mermaid
sequenceDiagram
    participant C as React client
    participant A as Express API
    participant Auth as Authorization
    participant S as Domain service
    participant DB as PostgreSQL

    C->>A: HTTPS JSON request
    A->>A: Parse and validate request
    A->>Auth: Resolve user and role
    Auth-->>A: User and role
    A->>S: Execute operation
    S->>DB: Run one transaction
    DB-->>S: Result
    S-->>A: Service result
    A-->>C: JSON response
```

The user id comes from the authenticated session. Never accept a user id from the request body.

## Module ownership

| Module | Owns |
|---|---|
| `auth` | Credentials, sessions or tokens, password hashing |
| `user`, `department`, `category` | Accounts and lookup lists |
| `reports` | Filing a Child Report with its placement |
| `tickets` | Master Ticket lifecycle, staff decisions, and the event timeline |
| `evaluation` | Precision and recall from staff verdicts |
| `model-state` | Settings, vocabulary, and classifier weights |
| `algorithms/text` | Normalization, tokenization, n-grams |
| `algorithms/similarity` | TF-IDF vectors and cosine similarity |
| `algorithms/clustering` | Candidate assignment and centroid updates |
| `algorithms/classification` | Department training and inference |
| `algorithms/priority` | Priority calculation and ranking |

Keep the algorithm functions pure. Services store and retrieve vectors, model state, and tickets.

## Deployment view

```mermaid
flowchart LR
    Browser[Web browser]
    Frontend[React static files]
    API[Node.js and Express]
    Database[(PostgreSQL)]

    Browser --> Frontend
    Browser -->|HTTPS JSON| API
    API -->|SQL| Database
```
