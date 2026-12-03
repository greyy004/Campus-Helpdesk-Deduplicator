# System architecture

Secluva uses a React client, an Express.js API, a Node.js runtime, and PostgreSQL. The application uses shared infrastructure and tenant-scoped database records.

## Logical architecture

```mermaid
flowchart TB
    Reporter[Student or faculty portal]
    Staff[Staff triage dashboard]
    Admin[Campus admin panel]
    API[Express.js API]
    Auth[Authentication and authorization]
    Tenant[Tenant context]
    Reports[Report service]
    Tickets[Master Ticket service]
    Text[Text processing]
    Similarity[TF-IDF and similarity]
    Cluster[Leader clustering]
    Classify[Department classifier]
    Priority[Priority ranking]
    DB[(PostgreSQL)]

    Reporter --> API
    Staff --> API
    Admin --> API
    API --> Auth
    Auth --> Tenant
    Tenant --> Reports
    Tenant --> Tickets
    Reports --> Text
    Text --> Similarity
    Similarity --> Cluster
    Cluster --> DB
    Reports --> Classify
    Tickets --> Priority
    Reports --> DB
    Tickets --> DB
    Classify --> DB
    Priority --> DB
```

## Application layers

The client contains role-specific interfaces:

- Student and faculty report submission
- Reporter history and followed issues
- Staff triage queue and ticket detail
- Campus administration and analytics

The API owns authentication, tenant context, authorization, validation, transactions, and algorithm orchestration.

The services own domain operations:

- Authentication
- Tenant membership
- Departments and categories
- Child Report submission
- Master Ticket management
- Text processing
- Duplicate assignment
- Department classification
- Priority ranking
- Audit events

PostgreSQL stores all tenant-owned records and model versions. PostgreSQL does not replace the custom algorithm modules.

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
    A->>Auth: Resolve tenant and user
    Auth-->>A: Tenant and role
    A->>S: Execute operation
    S->>DB: Run tenant-scoped transaction
    DB-->>S: Result
    S-->>A: Service result
    A-->>C: JSON response
```

The backend must resolve tenant context from the route or session. It must not trust a client-supplied tenant identifier.

## Multi-tenancy

Use a shared application and shared database. Every tenant-owned table includes `tenant_id` or a verifiable relationship to a tenant-owned parent.

```mermaid
erDiagram
    TENANT ||--o{ USER : contains
    TENANT ||--o{ DEPARTMENT : contains
    TENANT ||--o{ CATEGORY : contains
    TENANT ||--o{ MASTER_TICKET : contains
    TENANT ||--o{ CHILD_REPORT : contains
    TENANT ||--o{ MODEL_VERSION : contains
```

Enforce tenant isolation at all of these boundaries:

- Authentication session
- Route tenant resolution
- Authorization checks
- SQL queries
- Foreign-key relationships
- Algorithm candidate selection
- Analytics and exports

PostgreSQL Row-Level Security is optional. The application must still set tenant context safely in every transaction.

## Module ownership

Keep mutable state under one clear owner.

| Module | Owns |
|---|---|
| `auth` | Credentials, sessions or tokens, password hashing |
| `tenancy` | Tenant resolution and membership |
| `authorization` | Role and department permissions |
| `reports` | Child Report creation and retrieval |
| `tickets` | Master Ticket lifecycle and reassignment |
| `text-processing` | Normalization, tokenization, n-grams |
| `similarity` | TF-IDF vectors and cosine similarity |
| `clustering` | Candidate assignment and centroid updates |
| `classification` | Department training and inference |
| `priority` | Priority calculation and ranking |
| `audit` | Administrative and lifecycle events |

Keep text-processing functions pure. Let database services store and retrieve vectors, model versions, and tickets.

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
