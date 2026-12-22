// Prioritized ticket queue for staff.

import { api } from '../../shared/api.js'
import { navigate, useLoad } from '../../shared/hooks.js'
import { Badge, ErrorText } from '../../shared/ui.jsx'

export default function Queue() {
  const { data, error, loading, reload } = useLoad(() => api.get('/tickets'))

  return (
    <section>
      <div className="row">
        <h2>Ticket queue</h2>
        <button className="secondary" onClick={reload}>Refresh</button>
      </div>
      <ErrorText error={error?.message} />
      {loading && <p className="muted">Loading…</p>}
      {data?.tickets.length === 0 && <p className="muted">No active tickets.</p>}
      {data?.tickets.length > 0 && (
        <table>
          <thead>
            <tr>
              <th>Priority</th><th>Ticket</th><th>Status</th><th>Reports</th><th>Reporters</th><th>Urgency</th>
            </tr>
          </thead>
          <tbody>
            {data.tickets.map((t) => (
              <tr key={t.id} className="clickable" onClick={() => navigate(`/tickets/${t.id}`)}>
                <td><strong>{t.priorityScore}</strong></td>
                <td>{t.title}</td>
                <td><Badge value={t.status} /></td>
                <td>{t.reportCount}</td>
                <td>{t.uniqueReporters}</td>
                <td>{t.staffUrgency ?? <span className="muted">{t.urgencySource}</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}
