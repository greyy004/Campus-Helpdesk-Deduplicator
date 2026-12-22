// Small hooks for loading data, running actions, and hash routing.

import { useCallback, useEffect, useState } from 'react'

// Runs loader() when deps change; reload() runs it again.
export function useLoad(loader, deps = []) {
  const [state, setState] = useState({ data: null, error: null, loading: true })
  const [tick, setTick] = useState(0)

  useEffect(() => {
    let cancelled = false
    loader()
      .then((data) => !cancelled && setState({ data, error: null, loading: false }))
      .catch((error) => !cancelled && setState({ data: null, error, loading: false }))
    return () => {
      cancelled = true
    }
  // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick])

  return { ...state, reload: () => setTick((t) => t + 1) }
}

// Runs an async action, shows its error, and calls onDone when it succeeds.
export function useAction(onDone) {
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)

  const run = useCallback(
    async (action) => {
      setBusy(true)
      setError(null)
      try {
        await action()
        onDone?.()
      } catch (e) {
        setError(e.message)
      } finally {
        setBusy(false)
      }
    },
    [onDone],
  )

  return { run, error, busy }
}

// Current path from the URL hash, such as "/tickets/123".
export function useRoute() {
  const read = () => window.location.hash.slice(1) || '/'
  const [path, setPath] = useState(read)

  useEffect(() => {
    const onChange = () => setPath(read())
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])

  return path
}

// Goes to a path.
export function navigate(path) {
  window.location.hash = path
}
