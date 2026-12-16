const DAY = 86400000

/** Parse API timestamps. SQLite returns naive UTC strings, so treat those as UTC. */
export function parseDate(value) {
  if (!value) return null
  if (value instanceof Date) return value
  const str = String(value)
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    const [y, m, d] = str.split('-').map(Number)
    return new Date(y, m - 1, d)
  }
  const hasZone = /[zZ]|[+-]\d{2}:?\d{2}$/.test(str)
  return new Date(hasZone ? str : `${str}Z`)
}

export function formatDate(value, options = { day: 'numeric', month: 'short', year: 'numeric' }) {
  const date = parseDate(value)
  return date ? date.toLocaleDateString(undefined, options) : '—'
}

export function formatDateTime(value) {
  const date = parseDate(value)
  return date
    ? date.toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
    : '—'
}

export function timeAgo(value, now = Date.now()) {
  const date = parseDate(value)
  if (!date) return ''
  const seconds = Math.round((now - date.getTime()) / 1000)
  if (seconds < 45) return 'just now'
  const minutes = Math.round(seconds / 60)
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.round(hours / 24)
  if (days < 7) return `${days}d ago`
  return formatDate(date)
}

/** "Due in 3 days" / "Overdue by 2 days" / "Due today". */
export function dueLabel(value, now = new Date()) {
  const due = parseDate(value)
  if (!due) return null
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const diff = Math.round((due - today) / DAY)
  if (diff === 0) return 'Due today'
  if (diff === 1) return 'Due tomorrow'
  if (diff > 1) return `Due in ${diff} days`
  return `Overdue by ${-diff} day${diff === -1 ? '' : 's'}`
}

export function initials(name = '') {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return '?'
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase()
}

export function formatBytes(bytes) {
  if (!bytes && bytes !== 0) return ''
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

/** Today's date as yyyy-mm-dd in local time (for <input type="date">). */
export function todayISO() {
  const d = new Date()
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}

export function pluralize(count, word, plural = `${word}s`) {
  return `${count} ${count === 1 ? word : plural}`
}
