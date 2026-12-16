import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'

import { API_BASE, tokenStore } from '../services/api'
import { notificationsApi } from '../services/endpoints'
import { useAuth } from './AuthContext'

const NotificationContext = createContext(null)
const POLL_MS = 60000

function socketUrl() {
  const base = API_BASE.startsWith('http') ? new URL(API_BASE) : new URL(API_BASE, window.location.origin)
  base.protocol = base.protocol === 'https:' ? 'wss:' : 'ws:'
  return `${base.toString().replace(/\/$/, '')}/ws/notifications`
}

/**
 * Keeps the unread badge up to date: a WebSocket push channel when available,
 * with polling as a fallback. `version` increments on every server push so pages
 * (e.g. the notifications list) can refresh themselves.
 */
export function NotificationProvider({ children }) {
  const { user } = useAuth()
  const [unread, setUnread] = useState(0)
  const [version, setVersion] = useState(0)
  const [live, setLive] = useState(false)
  const socketRef = useRef(null)

  const refreshCount = useCallback(async () => {
    try {
      const { unread: count } = await notificationsApi.unreadCount()
      setUnread(count)
    } catch {
      /* ignore transient errors; the next poll retries */
    }
  }, [])

  useEffect(() => {
    if (!user) {
      setUnread(0)
      return undefined
    }
    refreshCount()
    const poll = setInterval(refreshCount, POLL_MS)

    let closed = false
    let retry = null
    let ping = null
    const connect = () => {
      if (closed || typeof WebSocket === 'undefined') return
      try {
        const ws = new WebSocket(socketUrl())
        socketRef.current = ws
        ws.onopen = () => {
          // Authenticate with the first message so the token never appears in URLs or logs.
          ws.send(JSON.stringify({ token: tokenStore.access || '' }))
          setLive(true)
          ping = setInterval(() => ws.readyState === 1 && ws.send('ping'), 25000)
        }
        ws.onmessage = (event) => {
          try {
            if (JSON.parse(event.data).type === 'notification') {
              refreshCount()
              setVersion((v) => v + 1)
            }
          } catch {
            /* ignore malformed frames */
          }
        }
        ws.onclose = () => {
          setLive(false)
          clearInterval(ping)
          if (!closed) retry = setTimeout(connect, 10000)
        }
      } catch {
        setLive(false)
      }
    }
    connect()

    return () => {
      closed = true
      clearInterval(poll)
      clearInterval(ping)
      clearTimeout(retry)
      socketRef.current?.close()
    }
  }, [user, refreshCount])

  const value = useMemo(() => ({ unread, setUnread, refreshCount, version, live }), [unread, refreshCount, version, live])
  return <NotificationContext.Provider value={value}>{children}</NotificationContext.Provider>
}

export function useNotifications() {
  const ctx = useContext(NotificationContext)
  if (!ctx) throw new Error('useNotifications must be used within NotificationProvider')
  return ctx
}
