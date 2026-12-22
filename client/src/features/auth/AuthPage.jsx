// Sign-in and sign-up form.

import { useState } from 'react'
import { useAuth } from '../../shared/auth-context.js'
import { useAction } from '../../shared/hooks.js'
import { ErrorText, Field } from '../../shared/ui.jsx'

export default function AuthPage() {
  const { login, register } = useAuth()
  const [mode, setMode] = useState('login')
  const [form, setForm] = useState({ email: '', password: '', displayName: '', role: 'student' })
  const { run, error, busy } = useAction()

  const set = (key) => (event) => setForm({ ...form, [key]: event.target.value })

  // Sends the form as a login or a registration.
  const submit = (event) => {
    event.preventDefault()
    run(() => (mode === 'login' ? login(form.email, form.password) : register(form)))
  }

  return (
    <main className="auth">
      <h1>Secluva</h1>
      <p className="muted">Campus helpdesk</p>
      <form onSubmit={submit} className="card">
        <h2>{mode === 'login' ? 'Sign in' : 'Create account'}</h2>
        {mode === 'register' && (
          <>
            <Field label="Name">
              <input value={form.displayName} onChange={set('displayName')} required />
            </Field>
            <Field label="I am a">
              <select value={form.role} onChange={set('role')}>
                <option value="student">Student</option>
                <option value="faculty">Faculty</option>
              </select>
            </Field>
          </>
        )}
        <Field label="Email">
          <input type="email" value={form.email} onChange={set('email')} required />
        </Field>
        <Field label="Password">
          <input type="password" value={form.password} onChange={set('password')} minLength={8} required />
        </Field>
        <ErrorText error={error} />
        <button disabled={busy}>{mode === 'login' ? 'Sign in' : 'Sign up'}</button>
        <button type="button" className="link" onClick={() => setMode(mode === 'login' ? 'register' : 'login')}>
          {mode === 'login' ? 'Need an account? Sign up' : 'Have an account? Sign in'}
        </button>
      </form>
    </main>
  )
}
