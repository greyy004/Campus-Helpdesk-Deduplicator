// Shared sign-in state for the whole app.

import { createContext, useContext } from 'react'

export const AuthContext = createContext(null)

// Returns { user, loading, login, register, logout }.
export function useAuth() {
  return useContext(AuthContext)
}
