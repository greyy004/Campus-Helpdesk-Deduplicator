// One ticket: staff actions, its reports, and its timeline.

import { useState } from 'react'
import { api } from '../../shared/api.js'
import { navigate, useAction, useLoad } from '../../shared/hooks.js'
import { percent } from '../../shared/format.js'
import { Badge, ErrorText } from '../../shared/ui.jsx'

// Next statuses staff can choose, mirroring the server rules.
const NEXT_STATUS = {
  open: ['in_progress'],
  in_progress: ['resolved', 'open'],
  resolved: ['closed', 'in_progress'],
}

// Turns a timeline event into a short sentence.
function describe(event, names) {
  const name = (id) => names[id] ?? id
  switch (event.kind) {
    case 'comment': return event.body
    case 'status': return `Status ${event.from_value} → ${event.to_value}`
    case 'child_status': return `Report ${event.from_value} → ${event.to_value}`
    case 'department': return `Department set to ${name(event.to_value)}`
    case 'urgency': return `Urgency set to ${event.to_value}`
    case 'verdict': return `Placement graded ${event.to_value}`
    case 'reject': return `Report moved to ${name(event.to_value)}`
    case 'merge': return `Merged into ${name(event.to_value)}`
    default: return event.kind
  }
}

export default function TicketDetail({ ticketId }) {
  const { data, error, reload } = useLoad(async () => {
    const [detail, departments, categories, queue] = await Promise.all([
      api.get(`/tickets/${ticketId}`),
      api.get('/departments'),
      api.get('/categories'),
      api.get('/tickets'),
    ])
    return { ...detail, departments: departments.departments, categories: categories.categories, queue: queue.tickets }
  }, [ticketId])
  const action = useAction(reload)
  const [comment, setComment] = useState('')

  if (error) return <ErrorText error={error.message} />
  if (!data) return <p className="muted">Loading…</p>

  const { ticket, reports, events, departments, categories, queue } = data
  const others = queue.filter((t) => t.id !== ticketId)
  const names = Object.fromEntries([
    ...departments.map((d) => [d.id, d.name]),
    ...queue.map((t) => [t.id, t.title]),
  ])
  const closed = ticket.status === 'closed' || ticket.status === 'merged'
  const category = categories.find((c) => c.id === ticket.category_id)?.name

  // Sends an update to this ticket.
  const patch = (path, body) => action.run(() => api.patch(`/tickets/${ticketId}/${path}`, body))
  // Reads the chosen value of a select next to a button.
  const choose = (event) => event.target.previousSibling.value

  return (
    <section>
      <button className="link" onClick={() => navigate('/')}>← Back to queue</button>
      <div className="row">
        <h2>{ticket.title}</h2>
        <Badge value={ticket.status} />
      </div>
      <p className="muted">
        {category} · Department: {names[ticket.department_id] ?? 'not assigned'} · Urgency: {ticket.staff_urgency ?? 'not set'}
      </p>
      <ErrorText error={action.error} />

      {!closed && (
        <div className="card actions">
          <div>
            <strong>Status:</strong>{' '}
            {(NEXT_STATUS[ticket.status] ?? []).map((to) => (
              <button key={to} disabled={action.busy} onClick={() => patch('status', { to })}>
                {to.replace('_', ' ')}
              </button>
            ))}
          </div>
          <div>
            <select defaultValue="">
              <option value="" disabled>Department</option>
              {departments.filter((d) => d.is_active).map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
            <button disabled={action.busy} onClick={(e) => choose(e) && patch('department', { departmentId: choose(e) })}>Assign</button>
          </div>
          <div>
            <select defaultValue="">
              <option value="" disabled>Urgency</option>
              {['normal', 'high', 'critical'].map((u) => <option key={u}>{u}</option>)}
            </select>
            <button disabled={action.busy} onClick={(e) => choose(e) && patch('urgency', { urgency: choose(e) })}>Set</button>
          </div>
          <div>
            <select defaultValue="">
              <option value="" disabled>Merge into…</option>
              {others.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
            </select>
            <button
              className="danger"
              disabled={action.busy}
              onClick={(e) => choose(e) && action.run(async () => {
                await api.post(`/tickets/${ticketId}/merge`, { targetTicketId: choose(e) })
              })}
            >
              Merge
            </button>
          </div>
        </div>
      )}

      <h3>Reports</h3>
      <table>
        <thead>
          <tr><th>Report</th><th>Status</th><th>Match</th><th>Placement</th><th /></tr>
        </thead>
        <tbody>
          {reports.map((r) => (
            <tr key={r.id}>
              <td>
                <strong>{r.title}</strong>
                <div className="muted">{r.description}</div>
              </td>
              <td><Badge value={r.status} /></td>
              <td>{r.similarity_score === null ? 'new ticket' : percent(r.similarity_score)}</td>
              <td>
                {r.auto_master_ticket_id && r.status !== 'withdrawn' && (
                  <>
                    <button className="secondary" disabled={action.busy}
                      onClick={() => action.run(() => api.post(`/reports/${r.id}/verdict`, { verdict: 'right' }))}>Right</button>
                    <button className="secondary" disabled={action.busy}
                      onClick={() => action.run(() => api.post(`/reports/${r.id}/verdict`, { verdict: 'wrong' }))}>Wrong</button>
                  </>
                )}
              </td>
              <td>
                {!closed && (r.status === 'open' || r.status === 'in_progress') && (
                  <>
                    <select defaultValue="">
                      <option value="" disabled>Move to…</option>
                      {others.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
                    </select>
                    <button className="secondary" disabled={action.busy}
                      onClick={(e) => choose(e) && action.run(() => api.post(`/reports/${r.id}/reject`, { toTicketId: choose(e) }))}>Move</button>
                  </>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <h3>Timeline</h3>
      <ul className="timeline">
        {events.map((e) => (
          <li key={e.id}>
            <span className="muted">{new Date(e.created_at).toLocaleString()}</span> {describe(e, names)}
          </li>
        ))}
      </ul>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault()
          action.run(async () => {
            await api.post(`/tickets/${ticketId}/comments`, { body: comment })
            setComment('')
          })
        }}
      >
        <input value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Add a comment" maxLength={2000} required />
        <button disabled={action.busy}>Comment</button>
      </form>
    </section>
  )
}
