// The signed-in user's reports, with withdraw.

import { api } from '../../shared/api.js'
import { useAction, useLoad } from '../../shared/hooks.js'
import { Badge, ErrorText } from '../../shared/ui.jsx'

const WITHDRAWABLE = ['open', 'in_progress', 'resolved']

export default function MyReports() {
  const { data, error, loading, reload } = useLoad(() => api.get('/reports/me'))
  const action = useAction(reload)

  return (
    <section>
      <h2>My reports</h2>
      <ErrorText error={error?.message ?? action.error} />
      {loading && <p className="muted">Loading…</p>}
      {data?.reports.length === 0 && <p className="muted">You have not reported anything yet.</p>}
      <ul className="list">
        {data?.reports.map((r) => (
          <li key={r.id} className="card row">
            <div>
              <strong>{r.title}</strong>
              <div className="muted">{new Date(r.created_at).toLocaleString()}</div>
            </div>
            <Badge value={r.status} />
            {WITHDRAWABLE.includes(r.status) && (
              <button
                className="secondary"
                disabled={action.busy}
                onClick={() => action.run(() => api.post(`/reports/${r.id}/withdraw`))}
              >
                Withdraw
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
