import { useCallback, useEffect, useRef, useState } from 'react'

export function useDebounce(value, delay = 300) {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(id)
  }, [value, delay])
  return debounced
}

/**
 * Run an async loader and track { data, loading, error }. `reload()` re-runs it.
 * Stale responses (from an older call) are ignored.
 */
export function useAsync(loader, deps = []) {
  const [state, setState] = useState({ data: null, loading: true, error: null })
  const callId = useRef(0)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(loader, deps)

  const reload = useCallback(
    async ({ silent = false } = {}) => {
      const id = ++callId.current
      if (!silent) setState((s) => ({ ...s, loading: true, error: null }))
      try {
        const data = await run()
        if (id === callId.current) setState({ data, loading: false, error: null })
        return data
      } catch (error) {
        if (id === callId.current) setState((s) => ({ ...s, loading: false, error }))
        return undefined
      }
    },
    [run],
  )

  useEffect(() => {
    reload()
  }, [reload])

  const setData = useCallback((updater) => {
    setState((s) => ({ ...s, data: typeof updater === 'function' ? updater(s.data) : updater }))
  }, [])

  return { ...state, reload, setData }
}

export function useDocumentTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} · BugZap` : 'BugZap'
  }, [title])
}

/** Close menus/popovers when clicking outside of `ref` or pressing Escape. */
export function useClickOutside(ref, onClose, active = true) {
  useEffect(() => {
    if (!active) return undefined
    const onClick = (event) => {
      if (ref.current && !ref.current.contains(event.target)) onClose()
    }
    const onKey = (event) => event.key === 'Escape' && onClose()
    document.addEventListener('mousedown', onClick)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onClick)
      document.removeEventListener('keydown', onKey)
    }
  }, [ref, onClose, active])
}
