# Algorithm design

The project implements the core algorithms in-house. These modules are deterministic and tested separately.

## Where the code is

| Step | File |
|---|---|
| Normalize, stem, n-grams | `server/src/algorithms/text/text.js` |
| TF-IDF and cosine similarity | `server/src/algorithms/similarity/tfidf.js` |
| Leader clustering and centroids | `server/src/algorithms/clustering/leader.js` |
| Naive Bayes department suggestion | `server/src/algorithms/classification/naive-bayes.js` |
| Urgency and priority ranking | `server/src/algorithms/priority/priority.js` |
| Submit pipeline that joins them | `server/src/modules/reports/submit-report.service.js` |

The algorithm files are pure. Their models are plain JSON, stored in `model_state`: `tfidf` is `{ docCount, df }`, `classifier` is the Naive Bayes model, and `settings` holds `threshold`, `windowDays`, `minDepartmentConfidence`, and `urgencyLexicon`.

## Implemented behavior and choices

- **Features** are words (`w:`), word bigrams (`b:`), and character trigrams (`c:`) in one vocabulary. English only. The stemmer is an ordered suffix list, so some stems are uneven (`running` becomes `runn`). It is applied the same way to training data and new reports.
- **Incremental IDF policy:** every submitted report adds its features to the `tfidf` statistics (a new `model_state` row). Existing ticket centroids are not recomputed when IDF drifts; use `centroidOf` to rebuild them after retraining.
- **Threshold:** the default is 0.3, chosen from the threshold sweep in [evaluation-results.md](./evaluation-results.md): 0.65 attached almost nothing (recall under 10%) because paraphrases of short reports score about 0.3 to 0.6. Re-tune it with `metricsBySimilarityBucket` on real verdicts.
- **Department suggestion** is stored on the report only when the top probability reaches `minDepartmentConfidence` (default 0.5). Class labels are department ids.
- **Priority recency `d`** is the half-life decay of time since the last active report (72 hours), so a quiet ticket drops. Velocity `r` is reports per day since the ticket opened, capped at 3 per day. Defaults: `wu=0.4, wg=0.4, wr=0.2`, `alpha=0.5, beta=0.5`, critical floor 80.
- **Urgency** combines the matched lexicon terms as `1 - product(1 - strength)`, so two weak words ("stuck" and "urgent") can pass the 0.7 flag cutoff together, or the default level when nothing matches. Keys are stems; keys of 4 letters or fewer must equal the token, longer keys match by prefix. The list centres on harm to people and property; see [evaluation-results.md](./evaluation-results.md#urgency-keywords). Staff urgency overrides keywords.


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
4. Remove configured stopwords.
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

Use one campus-wide vocabulary and a model version, stored in `model_state`. Rebuild or incrementally update IDF statistics under a documented policy. Do not compare vectors generated from incompatible model versions.

## Candidate eligibility

A Master Ticket is eligible only when all of these conditions pass:

- It is open or in progress.
- It is active and not closed beyond the configured retention period.
- It uses a compatible category.
- It uses a compatible campus or department scope.
- It falls inside the configured temporal window.

Candidate filtering reduces the similarity work and avoids comparing against closed tickets.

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

The configured threshold controls automatic assignment. The default of 0.3 comes from the sweep in [evaluation-results.md](./evaluation-results.md). Re-tune it using labeled validation data.

Staff grade each grouping with a verdict, `right` or `wrong`. Wrong verdicts and the stored similarity scores support threshold tuning (see Evaluation).

## Department classification

Use a custom Multinomial Naive Bayes classifier.

The predicted department is:

```text
arg max of log(prior(class)) + sum(count(term) * log(probability(term, class)))
```

Each department has prior and feature probabilities. Laplace smoothing prevents zero probabilities.

Training records contain:

- Normalized report text
- Confirmed department
- Optional urgency label

Mark seeded examples separately from real institutional data.

## Urgency detection

The first implementation can use a configured urgency lexicon.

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

## Evaluation

Duplicate-detection quality comes from staff verdicts, not from where staff later move or merge reports. Each Child Report records how the algorithm placed it:

- Attached to an existing ticket: `similarity_score` is set.
- Opened a new ticket: `similarity_score` is empty.

Staff grade a placement with a verdict event, `right` or `wrong`. The latest verdict wins.

| Placement | Verdict `right` | Verdict `wrong` |
|---|---|---|
| Attached (score set) | True positive | False positive |
| New ticket (no score) | True negative | False negative (it was a duplicate) |

```text
precision = TP / (TP + FP)
recall    = TP / (TP + FN)
F1        = 2 * precision * recall / (precision + recall)
```

Only graded reports count. A ratio with no denominator is reported as not computable, not as 0. Withdrawn reports and manual placements are not graded.

The `child_review` view computes the outcome of every report. `evaluation.model.js` returns the counts and ratios, and `metricsBySimilarityBucket` groups attached reports by score so the threshold can be tuned: pick the lowest threshold whose bucket precision stays acceptable.

## Model version safety

```mermaid
stateDiagram-v2
    [*] --> Training
    Training --> Validated: Pass evaluation thresholds
    Validated --> Active: Publish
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
