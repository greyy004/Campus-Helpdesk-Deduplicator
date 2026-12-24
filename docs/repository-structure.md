# Repository structure

Secluva has a React/Vite client, an Express/PostgreSQL server, and project documentation. Keep those three boundaries. Organize backend behavior by domain, and add folders only when implementation gives them an owner.

The tree below marks current paths and future growth points. A future path is guidance, not a request to create an empty directory.

```text
Secluva/
├── docs/                                  # Current
├── client/                                # Current
│   ├── package.json                       # Current
│   ├── public/                            # Current
│   └── src/                               # Current
│       ├── main.jsx                       # Current: browser entry point
│       ├── App.jsx                        # Current: sign-in gate, navigation, page routing
│       ├── features/                      # Current: screens by workflow
│       │   ├── auth/                      # Current: sign in and sign up
│       │   ├── reports/                   # Current: new report, my reports
│       │   ├── tickets/                   # Current: queue, ticket detail, analytics
│       │   └── admin/                     # Current: departments, categories, settings, users
│       └── shared/                        # Current: api, auth state, hooks, ui
└── server/                                # Current
    ├── package.json                       # Current
    ├── src/                               # Current
    │   ├── app.js                         # Current: createApp() builds the app and mounts routes
    │   ├── server.js                      # Current: process startup
    │   ├── db/                            # Current
    │   │   ├── README.md                  # Current
    │   │   ├── migrations/001_schema.sql  # Current: the whole schema
    │   │   ├── migrate.js                 # Current
    │   │   ├── pool.js                    # Current
    │   │   ├── transaction.js             # Current: withTransaction helper
    │   │   └── create-admin.js            # Current: creates the first admin
    │   ├── modules/                       # Current: domain-owned code
    │   │   ├── auth/                      # Current: password.js, token.js, auth.routes.js
    │   │   ├── settings/, analytics/      # Current: *.routes.js
    │   │   ├── user/                      # Current: user.model.js
    │   │   ├── department/                # Current: department.model.js
    │   │   ├── category/                  # Current: category.model.js
    │   │   ├── reports/                   # Current: reports.model.js, reports.service.js, submit-report.service.js, reports.routes.js
    │   │   ├── tickets/                   # Current: tickets.model.js, tickets.rules.js, tickets.service.js, tickets.routes.js
    │   │   ├── evaluation/                # Current: evaluation.metrics.js, evaluation.model.js
    │   │   └── model-state/               # Current: model-state.model.js
    │   ├── middleware/                    # Current: auth.js, validate.js, http-error.js
    │   └── algorithms/                    # Current: pure algorithms
    │       ├── text/                      # Current: text.js
    │       ├── similarity/                # Current: tfidf.js
    │       ├── clustering/                # Current: leader.js
    │       ├── classification/            # Current: naive-bayes.js
    │       └── priority/                  # Current: priority.js
    ├── eval/                              # Current: dataset and `npm run eval` experiments
    └── test/                              # Current: rules, workflow, and API tests
```

Only entries marked `Add` are future paths. Keep the existing package roots, entry points, migrations, model files, and tests in place.

## Keep domain behavior together

Use `server/src/modules/<domain>/` for code owned by one business area. The existing user, department, category, reports, tickets, evaluation, and model-state modules already keep SQL queries and rules with their domain.

As a domain gains behavior, add only the files it needs. For example:

```text
server/src/modules/reports/
├── reports.routes.js
├── reports.controller.js
├── reports.validation.js
├── reports.service.js
└── reports.model.js
```

Routes connect the HTTP boundary to the domain. Controllers map request and response data. Validation middleware checks untrusted request data before calling a domain operation. Services coordinate multi-step behavior, transactions, and algorithms when needed. Models own parameterized SQL queries. A small operation does not need every file in this example.

Put reusable HTTP concerns such as authentication, authorization, and error handling in `server/src/middleware/` when they have real callers. A domain can keep its own validation middleware beside its routes. Do not repeat request validation in services or models. Keep database constraints for stored shape, uniqueness, and append-only history.

Keep PostgreSQL connection and migration infrastructure in `server/src/db/`. Do not put runtime queries there. The migration runner records applied migration filenames, so do not edit `001_schema.sql` once it has run on a database you keep. Add a new numbered migration for each later schema change.

## Keep algorithms independent

Put deterministic computation in `server/src/algorithms/` when implementation starts. Text normalization, vector scoring, clustering, classification, and priority calculations should not import Express, read environment variables, or query PostgreSQL.

Domain services can call pure algorithms and store their results through domain models. Keep a multi-step operation, such as report assignment or a staff decision, in one transaction-owning service rather than spreading its behavior across route handlers and algorithms.

Create `server/src/jobs/` only if the product adds asynchronous work that needs its own lifecycle, retries, or scheduling. The current project has no job runner.

## Grow the client by workflow

Group client code by user-visible workflow (`auth`, `reports`, `tickets`, `admin`). `shared/` holds the API wrapper, sign-in state, hooks, and small components that more than one feature uses.

Do not create empty `components/`, `hooks/`, `pages/`, or `lib/` directories as a default. A feature folder should make ownership clearer, not serve as a file-kind bucket.

## Keep the current package boundary

Keep `client/` and `server/` as separate packages. They have separate manifests, dependencies, and commands. There is no shared code package or build orchestration need today. Introduce a workspace or shared package only when the client and server have a concrete shared contract that benefits from it.

Keep API and database integration tests under `server/test/`. Add focused unit tests with new algorithms and modules. Split tests into `unit/` and `integration/` only when the test count makes the current layout hard to navigate. The client can add tests beside a feature when it has testable UI behavior.

## Adopt the structure incrementally

1. Keep all current paths and package commands unchanged.
2. Implement one vertical feature at a time. Add a populated domain module for its first endpoint or use case.
3. Add validation middleware at the HTTP boundary. Keep database integrity rules in PostgreSQL.
4. Add a service only when a domain operation needs orchestration or a transaction.
5. Add each algorithm folder when its implementation phase begins.
6. Add a client feature folder for each new workflow.
7. Update [API and module boundaries](./api-and-modules.md) and [system architecture](./architecture.md) as implementation changes the planned boundaries.

This approach avoids a disruptive reorganization and keeps each future feature close to the data and behavior it owns.

## Selection note

Three proposals converged on keeping the client and server packages, grouping backend behavior by domain, separating pure algorithms from persistence, and adding folders only when implementation starts. Candidate three is the base because it keeps the current tree small while making future boundaries explicit.

Scores use the five selection criteria from the review. Each score is from 1 to 5.

| Criterion | Candidate 1 | Candidate 2 | Candidate 3 |
|---|---:|---:|---:|
| Fit with the current client and server | 5 | 5 | 5 |
| Domain ownership and query/schema separation | 5 | 4 | 5 |
| Planned features, algorithms, and tests | 4 | 4 | 4 |
| Avoids premature layers and packages | 4 | 5 | 5 |
| Low-risk adoption and migration safety | 5 | 5 | 5 |
| **Total** | **23** | **23** | **24** |

The final guide keeps two useful points from the other proposals. Candidate one clearly separates Express app composition from process startup and adds service files only for operations that need orchestration. Candidate two labels existing paths separately from future paths and warns against moving applied migrations.

The proposals had no dropouts. The independent cross-judge was skipped because the listed model fallbacks, `opus`, `fable`, `sonnet`, and `haiku`, were unavailable. The parent model was not exposed, so the model-family check could not run. The scores above are the direct rubric assessment, not an independent review.
