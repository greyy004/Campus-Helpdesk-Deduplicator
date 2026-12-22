// Holds the signed-in user and loads it again when the page opens.

import { useCallback, useEffect, useMemo, useState } from 'react'
import { api, tokenStore } from './api.js'
import { AuthContext } from './auth-context.js'

export default function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(Boolean(tokenStore.get()))

  // Restore the session from a saved token.
  useEffect(() => {
    if (!tokenStore.get()) return
    api
      .get('/auth/me')
      .then((data) => setUser(data.user))
      .catch(() => tokenStore.clear())
      .finally(() => setLoading(false))
  }, [])

  // Signs in or registers, then keeps the token and user.
  const authenticate = useCallback(async (path, body) => {
    const data = await api.post(path, body)
    tokenStore.set(data.token)
    setUser(data.user)
  }, [])

  const value = useMemo(
    () => ({
      user,
      loading,
      login: (email, password) => authenticate('/auth/login', { email, password }),
      register: (fields) => authenticate('/auth/register', fields),
      logout: () => {
        tokenStore.clear()
        setUser(null)
      },
    }),
    [user, loading, authenticate],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
