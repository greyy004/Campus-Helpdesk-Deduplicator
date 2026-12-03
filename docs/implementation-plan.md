# Implementation plan

Build the reporting and resolution workflow before optional analytics. Add and verify one layer at a time.

## Recommended phases

```mermaid
flowchart TD
    P1["Phase 1: Requirements and design<br/>ER model and API boundaries"]
    P2["Phase 2: Web foundation<br/>Authentication, tenant isolation, and reports"]
    P3["Phase 3: Ticket workflow<br/>Master Tickets, Child Reports, and staff actions"]
    P4["Phase 4: Text processing<br/>Normalization, stemming, and n-grams"]
    P5["Phase 5: Duplicate engine<br/>TF-IDF, cosine similarity, and clustering"]
    P6["Phase 6: Classification<br/>Department prediction, urgency, and priority"]
    P7["Phase 7: Administration<br/>Configuration, analytics, and audit logs"]
    P8["Phase 8: Evaluation<br/>Tests, metrics, and security review"]
    P9["Phase 9: Release<br/>Deployment, user guide, and final report"]

    P1 --> P2 --> P3 --> P4 --> P5 --> P6 --> P7 --> P8 --> P9
```

## Phase 1: requirements and design

Deliverables:

- Confirmed roles and permissions
- Tenant isolation rules
- Database migrations
- API route map
- Use cases
- Architecture diagrams

## Phase 2: web foundation

Implement:

- PostgreSQL connection
- Migration runner
- Authentication
- Password hashing
- Tenant resolution
- Server-side authorization
- Basic departments and categories
- Report submission

Exit check:

- A logged-in reporter can create a report.
- The database stores one tenant, category, reporter, and report record.
- A user cannot access another tenant's data.

## Phase 3: ticket management

Implement:

- Master Ticket creation
- Child Report linking
- Ticket status history
- Department assignment
- Comments
- Staff queue
- Follow and notification records

Exit check:

- One or more Child Reports can share a Master Ticket.
- Staff can assign and resolve the Master Ticket.
- Report history remains present after resolution.

## Phase 4: text processing

Implement:

- Lowercase and whitespace normalization
- Punctuation rules
- Stopword filtering
- Suffix stemming
- Word n-grams
- Character n-grams

Exit check:

- Unit tests cover punctuation, identifiers, spelling variants, stopwords, and negation.

## Phase 5: similarity and clustering

Implement:

- Tenant-scoped vocabulary
- Document frequency
- TF-IDF vectors
- Sparse cosine similarity
- Candidate retrieval
- Centroid update
- Duplicate assignment

Exit check:

- Exact duplicates receive a high score.
- Paraphrases receive a tunable score.
- Different categories do not become candidates.
- Cross-tenant candidates are impossible.

## Phase 6: classification and ranking

Implement:

- Multinomial Naive Bayes training
- Department prediction
- Urgency lexicon scoring
- Priority calculation
- Priority explanation values

Exit check:

- Unit tests cover priors, smoothing, urgency, and age decay.
- The UI shows why a ticket received a priority.

## Phase 7: administration and analytics

Implement:

- Similarity threshold settings
- Candidate time windows
- Stopword and urgency lexicons
- Model version records
- Tenant-scoped analytics
- Audit records

## Phase 8: testing and evaluation

Create:

- Unit tests for every algorithm
- Integration tests for report submission and assignment
- Security tests for tenant and role isolation
- Representative duplicate dataset
- Department training and test data
- Evaluation report

Required metrics:

| Area | Metrics |
|---|---|
| Duplicate pairs | Precision, recall, F1 |
| Clustering | Pairwise precision, recall, F1, manual review |
| Department classifier | Accuracy, per-class precision, per-class recall, macro F1 |
| Urgency | Precision and recall |
| Priority | Staff review and top-k confirmed urgency |

Keep training, validation, and test data separate.

## Phase 9: deployment and documentation

Prepare:

- Environment configuration
- Database migrations
- Seed data procedure
- Deployment guide
- User guide
- Backup and restore procedure
- Algorithm limitations
- Final evaluation report

Do not present synthetic data as real operational evidence.

## Definition of done

The project is complete when:

- A reporter can submit and track an issue.
- The system preserves each Child Report.
- Duplicate assignment stays tenant-scoped.
- Staff can confirm, reject, assign, update, and resolve tickets.
- Custom algorithms have unit tests.
- Integration tests cover the main workflow.
- Tenant isolation tests pass.
- Evaluation metrics use separate test data.
- Documentation explains assumptions and limitations.
