import axios from 'axios'

/**
 * Shared axios instance.
 * - Adds the JWT access token to every request.
 * - On 401 it tries ONE refresh (rotating refresh token); concurrent requests wait
 *   for the same refresh. If refreshing fails the session is cleared and a
 *   `bugzap:session-expired` event is dispatched (AuthContext listens for it).
 */
const ACCESS_KEY = 'bz_access'
const REFRESH_KEY = 'bz_refresh'
export const API_BASE = `${import.meta.env.VITE_API_URL || ''}/api`

export const tokenStore = {
  get access() {
    return localStorage.getItem(ACCESS_KEY)
  },
  get refresh() {
    return localStorage.getItem(REFRESH_KEY)
  },
  set({ access_token, refresh_token }) {
    if (access_token) localStorage.setItem(ACCESS_KEY, access_token)
    if (refresh_token) localStorage.setItem(REFRESH_KEY, refresh_token)
  },
  clear() {
    localStorage.removeItem(ACCESS_KEY)
    localStorage.removeItem(REFRESH_KEY)
  },
}

const api = axios.create({ baseURL: API_BASE, timeout: 20000 })

api.interceptors.request.use((config) => {
  const token = tokenStore.access
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

let refreshPromise = null
const NO_REFRESH = ['/auth/login', '/auth/register', '/auth/refresh']

async function refreshTokens() {
  const refresh_token = tokenStore.refresh
  if (!refresh_token) throw new Error('No refresh token')
  const { data } = await axios.post(`${API_BASE}/auth/refresh`, { refresh_token })
  tokenStore.set(data)
  return data
}

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config
    const status = error.response?.status
    const isAuthCall = NO_REFRESH.some((path) => original?.url?.includes(path))
    if (status === 401 && original && !original._retried && !isAuthCall) {
      original._retried = true
      try {
        refreshPromise = refreshPromise || refreshTokens()
        await refreshPromise
        original.headers.Authorization = `Bearer ${tokenStore.access}`
        return api(original)
      } catch {
        tokenStore.clear()
        window.dispatchEvent(new CustomEvent('bugzap:session-expired'))
      } finally {
        refreshPromise = null
      }
    }
    return Promise.reject(error)
  },
)

/** Human readable message from an API/axios error. */
export function errorMessage(error, fallback = 'Something went wrong. Please try again.') {
  if (!error) return fallback
  if (error.response) {
    const detail = error.response.data?.detail
    if (typeof detail === 'string') return detail
    if (Array.isArray(detail) && detail[0]?.msg) return detail[0].msg
    if (error.response.status >= 500) return 'The server ran into a problem. Please try again shortly.'
    return fallback
  }
  if (error.request) return 'Cannot reach the BugZap server. Is the backend running?'
  return error.message || fallback
}

/** Serialise params so arrays become repeated keys (?status=a&status=b) and empty values are dropped. */
export function cleanParams(params = {}) {
  const search = new URLSearchParams()
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '' || value === false) return
    if (Array.isArray(value)) value.filter(Boolean).forEach((v) => search.append(key, v))
    else search.append(key, value)
  })
  return search
}

export default api
