import { SignalHigh, SignalLow, SignalMedium, Flame } from 'lucide-react'

import { PRIORITY_MAP, PROJECT_STATUS_MAP, ROLE_MAP, SEVERITY_MAP, STATUS_MAP, TYPE_MAP, labelFor } from '../../utils/constants'

const pill = 'inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-medium'

export function StatusBadge({ status }) {
  const meta = STATUS_MAP[status]
  return (
    <span className={`${pill} ${meta?.badge ?? ''}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${meta?.dot ?? 'bg-slate-400'}`} aria-hidden />
      {labelFor(STATUS_MAP, status)}
    </span>
  )
}

const PRIORITY_ICON = { critical: Flame, high: SignalHigh, medium: SignalMedium, low: SignalLow }

export function PriorityBadge({ priority, compact = false }) {
  const meta = PRIORITY_MAP[priority]
  const Icon = PRIORITY_ICON[priority] || SignalMedium
  return (
    <span className={`${pill} ring-1 ring-inset ${meta?.badge ?? ''}`} title={`${labelFor(PRIORITY_MAP, priority)} priority`}>
      <Icon className="h-3.5 w-3.5" aria-hidden />
      {!compact && labelFor(PRIORITY_MAP, priority)}
      {compact && <span className="sr-only">{labelFor(PRIORITY_MAP, priority)}</span>}
    </span>
  )
}

export function SeverityBadge({ severity }) {
  const tone =
    severity === 'blocker'
      ? 'text-red-700 bg-red-50 dark:bg-red-500/15 dark:text-red-300'
      : severity === 'major'
        ? 'text-orange-700 bg-orange-50 dark:bg-orange-500/15 dark:text-orange-300'
        : 'text-slate-600 bg-slate-100 dark:bg-slate-700/60 dark:text-slate-300'
  return <span className={`${pill} ${tone}`}>{labelFor(SEVERITY_MAP, severity)}</span>
}

export function TypeIcon({ type, withLabel = false, className = 'h-4 w-4' }) {
  const meta = TYPE_MAP[type]
  const Icon = meta?.icon
  return (
    <span className="inline-flex items-center gap-1.5 text-sm text-slate-700 dark:text-slate-300" title={meta?.label}>
      {Icon && <Icon className={`${className} ${meta.color}`} aria-hidden />}
      {withLabel ? meta?.label : <span className="sr-only">{meta?.label}</span>}
    </span>
  )
}

export function ProjectStatusBadge({ status }) {
  return <span className={`${pill} ${PROJECT_STATUS_MAP[status]?.badge ?? ''}`}>{labelFor(PROJECT_STATUS_MAP, status)}</span>
}

export function RoleBadge({ role }) {
  const tone = {
    admin: 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300',
    project_manager: 'bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300',
    developer: 'bg-cyan-50 text-cyan-700 dark:bg-cyan-500/15 dark:text-cyan-300',
    qa_tester: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
  }[role]
  return <span className={`${pill} ${tone ?? ''}`}>{labelFor(ROLE_MAP, role)}</span>
}
