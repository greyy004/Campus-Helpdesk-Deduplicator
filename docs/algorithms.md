# Algorithm design

The project implements the core algorithms in-house. These modules must be deterministic, tenant-scoped, and tested separately.

## Processing pipeline

```mermaid
flowchart LR
    Text[Report text]
    Normalize[Normalize and tokenize]
    Features[Word and character n-grams]
    TFIDF[TF-IDF vector]
    Similarity[Cosine similarity]
    Cluster[Leader clustering]
    Bayes[Naive Bayes department classifier]
    Urgency[Urgency score]
    Priority[Priority score]

    Text --> Normalize
    Normalize --> Features
    Features --> TFIDF
    TFIDF --> Similarity
    Similarity --> Cluster
    Normalize --> Bayes
    Normalize --> Urgency
    Cluster --> Priority
    Bayes --> Priority
    Urgency --> Priority
```

## Text normalization

Normalize a combined title and description.

The normalization pipeline is:

1. Convert Unicode and lowercase text.
2. Normalize punctuation and whitespace.
3. Split the text into tokens.
4. Remove tenant-configured stopwords.
5. Apply ordered suffix rules.
6. Generate word n-grams.
7. Generate character n-grams.

Preserve numbers and campus identifiers such as `Lab 2` and `Room 204`. Preserve negation words such as `not`.

Use the same normalization rules for training data and incoming reports. Document the supported language and stemming limitations.

Example:

```text
Input: "Lab 2 projector is disconnected!"
Tokens: ["lab", "2", "projector", "disconnect"]
Word n-grams: ["lab", "lab 2", "2 projector", "projector disconnect"]
Character n-grams: ["pro", "roj", "oje", "jec", "ect", "cto", "tor"]
```

## TF-IDF vectors

Represent each document with a sparse map.

For term frequency:

```text
TF(t,d) = 1 + log(count(t,d))
```

For inverse document frequency:

```text
IDF(t) = log((N + 1) / (df(t) + 1)) + 1
```

Store:

```text
weight(t,d) = TF(t,d) * IDF(t)
```

Calculate cosine similarity with sparse vectors:

```text
dot(a,b) / (magnitude(a) * magnitude(b))
```

Return zero if either vector has zero magnitude.

Use tenant-scoped vocabulary and a model version. Rebuild or incrementally update IDF statistics under a documented policy. Do not compare vectors generated from incompatible model versions.

## Candidate eligibility

A Master Ticket is eligible only when all of these conditions pass:

- It belongs to the active tenant.
- It is active and not closed beyond the configured retention period.
- It uses a compatible category.
- It uses a compatible campus or department scope.
- It falls inside the configured temporal window.

Candidate filtering reduces the similarity work and prevents cross-tenant comparisons.

## Incremental clustering

The system uses leader clustering.

```mermaid
flowchart TD
    Report[Incoming report vector]
    Candidates[Eligible Master Tickets]
    Scores[Calculate centroid similarity]
    Best[Choose highest score]
    Threshold{Score at least threshold?}
    Assign[Assign Child Report]
    Update[Update centroid]
    New[Create new Master Ticket]

    Report --> Candidates
    Candidates --> Scores
    Scores --> Best
    Best --> Threshold
    Threshold -->|Yes| Assign
    Assign --> Update
    Threshold -->|No| New
```

Use this centroid update:

```text
newCentroid = (oldCount * oldCentroid + reportVector) / (oldCount + 1)
```

The configured tenant threshold controls automatic assignment. An initial value such as 0.65 can support experiments. Tune the value using labeled validation data.

Before assignment, also check staff separation decisions. Staff may confirm or reject a grouping.

## Department classification

Use a custom Multinomial Naive Bayes classifier.

The predicted department is:

```text
arg max of log(prior(class)) + sum(count(term) * log(probability(term, class)))
```

Each department has prior and feature probabilities. Laplace smoothing prevents zero probabilities.

Training records contain:

- Tenant or institution scope
- Normalized report text
- Confirmed department
- Optional urgency label

Mark seeded examples separately from real institutional data.

## Urgency detection

The first implementation can use a tenant-configured urgency lexicon.

Assign stronger urgency scores to terms that indicate immediate or severe impact. Staff-confirmed urgency takes precedence over suggested urgency.

The system must expose the source of the urgency result:

- Staff confirmation
- Urgency keywords
- Default level

## Priority ranking

The priority score combines four signals:

| Signal | Meaning |
|---|---|
| `u` | Unique affected reporters |
| `g` | Effective urgency |
| `r` | Recent report velocity |
| `d` | Age decay |

One initial formula is:

```text
score = 100 * (wu*u + wg*g + wr*r) * (alpha + beta*d)
```

Use weights where `wu + wg + wr = 1` and `alpha + beta = 1`.

Apply a minimum priority floor to staff-confirmed critical tickets. Exclude resolved and closed tickets from the active queue.

## Model version safety

```mermaid
stateDiagram-v2
    [*] --> Training
    Training --> Validated: Pass evaluation thresholds
    Validated --> Active: Publish for tenant
    Active --> Replaced: New model accepted
    Replaced --> [*]
```

Store model metadata, training examples, corpus statistics, vocabulary, and class weights. Recalculate Master Ticket centroids when a model version changes.

## Core constraints

Do not use these for core duplicate detection or ranking:

- External AI or LLM APIs
- Hosted NLP services
- Black-box embedding services
- Third-party TF-IDF implementations
- Ready-made cosine similarity implementations
- Ready-made clustering libraries
- Ready-made classification libraries
- External map or geographic APIs
