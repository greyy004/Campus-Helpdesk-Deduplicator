# User and system flows

This document shows the expected behavior for reporters, staff, administrators, and the duplicate detection pipeline.

## Tenant provisioning flow (proposed)

This flow is a design proposal. The current schema has no platform administrator role, tenant creator field, or invitation table. The application does not implement tenant provisioning or login yet.

Start with operator-only provisioning. A platform administrator creates a tenant and invites its first tenant administrator. Keep these roles separate: a platform administrator can create tenants, while a tenant administrator manages one tenant. A tenant membership with role `admin` must not grant platform-wide access.

### Proposed schema additions

Add these schema elements in a new migration. Do not edit migrations that have already run.

- Add a `platform_admins` table keyed by `user_id`, referencing `users(id)`. Track when the grant was created and, if needed, revoked. Bootstrap the first platform administrator through a controlled operator or deployment process.
- Add `tenants.created_by_user_id`, referencing `users(id)`. This records who created a tenant. It does not grant platform-administrator permission.
- Add a `tenant_invitations` table with a tenant, invited user, token hash, expiry, acceptance and revocation timestamps, and inviter.
- Allow an invited user to have a null `password_hash` until the user accepts the invitation. Add an invited state to `users.status` and `tenant_memberships.status`.
- Add a platform-level audit table for tenant creation and invitation actions. The existing tenant audit log is scoped to tenant memberships, so it cannot reliably record a platform administrator who is not a member of the new tenant.

Store only a hash of the one-time invitation token. Never store or email a plaintext password. Keep passwords and raw tokens out of audit records.

### Provisioning and invitation acceptance

```mermaid
sequenceDiagram
    actor P as Platform administrator
    participant API as Tenant provisioning API
    participant S as Provisioning service
    participant DB as PostgreSQL
    participant M as Mail service
    actor T as Tenant administrator

    P->>API: Submit tenant details and admin email
    API->>API: Authenticate and authorize platform admin
    API->>S: Validate request and start provisioning
    S->>DB: Begin transaction
    S->>DB: Create tenant with creator user ID
    S->>DB: Find or create global user
    S->>DB: Create tenant admin membership
    S->>DB: Store invitation token hash and audit event
    S->>DB: Commit
    S->>M: Send one-time invitation
    M-->>T: Deliver invitation link
    T->>API: Accept invitation and set password
    API->>S: Validate token and activate account
    S->>DB: Activate user and membership, consume invitation
```

The provisioning service must create the tenant, global user, tenant membership, invitation, and audit event in one database transaction. If a database write fails, roll back the transaction. Reuse an existing global user by email and do not change that user's password.

Send the invitation after the transaction commits. If email delivery fails, keep the pending invitation so an operator can retry or issue a replacement. Do not roll back tenant creation after the database transaction has committed.

When the invitee accepts, verify that the token has not expired or been used. In one transaction, set the password when the account is new, activate the user and membership, and mark the invitation accepted.

Use the database's existing unique constraints for tenant slugs, case-insensitive user emails, and `(tenant_id, user_id)` memberships. Use an idempotency key for provisioning retries so a client timeout does not create a second tenant. Record the platform actor in a platform audit log. A tenant's `admin` membership is separate from the platform administrator grant.

Keep the application boundary small. Authentication middleware identifies the actor, platform-admin middleware checks the separate grant, one provisioning service owns the transaction, and domain models run parameterized queries. Send invitations through a mail adapter after commit.

## Report submission

```mermaid
sequenceDiagram
    actor R as Reporter
    participant C as React client
    participant API as Express API
    participant DB as PostgreSQL
    participant D as Duplicate engine

    R->>C: Open report form
    R->>C: Enter category, title, and description
    C->>API: Request duplicate suggestions
    API->>D: Normalize and compare text
    D-->>API: Ranked candidate tickets
    API-->>C: Display suggestions
    R->>C: Submit report
    C->>API: Create Child Report
    API->>DB: Verify tenant and category
    API->>D: Run final assignment
    D->>DB: Assign or create Master Ticket
    API->>DB: Create Child Report in transaction
    API-->>C: Master Ticket reference
    C-->>R: Show confirmation and status link
```

