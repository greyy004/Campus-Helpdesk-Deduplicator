// Duplicate-detection quality from staff verdicts.

import { api } from '../../shared/api.js'
import { useLoad } from '../../shared/hooks.js'
import { percent } from '../../shared/format.js'
import { ErrorText } from '../../shared/ui.jsx'

export default function Analytics() {
  const metrics = useLoad(() => api.get('/analytics/placement'))
  const buckets = useLoad(() => api.get('/analytics/thresholds'))
  const m = metrics.data?.metrics

  return (
    <section>
      <h2>Duplicate detection quality</h2>
      <ErrorText error={metrics.error?.message} />
      {m && (
        <>
          <div className="stats">
            <div className="card"><span className="muted">Precision</span><strong>{percent(m.precision)}</strong></div>
            <div className="card"><span className="muted">Recall</span><strong>{percent(m.recall)}</strong></div>
            <div className="card"><span className="muted">F1</span><strong>{percent(m.f1)}</strong></div>
            <div className="card"><span className="muted">Graded reports</span><strong>{m.reviewed}</strong></div>
          </div>
          <p className="muted">
            True positive {m.tp} · false positive {m.fp} · true negative {m.tn} · false negative {m.fn}. “n/a” means
            there are no graded reports to compute it from.
          </p>
        </>
      )}
      <h3>Precision by similarity score</h3>
      {buckets.data?.buckets.length === 0 && <p className="muted">No graded attached reports yet.</p>}
      {buckets.data?.buckets.length > 0 && (
        <table>
          <thead><tr><th>Score from</th><th>Correct</th><th>Wrong</th><th>Precision</th></tr></thead>
          <tbody>
            {buckets.data.buckets.map((b) => (
              <tr key={b.bucketStart}>
                <td>{percent(b.bucketStart)}</td><td>{b.tp}</td><td>{b.fp}</td><td>{percent(b.precision)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}
