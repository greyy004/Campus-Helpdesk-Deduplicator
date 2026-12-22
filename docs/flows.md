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
    API->>DB: Verify category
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
    Validate[Validate user, category, and text]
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

Candidate tickets must be open and in the report's category. Temporal windows are filters, not proof of duplication.

## Real-time suggestion flow

```mermaid
sequenceDiagram
    participant R as Reporter
    participant C as React client
    participant API as Suggestion endpoint

    R->>C: Type report text
    C->>C: Wait for typing pause
    C->>C: Check minimum text length
    C->>API: GET suggestions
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
    Verdict[Grade the grouping: right or wrong]
    Reject[Move the report to another ticket]
    Merge[Merge a duplicate ticket]
    Assign[Assign department]
    Status[Change status]
    Resolve[Resolve Master Ticket]

    Queue --> Filter
    Filter --> Detail
    Detail --> Review
    Review --> Decide
    Decide --> Verdict
    Decide --> Reject
    Decide --> Merge
    Detail --> Assign
    Detail --> Status
    Status --> Resolve
```

Every staff decision is one row in `ticket_events`. Moving a report or merging tickets fixes the grouping but does not grade the algorithm. The grade is a separate `verdict` event, `right` or `wrong`, recorded on the report. Precision and recall are computed from verdicts only, so they do not depend on how staff chose to fix a mistake.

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

Individual Child Reports keep their own status, recorded as `child_status` events. Closing a Master Ticket closes every report that is still active, with one event per report. Withdrawn reports stay withdrawn.

## Admin configuration flow

```mermaid
flowchart TD
    Admin[Campus administrator]
    Settings[Settings]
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

Save settings as a new `model_state` row with the administrator and time. Older rows stay as the history of previous values.
