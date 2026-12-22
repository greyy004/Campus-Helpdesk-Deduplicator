# Secluva client

React + Vite single-page app for the Secluva helpdesk. It talks to the Express API under `/api`.

## Run

Start the server first (see `docs/README.md`), then:

```powershell
cd client
npm install
npm run dev
```

Open http://localhost:5173. Vite forwards `/api` to `http://localhost:3000`.

## Screens by role

| Role | Screens |
|---|---|
| Student, faculty | Report an issue (with live duplicate suggestions), My reports (withdraw) |
| Staff | Ticket queue, ticket detail (status, department, urgency, merge, move reports, grade placements, comments), analytics |
| Admin | Everything staff can do, plus departments, categories, algorithm settings, and account creation |

Sign up creates student or faculty accounts. Create the first admin with `npm run admin:create` in `server`, then create staff from the Admin screen.

## Code layout

- `src/shared/` API wrapper, sign-in state, hooks, and small components.
- `src/features/<area>/` screens grouped by workflow: `auth`, `reports`, `tickets`, `admin`.
- Routing is hash-based (`#/tickets/<id>`), so there is no router dependency.
