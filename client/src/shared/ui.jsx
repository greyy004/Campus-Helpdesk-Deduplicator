// Small shared components.

// Shows an error message when there is one.
export function ErrorText({ error }) {
  return error ? <p className="error">{error}</p> : null
}

// A label with its input.
export function Field({ label, children }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  )
}

// A coloured status label.
export function Badge({ value }) {
  return <span className={`badge badge-${value}`}>{String(value).replace('_', ' ')}</span>
}
