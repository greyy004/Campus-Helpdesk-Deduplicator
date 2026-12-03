# User and system flows

This document shows the expected behavior for reporters, staff, administrators, and the duplicate detection pipeline.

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
