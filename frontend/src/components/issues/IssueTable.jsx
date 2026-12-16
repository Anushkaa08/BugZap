import { ArrowDown, ArrowUp, ArrowUpDown, ListTodo, MessageSquare } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'

import { dueLabel, formatDate, timeAgo } from '../../utils/format'
import { Avatar, EmptyState, PriorityBadge, StatusBadge, TypeIcon } from '../common'

function SortHeader({ label, field, sort, onSort, className = '' }) {
  if (!onSort) return <th className={`table-header ${className}`}>{label}</th>
  const active = sort?.by === field
  const Icon = !active ? ArrowUpDown : sort.order === 'asc' ? ArrowUp : ArrowDown
  return (
    <th className={`table-header ${className}`} aria-sort={active ? (sort.order === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <button
        type="button"
        onClick={() => onSort(field)}
        className={`inline-flex items-center gap-1 uppercase hover:text-slate-800 dark:hover:text-white ${active ? 'text-slate-800 dark:text-white' : ''}`}
      >
        {label} <Icon className="h-3 w-3" />
      </button>
    </th>
  )
}

export default function IssueTable({ issues, sort, onSort, compact = false, hideProject = false, emptyAction }) {
  const navigate = useNavigate()
  if (!issues.length) {
    return (
      <EmptyState
        icon={ListTodo}
        title="No issues found"
        description="Try adjusting your search or filters, or create a new issue."
        action={emptyAction}
      />
    )
  }
  return (
    <div className="overflow-x-auto">
      <table className="min-w-full divide-y divide-slate-200 dark:divide-slate-800">
        <thead className="bg-slate-50/70 dark:bg-slate-900/60">
          <tr>
            <SortHeader label="Key" field="key" sort={sort} onSort={onSort} className="w-28" />
            <SortHeader label="Title" field="title" sort={sort} onSort={onSort} />
            <SortHeader label="Status" field="status" sort={sort} onSort={onSort} className="w-32" />
            <SortHeader label="Priority" field="priority" sort={sort} onSort={onSort} className="w-28" />
            {!compact && <th className="table-header w-40">Assignee</th>}
            {!compact && (
              <SortHeader label="Due" field="due_date" sort={sort} onSort={onSort} className="hidden w-32 xl:table-cell" />
            )}
            {!compact && (
              <SortHeader label="Updated" field="updated_at" sort={sort} onSort={onSort} className="hidden w-28 lg:table-cell" />
            )}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 bg-white dark:divide-slate-800 dark:bg-slate-900">
          {issues.map((issue) => (
            <tr
              key={issue.id}
              onClick={(e) => {
                if (!e.target.closest('a')) navigate(`/issues/${issue.id}`)
              }}
              className="cursor-pointer transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50"
            >
              <td className="whitespace-nowrap px-4 py-3">
                <span className="inline-flex items-center gap-2">
                  <TypeIcon type={issue.issue_type} />
                  <Link
                    to={`/issues/${issue.id}`}
                    className="font-mono text-xs font-medium text-slate-600 hover:text-brand-600 dark:text-slate-400"
                  >
                    {issue.issue_key}
                  </Link>
                </span>
              </td>
              <td className="max-w-0 px-4 py-3">
                <Link
                  to={`/issues/${issue.id}`}
                  className="block truncate text-sm font-medium text-slate-900 hover:text-brand-700 dark:text-slate-100 dark:hover:text-brand-300"
                >
                  {issue.title}
                </Link>
                <div className="mt-0.5 flex items-center gap-3 text-xs text-slate-500">
                  {!hideProject && <span className="truncate">{issue.project.name}</span>}
                  {issue.comment_count > 0 && (
                    <span className="inline-flex items-center gap-1">
                      <MessageSquare className="h-3 w-3" /> {issue.comment_count}
                    </span>
                  )}
                  {compact && issue.assignee && <span className="truncate">→ {issue.assignee.full_name}</span>}
                </div>
              </td>
              <td className="whitespace-nowrap px-4 py-3">
                <StatusBadge status={issue.status} />
              </td>
              <td className="whitespace-nowrap px-4 py-3">
                <PriorityBadge priority={issue.priority} />
              </td>
              {!compact && (
                <td className="whitespace-nowrap px-4 py-3">
                  <span className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
                    <Avatar user={issue.assignee} size="sm" />
                    <span className="truncate">
                      {issue.assignee?.full_name ?? <span className="text-slate-400">Unassigned</span>}
                    </span>
                  </span>
                </td>
              )}
              {!compact && (
                <td className="hidden whitespace-nowrap px-4 py-3 text-sm xl:table-cell" title={formatDate(issue.due_date)}>
                  {issue.due_date ? (
                    <span
                      className={
                        issue.is_overdue ? 'font-medium text-red-600 dark:text-red-400' : 'text-slate-600 dark:text-slate-400'
                      }
                    >
                      {issue.is_overdue
                        ? dueLabel(issue.due_date)
                        : formatDate(issue.due_date, { day: 'numeric', month: 'short' })}
                    </span>
                  ) : (
                    <span className="text-slate-400">—</span>
                  )}
                </td>
              )}
              {!compact && (
                <td className="hidden whitespace-nowrap px-4 py-3 text-sm text-slate-500 lg:table-cell">
                  {timeAgo(issue.updated_at)}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
