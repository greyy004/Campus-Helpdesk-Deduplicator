# Data model

The database is PostgreSQL. Use UUID primary keys and tenant-scoped foreign keys.

The schema is defined by the ordered SQL migrations in `server/src/db/migrations`. Runtime queries belong to model files in `server/src/modules`. Route middleware validates requests. Database constraints protect tenant relationships and stored states.

## Core relationships

```mermaid
erDiagram
    TENANT ||--o{ TENANT_MEMBERSHIP : grants
    USER ||--o{ TENANT_MEMBERSHIP : joins
    USER ||--o| PLATFORM_ADMIN : has
    TENANT ||--o{ DEPARTMENT : contains
    TENANT ||--o{ CATEGORY : contains
    TENANT ||--o{ MASTER_TICKET : contains
    TENANT ||--o{ CHILD_REPORT : contains
    TENANT ||--o{ MODEL_VOCABULARY : contains

    TENANT_MEMBERSHIP ||--o{ CHILD_REPORT : submits
    TENANT_MEMBERSHIP }o--o{ MASTER_TICKET_FOLLOWER : follows
    DEPARTMENT ||--o{ TENANT_MEMBERSHIP : assigns
    DEPARTMENT ||--o{ MASTER_TICKET : owns
    CATEGORY ||--o{ MASTER_TICKET : groups
    CATEGORY ||--o{ CHILD_REPORT : classifies
    MASTER_TICKET ||--o{ CHILD_REPORT : contains
    MASTER_TICKET ||--o{ TICKET_COMMENT : contains
    MASTER_TICKET ||--o{ MASTER_TICKET_STATUS_HISTORY : records
    CHILD_REPORT ||--o{ CHILD_REPORT_STATUS_HISTORY : records
    CHILD_REPORT ||--o{ DUPLICATE_DECISION : records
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
| `id` | UUID | Global user identifier |
| `email` | VARCHAR | Login email |
| `password_hash` | VARCHAR | Hashed password |
| `display_name` | VARCHAR | Display name |
| `status` | VARCHAR | Account status |

Use a unique index on lowercase `email`. One account can belong to more than one tenant.

### Platform administrators

The `platform_admins` table grants platform-level authority separately from tenant membership roles. A row means the user has platform administrator access. Delete the row to revoke that grant.

| Column | Type | Purpose |
|---|---|---|
| `user_id` | UUID | Platform administrator and primary key; references `users.id` |
| `granted_by_user_id` | UUID, nullable | User who granted access; null for an initial operator bootstrap |
| `granted_at` | TIMESTAMPTZ | Time the grant was created |

The schema does not enforce that `granted_by_user_id` is itself a platform administrator. Application authorization must check for a row in `platform_admins`. A tenant membership with role `admin` does not grant platform authority.

### Tenant memberships

| Column | Type | Purpose |
|---|---|---|
| `tenant_id` | UUID | Institution |
| `user_id` | UUID | Global user account |
| `role` | VARCHAR | Student, faculty, staff, or admin |
| `department_id` | UUID, nullable | Assigned department for staff |
| `status` | VARCHAR | Membership status |

Use `(tenant_id, user_id)` as the primary key. Store roles and department assignments on the membership because they can differ by institution.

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
| `reporter_user_id` | UUID | Reporting user with a tenant membership |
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
| `model_version_id` | UUID | Model version |
| `feature` | VARCHAR | Token or n-gram |
| `document_frequency` | INTEGER | Document count |
| `idf_weight` | NUMERIC | Calculated IDF weight |

Use `(tenant_id, model_version_id, feature)` as the primary key.

### Model class weights

| Column | Type | Purpose |
|---|---|---|
| `tenant_id` | UUID | Owning tenant |
| `model_version_id` | UUID | Classifier version |
| `department_id` | UUID | Department class |
| `feature` | VARCHAR | Token |
| `token_count` | INTEGER | Count for the class |
| `log_probability` | NUMERIC | Smoothed log probability |

## Recommended support tables

- `tenant_memberships` for tenant-specific roles and department assignments
- `ticket_comments`
- `master_ticket_status_history`
- `child_report_status_history`
- `master_ticket_followers`
- `duplicate_decisions`
- `model_training_examples`
- `model_versions`
- `notifications`
- `audit_logs`
- `attachments`

## Indexes

Create these initial indexes:

- `users(lower(email))`
- `tenant_memberships(user_id, tenant_id)`
- `departments(tenant_id, name)`
- `categories(tenant_id, name)`
- `master_tickets(tenant_id, status, priority_score)`
- `master_tickets(tenant_id, category_id, created_at)`
- `child_reports(tenant_id, master_ticket_id, created_at)`
- `child_reports(tenant_id, reporter_user_id, created_at)`
- `model_vocabulary(tenant_id, model_version_id, feature)`
- `model_class_weights(tenant_id, model_version_id, department_id, feature)`
- `master_ticket_followers(tenant_id, master_ticket_id, user_id)`

## Tenant integrity

Do not rely on application checks alone. Use composite foreign keys where practical.

The SQL schema lives in `server/src/db/migrations`. Its composite foreign keys require each Child Report, Master Ticket, category, department, and user membership to belong to the same tenant.

The schema stores global login accounts in `users`. It stores each tenant-specific role and department in `tenant_memberships`.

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
