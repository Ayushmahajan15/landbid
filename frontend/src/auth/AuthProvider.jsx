import { useCallback, useEffect, useMemo, useState } from 'react'

import { api, clearToken, refreshAccessToken, setSessionEndedHandler, setToken } from '../api.js'
import { AuthContext } from './AuthContext.js'

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  // true until we know whether the browser still has a valid session
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    // If a refresh fails later (session expired or revoked), show logged out.
    setSessionEndedHandler(() => setUser(null))

    // On page load the access token (kept in memory) is gone. Use the
    // httpOnly refresh cookie, if the browser has one, to get a new one.
    refreshAccessToken()
      .then((ok) => (ok ? api('/api/auth/me').then(setUser) : null))
      .catch(() => clearToken())
      .finally(() => setLoading(false))
  }, [])

  const login = useCallback(async (email, password) => {
    // The response also sets the refresh cookie.
    const { access_token } = await api('/api/auth/login', {
      method: 'POST',
      body: { email, password },
    })
    setToken(access_token)
    setUser(await api('/api/auth/me'))
  }, [])

  const register = useCallback(
    async (details) => {
      await api('/api/auth/register', { method: 'POST', body: details })
      await login(details.email, details.password)
    },
    [login],
  )

  const logout = useCallback(async () => {
    try {
      // Ends the session on the server and deletes the cookie.
      await api('/api/auth/logout', { method: 'POST' })
    } catch {
      // Even if the server cannot be reached, log out in this tab.
    }
    clearToken()
    setUser(null)
  }, [])

  const value = useMemo(
    () => ({ user, loading, login, register, logout }),
    [user, loading, login, register, logout],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
