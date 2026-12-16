import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'

import { tokenStore } from '../services/api'
import { authApi, settingsApi } from '../services/endpoints'
import { useTheme } from './ThemeContext'
import { useToast } from './ToastContext'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [initializing, setInitializing] = useState(() => Boolean(tokenStore.access))
  const toast = useToast()
  const { setTheme } = useTheme()

  const syncTheme = useCallback(async () => {
    try {
      const settings = await settingsApi.get()
      setTheme(settings.theme)
    } catch {
      /* theme sync is best-effort */
    }
  }, [setTheme])

  // Restore the session on first load.
  useEffect(() => {
    if (!tokenStore.access) return
    let cancelled = false
    authApi
      .me()
      .then((me) => {
        if (!cancelled) setUser(me)
      })
      .catch(() => tokenStore.clear())
      .finally(() => !cancelled && setInitializing(false))
    return () => {
      cancelled = true
    }
  }, [])

  // The API client fires this when a refresh fails (expired / revoked session).
  useEffect(() => {
    const onExpired = () => {
      setUser((current) => {
        if (current) toast.info('Your session has expired. Please sign in again.')
        return null
      })
    }
    window.addEventListener('bugzap:session-expired', onExpired)
    return () => window.removeEventListener('bugzap:session-expired', onExpired)
  }, [toast])

  const startSession = useCallback(
    (data) => {
      tokenStore.set(data)
      setUser(data.user)
      syncTheme()
      return data.user
    },
    [syncTheme],
  )

  const login = useCallback(async (email, password) => startSession(await authApi.login({ email, password })), [startSession])
  const register = useCallback(async (payload) => startSession(await authApi.register(payload)), [startSession])

  const logout = useCallback(async () => {
    const refresh = tokenStore.refresh
    try {
      if (refresh) await authApi.logout(refresh)
    } catch {
      /* the token may already be invalid; logging out locally is what matters */
    }
    tokenStore.clear()
    setUser(null)
  }, [])

  const value = useMemo(
    () => ({
      user,
      setUser,
      initializing,
      isAuthenticated: Boolean(user),
      login,
      register,
      logout,
      hasRole: (...roles) => Boolean(user && roles.includes(user.role)),
    }),
    [user, initializing, login, register, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
