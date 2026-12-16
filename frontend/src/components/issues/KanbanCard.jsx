import { CalendarClock, GripVertical, MessageSquare } from 'lucide-react'
import { Link } from 'react-router-dom'

import { STATUS_MAP, labelFor } from '../../utils/constants'
import { formatDate } from '../../utils/format'
import { Avatar, PriorityBadge, TypeIcon } from '../common'

export default function KanbanCard({ issue, dragging = false, overlay = false, dragHandleProps = {} }) {
  return (
    <div
      className={`group rounded-lg border bg-white p-3 shadow-sm transition dark:bg-slate-900 ${
        overlay
          ? 'rotate-2 border-brand-400 shadow-pop'
          : dragging
            ? 'border-dashed border-slate-300 opacity-40 dark:border-slate-600'
            : 'border-slate-200 hover:border-slate-300 hover:shadow-md dark:border-slate-700 dark:hover:border-slate-600'
      }`}
    >
      <div className="flex items-start gap-2">
        <button
          type="button"
          className="-ml-1 mt-0.5 cursor-grab touch-none rounded p-0.5 text-slate-300 hover:bg-slate-100 hover:text-slate-500 active:cursor-grabbing dark:text-slate-600 dark:hover:bg-slate-800"
          aria-label={`Drag ${issue.issue_key}`}
          {...dragHandleProps}
        >
          <GripVertical className="h-4 w-4" />
        </button>
        <Link
          to={`/issues/${issue.id}`}
          className="line-clamp-3 flex-1 text-sm font-medium text-slate-800 hover:text-brand-700 dark:text-slate-100 dark:hover:text-brand-300"
        >
          {issue.title}
        </Link>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-1.5 pl-5">
        <span
          className="truncate rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300"
          title={issue.project.name}
        >
          {issue.project.project_key}
        </span>
        {issue.status === 'reopened' && (
          <span className="rounded bg-orange-50 px-1.5 py-0.5 text-[11px] font-medium text-orange-700 dark:bg-orange-500/15 dark:text-orange-300">
            {labelFor(STATUS_MAP, 'reopened')}
          </span>
        )}
        {issue.due_date && (
          <span
            className={`inline-flex items-center gap-1 text-[11px] ${issue.is_overdue ? 'font-medium text-red-600 dark:text-red-400' : 'text-slate-500'}`}
            title={issue.is_overdue ? 'Overdue' : 'Due date'}
          >
            <CalendarClock className="h-3 w-3" /> {formatDate(issue.due_date, { day: 'numeric', month: 'short' })}
          </span>
        )}
      </div>
      <div className="mt-3 flex items-center gap-2 pl-5">
        <TypeIcon type={issue.issue_type} />
        <span className="whitespace-nowrap font-mono text-xs text-slate-500">{issue.issue_key}</span>
        <PriorityBadge priority={issue.priority} compact />
        {issue.comment_count > 0 && (
          <span className="inline-flex items-center gap-0.5 text-xs text-slate-400">
            <MessageSquare className="h-3 w-3" /> {issue.comment_count}
          </span>
        )}
        <span className="ml-auto">
          <Avatar user={issue.assignee} size="sm" />
        </span>
      </div>
    </div>
  )
}
