import { createContext, useContext } from 'react'

// Shared login state: { user, loading, login, register, logout }.
export const AuthContext = createContext(null)

export function useAuth() {
  const value = useContext(AuthContext)
  if (value === null) throw new Error('useAuth must be used inside <AuthProvider>')
  return value
}
