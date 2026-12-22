// Report form with live duplicate suggestions.

import { useEffect, useState } from 'react'
import { api } from '../../shared/api.js'
import { navigate, useAction, useLoad } from '../../shared/hooks.js'
import { Badge, ErrorText, Field } from '../../shared/ui.jsx'
import { percent } from '../../shared/format.js'

export default function NewReport() {
  const categories = useLoad(() => api.get('/categories'))
  const [form, setForm] = useState({ categoryId: '', title: '', description: '' })
  const [suggestions, setSuggestions] = useState([])
  const [result, setResult] = useState(null)
  const { run, error, busy } = useAction()

  const set = (key) => (event) => setForm({ ...form, [key]: event.target.value })
  const ready = form.categoryId && form.title.trim() && form.description.trim()

  // Asks for matching tickets half a second after typing stops.
  useEffect(() => {
    if (!ready) return
    const timer = setTimeout(() => {
      api
        .post('/reports/suggestions', form)
        .then((data) => setSuggestions(data.suggestions))
        .catch(() => setSuggestions([]))
    }, 500)
    return () => clearTimeout(timer)
  }, [form, ready])

  // Submits the report and shows where it was placed.
  const submit = (event) => {
    event.preventDefault()
    run(async () => {
      setResult(await api.post('/reports', form))
      setForm({ categoryId: form.categoryId, title: '', description: '' })
      setSuggestions([])
    })
  }

  const active = categories.data?.categories.filter((c) => c.is_active) ?? []

  return (
    <section>
      <h2>Report an issue</h2>
      {result && (
        <div className="card success">
          <p>
            <strong>Report received.</strong>{' '}
            {result.placement.attached
              ? `Grouped with the existing ticket "${result.ticket.title}" (${percent(result.placement.similarityScore)} match).`
              : `Opened a new ticket "${result.ticket.title}".`}
          </p>
          <button type="button" onClick={() => navigate('/mine')}>View my reports</button>
        </div>
      )}
      <form onSubmit={submit} className="card">
        <Field label="Category">
          <select value={form.categoryId} onChange={set('categoryId')} required>
            <option value="">Choose a category</option>
            {active.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </Field>
        <Field label="Title">
          <input value={form.title} onChange={set('title')} maxLength={200} required />
        </Field>
        <Field label="Description">
          <textarea value={form.description} onChange={set('description')} rows={5} maxLength={5000} required />
        </Field>
        {suggestions.length > 0 && (
          <div className="suggestions">
            <p className="muted">Similar open tickets:</p>
            <ul>
              {suggestions.map((s) => (
                <li key={s.ticketId}>
                  {s.title} — {percent(s.score)} {s.likelyDuplicate && <Badge value="likely_duplicate" />}
                </li>
              ))}
            </ul>
          </div>
        )}
        <ErrorText error={error} />
        <button disabled={busy || !ready}>Submit report</button>
      </form>
    </section>
  )
}
