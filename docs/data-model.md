# Data model

Secluva serves one campus. The database is PostgreSQL with UUID primary keys, 8 tables, and 5 views.

The schema is `server/src/db/migrations/001_schema.sql`. Runtime queries belong to model files in `server/src/modules`. The workflow service owns the rules for changing tickets and reports (see [System architecture](./architecture.md)). Database constraints protect stored shape and history.

## Core relationships

```mermaid
erDiagram
    DEPARTMENT ||--o{ USER : "staff belong to"
    DEPARTMENT ||--o{ MASTER_TICKET : owns
    CATEGORY ||--o{ MASTER_TICKET : groups
    CATEGORY ||--o{ CHILD_REPORT : classifies
    USER ||--o{ CHILD_REPORT : submits
    MASTER_TICKET ||--o{ CHILD_REPORT : contains
    MASTER_TICKET ||--o{ TICKET_EVENT : records
    CHILD_REPORT ||--o{ TICKET_EVENT : "records decisions about"
    USER ||--o{ TICKET_EVENT : makes
    USER ||--o{ MODEL_STATE : saves
```

## Tables

### departments, categories

| Column | Purpose |
|---|---|
| `id` | UUID |
| `name` | Unique name |
| `is_active` | Retire with `false`; never delete |

### users

| Column | Purpose |
|---|---|
| `id`, `email`, `password_hash`, `display_name` | Account; unique on `lower(email)` |
| `role` | `student`, `faculty`, `staff`, or `admin` |
| `department_id` | Required for staff, empty for everyone else (CHECK) |

### master_tickets

| Column | Purpose |
|---|---|
| `id`, `title`, `created_at` | Identity and display |
| `category_id` | Category the ticket groups |
| `department_id` | Staff-confirmed department, empty until confirmed |
| `status` | `open`, `in_progress`, `resolved`, `closed`, or `merged` |
| `staff_urgency` | `normal`, `high`, or `critical`; empty until staff confirm |
| `centroid_vector` | JSONB cluster centroid |

### child_reports

| Column | Purpose |
|---|---|
| `id`, `reporter_user_id`, `category_id`, `title`, `description`, `created_at` | The report as submitted |
| `master_ticket_id` | Current ticket; changes when staff move or merge |
| `status` | `open`, `in_progress`, `resolved`, `closed`, or `withdrawn` |

### placements

What the algorithm decided for a report. One row per report, written together with the report and never changed, so staff moves do not touch it. The `report_details` view joins it back to `child_reports` for reads.

| Column | Purpose |
|---|---|
| `child_report_id` | The report (primary key) |
| `auto_master_ticket_id` | The ticket the algorithm chose; empty for a manual assignment |
| `similarity_score` | Set when the algorithm attached the report to an existing ticket; empty when it opened a new one |
| `department_suggestion_id` | Naive Bayes suggestion |
| `urgency_score` | Computed urgency, 0 to 1 |

A score without an algorithm ticket is rejected by a CHECK.

### ticket_events

One append-only timeline for every comment and decision. `id` is an identity column, so id order is the order the rows were written.

| Column | Purpose |
|---|---|
| `master_ticket_id`, `child_report_id` | Where the event happened; the report is empty for ticket-level events |
| `user_id` | Who acted |
| `kind` | `comment`, `status`, `child_status`, `department`, `urgency`, `verdict`, `reject`, or `merge` |
| `body` | Comment text |
| `from_value`, `to_value` | Old and new status, id, urgency, or verdict (`right` / `wrong`) |
| `created_at` | Time written |

Update and delete are refused by a trigger.

### model_state

Append-only model data. The current value of a key is its newest row (`current_model_state` view).

| Column | Purpose |
|---|---|
| `key` | `settings`, `tfidf`, or `classifier` |
| `data` | JSONB: settings, vocabulary with IDF weights, or class weights |
| `created_by_user_id` | Required for `settings` |
| `created_at` | Time saved |

## Views

| View | Purpose |
|---|---|
| `current_model_state` | Newest row per key |
| `department_queue` | Active tickets per department: confirmed department, else the most-suggested one |
| `ticket_priority_inputs` | Report count, unique reporters, max urgency, and last report time per active ticket |
| `report_details` | A report joined with its placement, in one row |
| `child_review` | Each algorithm placement with its latest verdict and outcome (true or false positive or negative) |

## Evaluation data

`child_review` grades each report from its latest `verdict` event, not from later moves or merges. See [Algorithm design](./algorithms.md#evaluation).

## Indexes

- `users(lower(email))` unique
- `master_tickets(status, created_at)`
- `child_reports(master_ticket_id)`
- `child_reports(reporter_user_id, created_at DESC)`
- `ticket_events(master_ticket_id, id)` and `ticket_events(child_report_id, id)`
- `model_state(key, id DESC)`

## What the database does not do

The workflow service enforces: legal status steps, staff department scope, merge and reject targets, closing every active report, and who may record a verdict. The database does not stop other code from changing those columns directly, and it does not handle rare concurrent edge cases.

Never delete tickets, reports, or departments. Retire departments and categories with `is_active = false`.
