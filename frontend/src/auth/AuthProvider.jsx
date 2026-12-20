import { useCallback, useEffect, useMemo, useState } from 'react'

import { api, clearToken, getToken, setToken } from '../api.js'
import { AuthContext } from './AuthContext.js'

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  // true until we know whether a saved token is still valid
  const [loading, setLoading] = useState(() => Boolean(getToken()))

  // On first load, if a token was saved, ask the backend who it belongs to.
  useEffect(() => {
    if (!getToken()) return
    api('/api/auth/me')
      .then(setUser)
      .catch(() => clearToken()) // expired or invalid: forget it
      .finally(() => setLoading(false))
  }, [])

  const login = useCallback(async (email, password) => {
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

  const logout = useCallback(() => {
    clearToken()
    setUser(null)
  }, [])

  const value = useMemo(
    () => ({ user, loading, login, register, logout }),
    [user, loading, login, register, logout],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
