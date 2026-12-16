import { Search } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'

import { useClickOutside, useDebounce } from '../../hooks'
import { issuesApi } from '../../services/endpoints'
import { StatusBadge, TypeIcon } from '../common'

/** Debounced issue search in the top bar. Enter opens the full Issues page. */
export default function GlobalSearch() {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [active, setActive] = useState(-1)
  const debounced = useDebounce(query.trim(), 300)
  const navigate = useNavigate()
  const ref = useRef(null)
  const close = useCallback(() => setOpen(false), [])
  useClickOutside(ref, close, open)

  useEffect(() => {
    if (debounced.length < 2) {
      setResults([])
      return undefined
    }
    let cancelled = false
    setLoading(true)
    issuesApi
      .list({ q: debounced, page_size: 6, sort_by: 'updated_at' })
      .then((page) => !cancelled && setResults(page.items))
      .catch(() => !cancelled && setResults([]))
      .finally(() => !cancelled && setLoading(false))
    return () => {
      cancelled = true
    }
  }, [debounced])

  const go = (path) => {
    setOpen(false)
    setQuery('')
    setActive(-1)
    navigate(path)
  }

  const onKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActive((i) => Math.min(i + 1, results.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((i) => Math.max(i - 1, -1))
    } else if (e.key === 'Enter' && query.trim()) {
      e.preventDefault()
      if (active >= 0 && results[active]) go(`/issues/${results[active].id}`)
      else go(`/issues?q=${encodeURIComponent(query.trim())}`)
    }
  }

  return (
    <div ref={ref} className="relative w-full max-w-md">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
      <input
        type="search"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value)
          setOpen(true)
          setActive(-1)
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
        placeholder="Search issues by title or key…"
        aria-label="Search issues"
        className="h-9 w-full rounded-lg border-0 bg-slate-100 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:ring-2 focus:ring-brand-500 dark:bg-slate-800 dark:text-white dark:focus:bg-slate-900"
      />
      {open && debounced.length >= 2 && (
        <div className="absolute left-0 right-0 top-11 z-30 animate-fade-in overflow-hidden rounded-xl border border-slate-200 bg-white shadow-pop dark:border-slate-700 dark:bg-slate-900">
          {loading && results.length === 0 ? (
            <p className="px-4 py-3 text-sm text-slate-500">Searching…</p>
          ) : results.length === 0 ? (
            <p className="px-4 py-3 text-sm text-slate-500">No issues match “{debounced}”.</p>
          ) : (
            <ul role="listbox" aria-label="Search results">
              {results.map((issue, i) => (
                <li key={issue.id} role="option" aria-selected={i === active}>
                  <button
                    type="button"
                    onClick={() => go(`/issues/${issue.id}`)}
                    className={`flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm hover:bg-slate-50 dark:hover:bg-slate-800 ${
                      i === active ? 'bg-slate-50 dark:bg-slate-800' : ''
                    }`}
                  >
                    <TypeIcon type={issue.issue_type} />
                    <span className="font-mono text-xs text-slate-500">{issue.issue_key}</span>
                    <span className="flex-1 truncate text-slate-800 dark:text-slate-200">{issue.title}</span>
                    <StatusBadge status={issue.status} />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <button
            type="button"
            onClick={() => go(`/issues?q=${encodeURIComponent(debounced)}`)}
            className="w-full border-t border-slate-100 px-4 py-2 text-left text-xs font-medium text-brand-600 hover:bg-slate-50 dark:border-slate-800 dark:text-brand-400 dark:hover:bg-slate-800"
          >
            See all results for “{debounced}” →
          </button>
        </div>
      )}
    </div>
  )
}