Duplicate suggestions are advisory. The submitted report remains an independent Child Report.

## Duplicate assignment

```mermaid
flowchart TD
    Start([New Child Report])
    Validate[Validate tenant, user, category, and text]
    Normalize[Normalize and tokenize]
    Vector[Build TF-IDF vector]
    Candidates[Retrieve eligible active tickets]
    Compare[Calculate cosine similarity]
    Match{Highest score meets threshold?}
    Assign[Link report to existing Master Ticket]
    Create[Create a new Master Ticket]
    Update[Update centroid and priority]
    Save[Save report and assignment in one transaction]

    Start --> Validate
    Validate --> Normalize
    Normalize --> Vector
    Vector --> Candidates
    Candidates --> Compare
    Compare --> Match
    Match -->|Yes| Assign
    Match -->|No| Create
    Assign --> Update
    Create --> Update
    Update --> Save
```

Candidate tickets must match the tenant and compatible category or institutional context. Temporal windows are filters, not proof of duplication.

## Real-time suggestion flow

```mermaid
sequenceDiagram
    participant R as Reporter
    participant C as React client
    participant API as Suggestion endpoint

    R->>C: Type report text
    C->>C: Wait for typing pause
    C->>C: Check minimum text length
    C->>API: GET tenant-scoped suggestions
    API-->>C: Top limited matches
    C-->>R: Display suggestion panel
    R->>C: Continue or open a suggestion
```

Do not call the full clustering pipeline on each keystroke. Final assignment runs again when the report is submitted.

## Staff triage flow

```mermaid
flowchart LR
    Queue[Prioritized queue]
    Filter[Filter by status, department, category, or urgency]
    Detail[Open Master Ticket]
    Review[Review Child Reports]
    Decide{Duplicate decision}
    Confirm[Confirm grouping]
    Reject[Reject grouping]
    Assign[Assign department]
    Status[Change status]
    Resolve[Resolve Master Ticket]

    Queue --> Filter
    Filter --> Detail
    Detail --> Review
    Review --> Decide
    Decide -->|Confirm| Confirm
    Decide -->|Reject| Reject
    Detail --> Assign
    Detail --> Status
    Status --> Resolve
```

Staff corrections must be auditable. Rejected pairs must remain separate and must not be silently regrouped by the same model state.

## Master Ticket lifecycle

```mermaid
stateDiagram-v2
    [*] --> Open
    Open --> InProgress: Staff assigns or starts work
    InProgress --> Resolved: Issue repaired
    Resolved --> Closed: Reporting period ends
    Resolved --> InProgress: Issue reopens
    InProgress --> Open: Staff releases assignment
    Closed --> [*]
```

Individual Child Reports keep their own status history. Resolving a Master Ticket must not delete or incorrectly close every related report.

## Admin configuration flow

```mermaid
flowchart TD
    Admin[Campus administrator]
    Settings[Tenant settings]
    Departments[Departments]
    Categories[Categories]
    Threshold[Similarity threshold]
    Window[Candidate time window]
    Lexicon[Urgency lexicon]
    Stopwords[Stopword configuration]
    Model[Model version]
    Audit[Audit log]

    Admin --> Settings
    Admin --> Departments
    Admin --> Categories
    Admin --> Threshold
    Admin --> Window
    Admin --> Lexicon
    Admin --> Stopwords
    Admin --> Model
    Settings --> Audit
    Departments --> Audit
    Categories --> Audit
    Threshold --> Audit
    Window --> Audit
    Lexicon --> Audit
    Stopwords --> Audit
    Model --> Audit
```

Record configuration changes with the tenant, administrator, timestamp, and previous value.
