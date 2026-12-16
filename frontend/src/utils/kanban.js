import { TRANSITIONS } from './constants'

export const KANBAN_COLUMNS = [
  { id: 'open', title: 'Open', statuses: ['open', 'reopened'] },
  { id: 'in_progress', title: 'In Progress', statuses: ['in_progress'] },
  { id: 'in_review', title: 'In Review', statuses: ['in_review'] },
  { id: 'resolved', title: 'Resolved', statuses: ['resolved'] },
  { id: 'closed', title: 'Closed', statuses: ['closed'] },
]

export function columnForStatus(status) {
  return KANBAN_COLUMNS.find((c) => c.statuses.includes(status))?.id ?? 'open'
}

/**
 * Which status should an issue get when dropped on a column?
 * Returns null when the move is not a valid lifecycle transition.
 * Dropping a resolved/closed issue on "Open" means "Reopened".
 */
export function targetStatusForDrop(currentStatus, columnId) {
  if (columnForStatus(currentStatus) === columnId) return null
  const allowed = TRANSITIONS[currentStatus] || []
  if (columnId === 'open') {
    if (allowed.includes('reopened')) return 'reopened'
    if (allowed.includes('open')) return 'open'
    return null
  }
  return allowed.includes(columnId) ? columnId : null
}

export function groupByColumn(issues) {
  const groups = Object.fromEntries(KANBAN_COLUMNS.map((c) => [c.id, []]))
  issues.forEach((issue) => groups[columnForStatus(issue.status)].push(issue))
  return groups
}
