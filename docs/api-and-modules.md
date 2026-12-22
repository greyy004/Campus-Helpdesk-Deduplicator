# API and module boundaries

This document defines the server structure and the HTTP API. The API is implemented and covered by an integration test that runs the whole report-to-ticket workflow.

## Running the API

`GET /api/health` responds with:

```json
{
  "status": "ok",
  "service": "secluva-api"
}
```

Run the API from the `server` directory with `npm run dev`. It needs `DATABASE_URL` and `SESSION_SECRET` (at least 32 characters) in `server/.env`, and a migrated database. Create the first admin with `ADMIN_EMAIL=... ADMIN_PASSWORD=... npm run admin:create`, because only an admin can create staff accounts. `PORT` changes the default port.

`createApp({ pool, secret })` in `src/app.js` builds the app. Without a pool and secret only the health route is mounted.

## Authentication

Sign in with `POST /api/auth/login` and send `Authorization: Bearer <token>` on every other request. The token is an HMAC-signed value holding the user id and an 8-hour expiry. It is stateless, so logout only tells the client to drop it. The server loads the user from the database on each request and takes the user id only from the token, never from the request body.

Roles: `student` and `faculty` use the report routes. `staff` and `admin` use the ticket and analytics routes. Department scope for staff is enforced in `tickets.service`. `admin` alone manages departments, categories, settings, and accounts.

## Domain modules

| Module | Public functions |
|---|---|
| `modules/reports/reports.service.js` | `fileReport(pool, report, placement)` |
| `modules/tickets/tickets.service.js` | `addComment`, `changeTicketStatus`, `setTicketDepartment`, `setTicketUrgency`, `setReportStatus`, `withdrawReport`, `rejectReport`, `mergeTickets`, `recordVerdict` |
| `modules/tickets/tickets.rules.js` | Pure rules: status transitions, staff scope, `WorkflowError` |
| `modules/reports/submit-report.service.js` | `submitReport(pool, input)`: runs text, TF-IDF, clustering, classification, and urgency, then files the report |
| `algorithms/*` | Pure text, similarity, clustering, classification, and priority functions |
| `modules/evaluation/evaluation.model.js` | `placementMetrics`, `metricsBySimilarityBucket` |
| `modules/model-state/model-state.model.js` | `saveModelState`, `currentModelState` |

See [Repository structure](./repository-structure.md) for the tree and growth guidance.

## Placement and verdicts

`fileReport` takes the placement the assignment algorithm chose:

| Placement | Meaning | Recorded |
|---|---|---|
| `{ ticketId, similarityScore }` | Attached to an existing ticket | Score is stored |
| `{}` | The algorithm opened a new ticket | No score |
| `{ ticketId, manual: true }` | Staff chose the ticket | Not graded |

`recordVerdict` grades a placement `right` or `wrong`. See [Algorithm design](./algorithms.md#evaluation).

## Workflow errors

Every rule failure throws a `WorkflowError` with a `code`. Routes map codes to HTTP statuses:

| Code | HTTP |
|---|---|
| `forbidden` | 403 |
| `not_found`, `unknown_user` | 404 |
| `conflict`, `illegal_transition`, `ticket_not_open`, `no_change`, `not_graded` | 409 |
| `bad_placement`, `bad_department`, `bad_urgency`, `bad_status`, `bad_verdict`, `wrong_category`, `wrong_ticket` | 400 |

## Routes

All routes are under `/api`. Every route except health, register, and login needs a token.

### Authentication and accounts

| Method | Route | Who | Purpose |
|---|---|---|---|
| `POST` | `/auth/register` | anyone | Create a student or faculty account |
| `POST` | `/auth/login` | anyone | Return a token and the user |
| `POST` | `/auth/logout` | signed in | Client drops its token (204) |
| `GET` | `/auth/me` | signed in | Return the current user |
| `POST` | `/users` | admin | Create any account; staff need `departmentId` |

### Configuration

| Method | Route | Who | Purpose |
|---|---|---|---|
| `GET` | `/departments`, `/categories` | signed in | List |
| `POST` | `/departments`, `/categories` | admin | Create |
| `GET` | `/settings` | admin | Current settings |
| `PATCH` | `/settings` | admin | Change `threshold`, `windowDays`, or `minDepartmentConfidence`; each change is a new `model_state` row |

### Reports

| Method | Route | Who | Purpose |
|---|---|---|---|
| `POST` | `/reports/suggestions` | signed in | Best matching open tickets for a draft; writes nothing |
| `POST` | `/reports` | signed in | Submit a report; returns the report, its ticket, and the placement |
| `GET` | `/reports/me` | signed in | The caller's reports |
| `POST` | `/reports/:reportId/withdraw` | reporter, staff, admin | Withdraw a report |
| `POST` | `/reports/:reportId/reject` | staff, admin | Move a report to `toTicketId` |
| `POST` | `/reports/:reportId/verdict` | staff, admin | Grade the placement: `verdict` is `right` or `wrong` |

### Master Tickets

| Method | Route | Who | Purpose |
|---|---|---|---|
| `GET` | `/tickets` | staff, admin | Prioritized queue; staff see their department's queue |
| `GET` | `/tickets/:ticketId` | staff, admin | Ticket, its reports, and its events |
| `PATCH` | `/tickets/:ticketId/department` | staff, admin | Body `departmentId` |
| `PATCH` | `/tickets/:ticketId/urgency` | staff, admin | Body `urgency`: `normal`, `high`, `critical` |
| `PATCH` | `/tickets/:ticketId/status` | staff, admin | Body `to`; closing closes active reports |
| `POST` | `/tickets/:ticketId/merge` | staff, admin | Body `targetTicketId` |
| `POST` | `/tickets/:ticketId/comments` | staff, admin, or a reporter on that ticket | Body `body`, optional `reportId` |

### Analytics

| Method | Route | Who | Purpose |
|---|---|---|---|
| `GET` | `/analytics/placement` | staff, admin | Precision, recall, F1, and counts |
| `GET` | `/analytics/thresholds` | staff, admin | Precision by similarity bucket |

Following tickets is not implemented; there is no follow table.

## Request validation

Validate these fields at the API boundary:

- Authentication and role
- Category identifier
- Report title and description
- Status transitions
- Department identifier
- Pagination values
- Configuration ranges

Return 400 for invalid input, 401 for missing or bad tokens, 403 for role or department failures, 404 for missing records, and 409 for state conflicts or duplicates. Validation helpers are in `middleware/validate.js`. `middleware/http-error.js` maps `WorkflowError` codes and PostgreSQL constraint errors to these statuses and hides any other error behind a generic 500.

## Transaction boundary

Report submission runs in one transaction: the assignment result, the ticket (new or locked existing one), and the Child Report are written together. If model processing fails, return a clear service error and let staff assign the report by hand (`manual: true`).

## Module contracts

| Module | Public behavior |
|---|---|
| `algorithms/text` | Accept text and return normalized features |
| `algorithms/similarity` | Accept documents and model statistics and return sparse vectors |
| `algorithms/clustering` | Accept a report vector and eligible tickets and return an assignment |
| `algorithms/classification` | Accept normalized text and return department scores |
| `algorithms/priority` | Accept ticket signals and return a score and contributors |
| `reports` | File Child Reports with their placement |
| `tickets` | Apply staff decisions and record the timeline |
| `evaluation` | Compute precision and recall |

Pure algorithm functions must not read environment variables or query the database.
