import { BookOpen, Bug, ListChecks, Sparkles, TrendingUp } from 'lucide-react'

const option = (value, label, extra = {}) => ({ value, label, ...extra })

export const ISSUE_STATUSES = [
  option('open', 'Open', {
    dot: 'bg-slate-400',
    badge: 'bg-slate-100 text-slate-700 dark:bg-slate-700/60 dark:text-slate-200',
    color: '#94a3b8',
  }),
  option('in_progress', 'In Progress', {
    dot: 'bg-blue-500',
    badge: 'bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300',
    color: '#3b82f6',
  }),
  option('in_review', 'In Review', {
    dot: 'bg-violet-500',
    badge: 'bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300',
    color: '#8b5cf6',
  }),
  option('resolved', 'Resolved', {
    dot: 'bg-emerald-500',
    badge: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
    color: '#10b981',
  }),
  option('closed', 'Closed', {
    dot: 'bg-slate-600',
    badge: 'bg-slate-200 text-slate-700 dark:bg-slate-600/60 dark:text-slate-200',
    color: '#475569',
  }),
  option('reopened', 'Reopened', {
    dot: 'bg-orange-500',
    badge: 'bg-orange-50 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300',
    color: '#f97316',
  }),
]

export const PRIORITIES = [
  option('critical', 'Critical', {
    badge: 'bg-red-50 text-red-700 ring-red-600/20 dark:bg-red-500/15 dark:text-red-300',
    color: '#ef4444',
  }),
  option('high', 'High', {
    badge: 'bg-orange-50 text-orange-700 ring-orange-600/20 dark:bg-orange-500/15 dark:text-orange-300',
    color: '#f97316',
  }),
  option('medium', 'Medium', {
    badge: 'bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-500/15 dark:text-amber-300',
    color: '#eab308',
  }),
  option('low', 'Low', {
    badge: 'bg-sky-50 text-sky-700 ring-sky-600/20 dark:bg-sky-500/15 dark:text-sky-300',
    color: '#0ea5e9',
  }),
]

export const SEVERITIES = [
  option('blocker', 'Blocker'),
  option('major', 'Major'),
  option('minor', 'Minor'),
  option('trivial', 'Trivial'),
]

export const ISSUE_TYPES = [
  option('bug', 'Bug', { icon: Bug, color: 'text-red-500' }),
  option('feature', 'Feature', { icon: Sparkles, color: 'text-violet-500' }),
  option('task', 'Task', { icon: ListChecks, color: 'text-blue-500' }),
  option('improvement', 'Improvement', { icon: TrendingUp, color: 'text-emerald-500' }),
  option('documentation', 'Documentation', { icon: BookOpen, color: 'text-slate-500' }),
]

export const PROJECT_STATUSES = [
  option('planning', 'Planning', { badge: 'bg-slate-100 text-slate-700 dark:bg-slate-700/60 dark:text-slate-200' }),
  option('active', 'Active', { badge: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300' }),
  option('on_hold', 'On Hold', { badge: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300' }),
  option('completed', 'Completed', { badge: 'bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300' }),
  option('archived', 'Archived', { badge: 'bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300' }),
]

export const ROLES = [
  option('admin', 'Admin'),
  option('project_manager', 'Project Manager'),
  option('developer', 'Developer'),
  option('qa_tester', 'QA Tester'),
]

export const REGISTRATION_ROLES = ROLES.filter((r) => r.value !== 'admin')

export const SORT_OPTIONS = [
  option('created_at', 'Created'),
  option('updated_at', 'Updated'),
  option('priority', 'Priority'),
  option('severity', 'Severity'),
  option('due_date', 'Due date'),
  option('status', 'Status'),
  option('title', 'Title'),
]

const index = (list) => Object.fromEntries(list.map((item) => [item.value, item]))
export const STATUS_MAP = index(ISSUE_STATUSES)
export const PRIORITY_MAP = index(PRIORITIES)
export const SEVERITY_MAP = index(SEVERITIES)
export const TYPE_MAP = index(ISSUE_TYPES)
export const PROJECT_STATUS_MAP = index(PROJECT_STATUSES)
export const ROLE_MAP = index(ROLES)

export const labelFor = (map, value) => map[value]?.label ?? (value ? String(value).replace(/_/g, ' ') : '—')

/** Mirrors the backend lifecycle (app/core/permissions.py) for instant UI feedback. */
export const TRANSITIONS = {
  open: ['in_progress', 'closed'],
  in_progress: ['open', 'in_review'],
  in_review: ['in_progress', 'resolved'],
  resolved: ['closed', 'reopened'],
  closed: ['reopened'],
  reopened: ['in_progress', 'closed'],
}

export const DONE_STATUSES = ['resolved', 'closed']
