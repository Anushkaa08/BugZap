import { Filter, X } from 'lucide-react'
import { useState } from 'react'

import { ISSUE_STATUSES, ISSUE_TYPES, PRIORITIES, SEVERITIES } from '../../utils/constants'
import { Button, Input, Select } from '../common'

/** Compact multi-select made of toggle chips. */
function ChipGroup({ label, options, values, onChange }) {
  const toggle = (value) => onChange(values.includes(value) ? values.filter((v) => v !== value) : [...values, value])
  return (
    <fieldset>
      <legend className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</legend>
      <div className="flex flex-wrap gap-1.5">
        {options.map((o) => {
          const on = values.includes(o.value)
          return (
            <button
              key={o.value}
              type="button"
              aria-pressed={on}
              onClick={() => toggle(o.value)}
              className={`rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset transition-colors ${
                on
                  ? 'bg-brand-600 text-white ring-brand-600'
                  : 'bg-white text-slate-600 ring-slate-300 hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700 dark:hover:bg-slate-800'
              }`}
            >
              {o.label}
            </button>
          )
        })}
      </div>
    </fieldset>
  )
}

export const EMPTY_FILTERS = {
  project: '',
  status: [],
  priority: [],
  severity: [],
  type: [],
  assignee: '',
  reporter: '',
  from: '',
  to: '',
  overdue: false,
  mine: false,
}

export function activeFilterCount(filters) {
  return Object.entries(filters).filter(([, v]) => (Array.isArray(v) ? v.length : Boolean(v))).length
}

export default function IssueFilters({ filters, onChange, projects = [], users = [], hideProject = false }) {
  const [open, setOpen] = useState(() => activeFilterCount(filters) > 0)
  const set = (key, value) => onChange({ ...filters, [key]: value })
  const count = activeFilterCount(filters)
  const userOptions = users.map((u) => ({ value: String(u.id), label: u.full_name }))

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" size="sm" icon={Filter} onClick={() => setOpen((o) => !o)} aria-expanded={open}>
          Filters{count > 0 && <span className="ml-1 rounded-full bg-brand-600 px-1.5 text-[11px] text-white">{count}</span>}
        </Button>
        <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
          <input
            type="checkbox"
            checked={filters.mine}
            onChange={(e) => onChange({ ...filters, mine: e.target.checked, assignee: '' })}
            className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
          />
          Assigned to me
        </label>
        <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
          <input
            type="checkbox"
            checked={filters.overdue}
            onChange={(e) => set('overdue', e.target.checked)}
            className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
          />
          Overdue
        </label>
        {count > 0 && (
          <Button variant="ghost" size="sm" icon={X} onClick={() => onChange({ ...EMPTY_FILTERS })}>
            Clear all
          </Button>
        )}
      </div>
      {open && (
        <div className="mt-3 grid animate-fade-in gap-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 md:grid-cols-2 xl:grid-cols-4">
          <ChipGroup label="Status" options={ISSUE_STATUSES} values={filters.status} onChange={(v) => set('status', v)} />
          <ChipGroup label="Priority" options={PRIORITIES} values={filters.priority} onChange={(v) => set('priority', v)} />
          <ChipGroup label="Severity" options={SEVERITIES} values={filters.severity} onChange={(v) => set('severity', v)} />
          <ChipGroup label="Type" options={ISSUE_TYPES} values={filters.type} onChange={(v) => set('type', v)} />
          {!hideProject && (
            <Select
              label="Project"
              value={filters.project}
              onChange={(e) => set('project', e.target.value)}
              options={projects.map((p) => ({ value: String(p.id), label: `${p.name} (${p.project_key})` }))}
              placeholder="All projects"
            />
          )}
          <Select
            label="Assignee"
            value={filters.mine ? '' : filters.assignee}
            disabled={filters.mine}
            onChange={(e) => set('assignee', e.target.value)}
            options={[{ value: 'none', label: 'Unassigned' }, ...userOptions]}
            placeholder="Anyone"
          />
          <Select
            label="Reporter"
            value={filters.reporter}
            onChange={(e) => set('reporter', e.target.value)}
            options={userOptions}
            placeholder="Anyone"
          />
          <div className="grid grid-cols-2 gap-2">
            <Input
              label="Created from"
              type="date"
              value={filters.from}
              max={filters.to || undefined}
              onChange={(e) => set('from', e.target.value)}
            />
            <Input
              label="Created to"
              type="date"
              value={filters.to}
              min={filters.from || undefined}
              onChange={(e) => set('to', e.target.value)}
            />
          </div>
        </div>
      )}
    </div>
  )
}

/** Convert UI filters to API query parameters. */
export function filtersToParams(filters) {
  return {
    project_id: filters.project || undefined,
    status: filters.status,
    priority: filters.priority,
    severity: filters.severity,
    issue_type: filters.type,
    assignee_id: !filters.mine && filters.assignee && filters.assignee !== 'none' ? filters.assignee : undefined,
    unassigned: !filters.mine && filters.assignee === 'none',
    assigned_to_me: filters.mine,
    reporter_id: filters.reporter || undefined,
    created_from: filters.from || undefined,
    created_to: filters.to || undefined,
    overdue: filters.overdue,
  }
}
