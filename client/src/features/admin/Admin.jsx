// Admin screens: departments, categories, settings, and accounts.

import { useState } from 'react'
import { api } from '../../shared/api.js'
import { useAction, useLoad } from '../../shared/hooks.js'
import { ErrorText, Field } from '../../shared/ui.jsx'

// A list with an add form, used for departments and categories.
function NamedList({ title, path, listKey }) {
  const { data, reload } = useLoad(() => api.get(path))
  const action = useAction(reload)
  const [name, setName] = useState('')

  return (
    <div className="card">
      <h3>{title}</h3>
      <ul>{data?.[listKey].map((item) => <li key={item.id}>{item.name}</li>)}</ul>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault()
          action.run(async () => {
            await api.post(path, { name })
            setName('')
          })
        }}
      >
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="New name" required />
        <button disabled={action.busy}>Add</button>
      </form>
      <ErrorText error={action.error} />
    </div>
  )
}

// Edits the algorithm settings.
function Settings() {
  const { data } = useLoad(() => api.get('/settings'))
  const action = useAction()
  const [form, setForm] = useState({})
  const [saved, setSaved] = useState(false)
  const value = (key, fallback) => form[key] ?? data?.settings[key] ?? fallback

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value })

  // Saves only the fields that were changed.
  const save = (e) => {
    e.preventDefault()
    const body = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, Number(v)]))
    action.run(async () => {
      await api.patch('/settings', body)
      setForm({})
      setSaved(true)
    })
  }

  return (
    <form className="card" onSubmit={save}>
      <h3>Algorithm settings</h3>
      <Field label="Similarity threshold (0–1)">
        <input type="number" step="0.01" min="0" max="1" value={value('threshold', 0.65)} onChange={set('threshold')} />
      </Field>
      <Field label="Ticket window (days)">
        <input type="number" min="1" max="365" value={value('windowDays', 30)} onChange={set('windowDays')} />
      </Field>
      <Field label="Minimum department confidence (0–1)">
        <input type="number" step="0.05" min="0" max="1" value={value('minDepartmentConfidence', 0.5)} onChange={set('minDepartmentConfidence')} />
      </Field>
      <ErrorText error={action.error} />
      {saved && <p className="muted">Saved.</p>}
      <button disabled={action.busy || Object.keys(form).length === 0}>Save</button>
    </form>
  )
}

// Creates an account with any role.
function NewUser() {
  const departments = useLoad(() => api.get('/departments'))
  const action = useAction()
  const empty = { email: '', password: '', displayName: '', role: 'staff', departmentId: '' }
  const [form, setForm] = useState(empty)
  const [created, setCreated] = useState(null)
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value })

  return (
    <form
      className="card"
      onSubmit={(e) => {
        e.preventDefault()
        action.run(async () => {
          await api.post('/users', { ...form, departmentId: form.role === 'staff' ? form.departmentId : undefined })
          setCreated(form.email)
          setForm(empty)
        })
      }}
    >
      <h3>Create account</h3>
      <Field label="Name"><input value={form.displayName} onChange={set('displayName')} required /></Field>
      <Field label="Email"><input type="email" value={form.email} onChange={set('email')} required /></Field>
      <Field label="Password"><input type="password" value={form.password} onChange={set('password')} minLength={8} required /></Field>
      <Field label="Role">
        <select value={form.role} onChange={set('role')}>
          {['student', 'faculty', 'staff', 'admin'].map((r) => <option key={r}>{r}</option>)}
        </select>
      </Field>
      {form.role === 'staff' && (
        <Field label="Department">
          <select value={form.departmentId} onChange={set('departmentId')} required>
            <option value="">Choose</option>
            {departments.data?.departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </Field>
      )}
      <ErrorText error={action.error} />
      {created && <p className="muted">Created {created}.</p>}
      <button disabled={action.busy}>Create</button>
    </form>
  )
}

export default function Admin() {
  return (
    <section>
      <h2>Administration</h2>
      <div className="grid">
        <NamedList title="Departments" path="/departments" listKey="departments" />
        <NamedList title="Categories" path="/categories" listKey="categories" />
        <Settings />
        <NewUser />
      </div>
    </section>
  )
}
