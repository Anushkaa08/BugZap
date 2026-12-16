import { Activity } from 'lucide-react'
import { Link } from 'react-router-dom'

import { activityLink, describeActivity } from '../../utils/activity'
import { formatDateTime, timeAgo } from '../../utils/format'
import { Avatar, EmptyState } from '../common'

export default function ActivityFeed({ items = [], emptyText = 'No activity yet.', compact = false, linkable = true }) {
  if (!items.length) return <EmptyState icon={Activity} title="Nothing here yet" description={emptyText} className="py-8" />
  return (
    <ol className="relative space-y-4">
      {items.map((entry, i) => {
        const link = linkable ? activityLink(entry) : null
        const text = (
          <>
            <span className="font-medium text-slate-900 dark:text-white">{entry.actor?.full_name ?? 'System'}</span>{' '}
            <span className="text-slate-600 dark:text-slate-300">{describeActivity(entry)}</span>
          </>
        )
        return (
          <li key={entry.id} className="relative flex gap-3">
            {i < items.length - 1 && (
              <span className="absolute left-[13px] top-8 h-[calc(100%-12px)] w-px bg-slate-200 dark:bg-slate-800" aria-hidden />
            )}
            <Avatar user={entry.actor} size="sm" />
            <div className="min-w-0 flex-1 pt-0.5">
              <p className={`text-sm ${compact ? 'line-clamp-2' : ''}`}>
                {link ? (
                  <Link to={link} className="hover:underline">
                    {text}
                  </Link>
                ) : (
                  text
                )}
              </p>
              <time className="text-xs text-slate-400" dateTime={entry.created_at} title={formatDateTime(entry.created_at)}>
                {timeAgo(entry.created_at)}
              </time>
            </div>
          </li>
        )
      })}
    </ol>
  )
}
