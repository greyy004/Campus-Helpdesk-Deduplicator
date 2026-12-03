# API and module boundaries

This document defines the planned server structure. It is a reference for implementation and testing.

## Suggested server structure

```text
server/src/
├── app.js
├── server.js
├── config/
├── middleware/
├── modules/
│   ├── auth/
│   ├── tenancy/
│   ├── reports/
│   ├── tickets/
│   ├── departments/
│   ├── categories/
│   ├── analytics/
│   └── models/
├── algorithms/
│   ├── text/
│   ├── tfidf/
│   ├── clustering/
│   ├── classification/
│   └── priority/
├── db/
└── test/
```

Keep framework setup separate from domain modules. Keep pure algorithm code separate from database access.

## Planned API groups

### Authentication

| Method | Route | Purpose |
|---|---|---|
| `POST` | `/api/auth/register` | Register a tenant member |
| `POST` | `/api/auth/login` | Authenticate a user |
| `POST` | `/api/auth/logout` | End the current session |
| `GET` | `/api/auth/me` | Return the current user and tenant context |

### Tenant configuration

| Method | Route | Purpose |
|---|---|---|
| `GET` | `/api/:tenant/departments` | List departments |
| `POST` | `/api/:tenant/departments` | Create a department |
| `GET` | `/api/:tenant/categories` | List categories |
| `POST` | `/api/:tenant/categories` | Create a category |
| `PATCH` | `/api/:tenant/settings` | Update tenant settings |

The tenant slug is a workspace identifier. The server must also verify that the authenticated user belongs to the tenant.

### Reports and duplicates

| Method | Route | Purpose |
|---|---|---|
| `POST` | `/api/:tenant/reports/suggestions` | Return duplicate suggestions |
| `POST` | `/api/:tenant/reports` | Submit a Child Report |
| `GET` | `/api/:tenant/reports/me` | List the reporter's reports |
| `GET` | `/api/:tenant/reports/:reportId` | Return one report |

The duplicate suggestion route is read-only. The submit route executes final assignment.

### Master Tickets

| Method | Route | Purpose |
|---|---|---|
| `GET` | `/api/:tenant/tickets` | List prioritized Master Tickets |
| `GET` | `/api/:tenant/tickets/:ticketId` | Return a Master Ticket and Child Reports |
| `PATCH` | `/api/:tenant/tickets/:ticketId/department` | Assign a department |
| `PATCH` | `/api/:tenant/tickets/:ticketId/status` | Change ticket status |
| `POST` | `/api/:tenant/tickets/:ticketId/confirm-duplicate` | Confirm a grouping |
| `POST` | `/api/:tenant/tickets/:ticketId/reject-duplicate` | Reject a grouping |

Staff routes must check both tenant membership and department scope.

### Following and analytics

| Method | Route | Purpose |
|---|---|---|
| `POST` | `/api/:tenant/tickets/:ticketId/follow` | Follow a Master Ticket |
| `DELETE` | `/api/:tenant/tickets/:ticketId/follow` | Stop following a Master Ticket |
| `GET` | `/api/:tenant/analytics` | Return tenant-scoped analytics |

## Request validation

Validate these fields at the API boundary:

- Authentication
- Tenant slug
- Request role
- Category identifier
- Report title and description
- Status transitions
- Department identifier
- Pagination values
- Configuration ranges

Return 400 responses for invalid input. Return 401 for missing authentication. Return 403 for tenant or department authorization failures. Return 404 for inaccessible records.

The API must parameterize SQL queries. It must not echo sensitive database errors.

## Transaction boundary

The report submission operation must run in one database transaction.

```mermaid
sequenceDiagram
    participant API as Express API
    participant Clustering as Clustering service
    participant DB as PostgreSQL

    API->>DB: Begin transaction
    API->>DB: Lock or retrieve eligible tickets
    API->>Clustering: Assign report vector
    Clustering-->>API: Existing or new ticket
    API->>DB: Create or update ticket
    API->>DB: Create Child Report
    API->>DB: Create audit or model evidence
    API->>DB: Commit
```

If model processing fails, return a clear service error. Do not silently create or lose a report. Allow staff to perform manual assignment.

## Module contracts

Keep each module responsible for one domain operation.

| Module | Public behavior |
|---|---|
| `text-processing` | Accept text and return normalized features |
| `tfidf` | Accept documents and model statistics and return sparse vectors |
| `clustering` | Accept a report vector and eligible tickets and return an assignment |
| `classification` | Accept normalized text and return department scores |
| `priority` | Accept ticket signals and return a score and contributors |
| `reports` | Validate and persist Child Reports |
| `tickets` | Manage Master Ticket lifecycle and staff actions |

Pure algorithm functions must not read environment variables or query the database.
