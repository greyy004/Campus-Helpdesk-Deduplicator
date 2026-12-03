# Data model

The database is PostgreSQL. Use UUID primary keys and tenant-scoped foreign keys.

## Core relationships

```mermaid
erDiagram
    TENANT ||--o{ USER : contains
    TENANT ||--o{ DEPARTMENT : contains
    TENANT ||--o{ CATEGORY : contains
    TENANT ||--o{ MASTER_TICKET : contains
    TENANT ||--o{ CHILD_REPORT : contains
    TENANT ||--o{ MODEL_VOCABULARY : contains

    USER ||--o{ CHILD_REPORT : submits
    USER }o--o{ MASTER_TICKET : follows
    DEPARTMENT ||--o{ USER : assigns
    DEPARTMENT ||--o{ MASTER_TICKET : owns
    CATEGORY ||--o{ MASTER_TICKET : groups
    CATEGORY ||--o{ CHILD_REPORT : classifies
    MASTER_TICKET ||--o{ CHILD_REPORT : contains
    MASTER_TICKET ||--o{ TICKET_COMMENT : contains
    MASTER_TICKET ||--o{ STATUS_HISTORY : contains
    CHILD_REPORT ||--o{ DUPLICATE_DECISION : has
```

## Core tables

### Tenants

| Column | Type | Purpose |
|---|---|---|
| `id` | UUID | Tenant identifier |
| `name` | VARCHAR | Institution name |
| `slug` | VARCHAR | Unique workspace identifier |
| `status` | VARCHAR | Active, suspended, or archived |
| `settings` | JSONB | Tenant configuration |
| `created_at` | TIMESTAMP | Creation time |

### Users

| Column | Type | Purpose |
|---|---|---|
| `id` | UUID | User identifier |
| `tenant_id` | UUID | Owning tenant |
| `email` | VARCHAR | Login email |
| `password_hash` | VARCHAR | Hashed password |
| `display_name` | VARCHAR | Display name |
| `role` | VARCHAR | Student, faculty, staff, or admin |
| `department_id` | UUID, nullable | Assigned department for staff |
| `status` | VARCHAR | Account status |

Use the unique constraint `(tenant_id, email)`.

### Departments

| Column | Type | Purpose |
|---|---|---|
| `id` | UUID | Department identifier |
| `tenant_id` | UUID | Owning tenant |
| `name` | VARCHAR | Department name |
| `description` | TEXT | Department description |
| `is_active` | BOOLEAN | Availability |

Use the unique constraint `(tenant_id, name)`.

### Categories

| Column | Type | Purpose |
|---|---|---|
| `id` | UUID | Category identifier |
| `tenant_id` | UUID | Owning tenant |
| `name` | VARCHAR | Category name |
| `default_department_id` | UUID, nullable | Default routing department |
| `description` | TEXT | Category description |
| `is_active` | BOOLEAN | Availability |

Use the unique constraint `(tenant_id, name)`.

### Master Tickets

| Column | Type | Purpose |
|---|---|---|
| `id` | UUID | Master Ticket identifier |
| `tenant_id` | UUID | Owning tenant |
| `category_id` | UUID | Primary category |
| `department_id` | UUID, nullable | Assigned department |
| `title` | VARCHAR | Representative title |
| `summary` | TEXT | Representative summary |
| `status` | VARCHAR | Open, In Progress, Resolved, or Closed |
| `priority_score` | NUMERIC | Current priority |
| `urgency_level` | VARCHAR | Normal, High, or Critical |
| `centroid_vector` | JSONB or normalized vector table | Cluster centroid |
| `model_version` | VARCHAR | Matching model version |
| `created_at` | TIMESTAMP | Creation time |
| `updated_at` | TIMESTAMP | Last update |
| `resolved_at` | TIMESTAMP, nullable | Resolution time |

### Child Reports

| Column | Type | Purpose |
|---|---|---|
| `id` | UUID | Report identifier |
| `tenant_id` | UUID | Owning tenant |
| `master_ticket_id` | UUID | Linked Master Ticket |
| `reporter_id` | UUID | Reporting user |
| `category_id` | UUID | Selected category |
| `title` | VARCHAR | Original title |
| `description` | TEXT | Original description |
| `department_suggestion_id` | UUID, nullable | Suggested department |
| `similarity_score` | NUMERIC, nullable | Assignment score |
| `classification_confidence` | NUMERIC, nullable | Department prediction confidence |
| `urgency_score` | NUMERIC | Computed urgency |
| `status` | VARCHAR | Individual report status |
| `created_at` | TIMESTAMP | Submission time |
| `updated_at` | TIMESTAMP | Last update |

## Model tables

### Model vocabulary

Store tenant-scoped and model-version-scoped features.

| Column | Type | Purpose |
|---|---|---|
| `tenant_id` | UUID | Owning tenant |
| `model_version` | VARCHAR | Vocabulary version |
| `feature` | VARCHAR | Token or n-gram |
| `document_frequency` | INTEGER | Document count |
| `idf_weight` | NUMERIC | Calculated IDF weight |

Use the unique constraint `(tenant_id, model_version, feature)`.

### Model class weights

| Column | Type | Purpose |
|---|---|---|
| `tenant_id` | UUID | Owning tenant |
| `model_version` | VARCHAR | Classifier version |
| `department_id` | UUID | Department class |
| `feature` | VARCHAR | Token |
| `token_count` | INTEGER | Count for the class |
| `log_probability` | NUMERIC | Smoothed log probability |

## Recommended support tables

- `tenant_memberships`
- `ticket_comments`
- `ticket_status_history`
- `master_ticket_followers`
- `duplicate_decisions`
- `model_training_examples`
- `model_versions`
- `notifications`
- `audit_logs`
- `attachments`

## Indexes

Create these initial indexes:

- `users(tenant_id, email)`
- `departments(tenant_id, name)`
- `categories(tenant_id, name)`
- `master_tickets(tenant_id, status, priority_score)`
- `master_tickets(tenant_id, category_id, created_at)`
- `child_reports(tenant_id, master_ticket_id, created_at)`
- `child_reports(tenant_id, reporter_id, created_at)`
- `model_vocabulary(tenant_id, model_version, feature)`
- `model_class_weights(tenant_id, model_version, department_id, feature)`
- `master_ticket_followers(tenant_id, master_ticket_id, user_id)`

## Tenant integrity

Do not rely on application checks alone. Use composite foreign keys where practical.

For example, a Child Report must reference a Master Ticket and a tenant that agree. Both records must belong to the same tenant.

```mermaid
flowchart LR
    Request[Protected request]
    Resolve[Resolve tenant]
    Auth[Authenticate user]
    Membership[Check tenant membership]
    Department[Check department scope]
    Query[Execute tenant-scoped query]
    Audit[Record sensitive action]

    Request --> Resolve
    Resolve --> Auth
    Auth --> Membership
    Membership --> Department
    Department --> Query
    Query --> Audit
```
