import { AtSign, Bell, CalendarClock, CheckCheck, FolderKanban, MessageSquare, RefreshCw, UserCheck } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'

import { Button, Card, EmptyState, ErrorState, PageHeader, Pagination, SkeletonRows } from '../components/common'
import { useNotifications } from '../context/NotificationContext'
import { useToast } from '../context/ToastContext'
import { useAsync, useDocumentTitle } from '../hooks'
import { errorMessage } from '../services/api'
import { notificationsApi } from '../services/endpoints'
import { formatDateTime, timeAgo } from '../utils/format'

const ICONS = {
  issue_assigned: { icon: UserCheck, tone: 'bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300' },
  issue_commented: { icon: MessageSquare, tone: 'bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-300' },
  status_changed: { icon: RefreshCw, tone: 'bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300' },
  project_assigned: { icon: FolderKanban, tone: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300' },
  due_soon: { icon: CalendarClock, tone: 'bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300' },
}

export default function NotificationsPage() {
  useDocumentTitle('Notifications')
  const navigate = useNavigate()
  const toast = useToast()
  const { unread, setUnread, refreshCount, version, live } = useNotifications()
  const [filter, setFilter] = useState('all')
  const [page, setPage] = useState(1)
  const list = useAsync(() => notificationsApi.list({ unread_only: filter === 'unread', page, page_size: 20 }), [filter, page])

  // A WebSocket push arrived: refresh quietly.
  useEffect(() => {
    if (version > 0) list.reload({ silent: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version])

  const open = async (n) => {
    if (!n.is_read) {
      try {
        await notificationsApi.markRead(n.id)
        list.setData((d) => ({ ...d, items: d.items.map((i) => (i.id === n.id ? { ...i, is_read: true } : i)) }))
        setUnread((c) => Math.max(0, c - 1))
      } catch (error) {
        toast.error(errorMessage(error))
      }
    }
    if (n.link) navigate(n.link)
  }

  const markAll = async () => {
    try {
      await notificationsApi.markAllRead()
      setUnread(0)
      list.reload({ silent: true })
      toast.success('All notifications marked as read')
    } catch (error) {
      toast.error(errorMessage(error))
    }
  }

  const data = list.data
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Notifications"
        description={
          <span className="inline-flex items-center gap-2">
            {unread} unread
            <span
              className={`inline-flex items-center gap-1 text-xs ${live ? 'text-emerald-600' : 'text-slate-400'}`}
              title={live ? 'Receiving live updates' : 'Checking periodically'}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${live ? 'bg-emerald-500' : 'bg-slate-400'}`} />{' '}
              {live ? 'Live' : 'Polling'}
            </span>
          </span>
        }
        actions={
          <Button variant="secondary" icon={CheckCheck} onClick={markAll} disabled={unread === 0}>
            Mark all as read
          </Button>
        }
      />
      <div className="mb-4 inline-flex rounded-lg bg-slate-100 p-1 dark:bg-slate-800" role="tablist">
        {['all', 'unread'].map((f) => (
          <button
            key={f}
            role="tab"
            aria-selected={filter === f}
            onClick={() => {
              setFilter(f)
              setPage(1)
            }}
            className={`rounded-md px-3 py-1.5 text-sm font-medium capitalize ${
              filter === f
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            {f}
          </button>
        ))}
      </div>
      <Card padded={false} className="overflow-hidden">
        {list.error ? (
          <ErrorState message={errorMessage(list.error)} onRetry={list.reload} />
        ) : list.loading && !data ? (
          <SkeletonRows rows={6} />
        ) : data.items.length === 0 ? (
          <EmptyState
            icon={Bell}
            title={filter === 'unread' ? "You're all caught up" : 'No notifications yet'}
            description="You'll be notified about assignments, comments, status changes, due dates and project invites."
          />
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {data.items.map((n) => {
              const { icon: Icon, tone } = ICONS[n.type] || { icon: AtSign, tone: 'bg-slate-100 text-slate-500' }
              return (
                <li key={n.id}>
                  <button
                    type="button"
                    onClick={() => open(n)}
                    className={`flex w-full gap-3 px-5 py-4 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50 ${n.is_read ? '' : 'bg-brand-50/40 dark:bg-brand-500/5'}`}
                  >
                    <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${tone}`}>
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span
                        className={`block text-sm ${n.is_read ? 'text-slate-700 dark:text-slate-300' : 'font-semibold text-slate-900 dark:text-white'}`}
                      >
                        {n.title}
                      </span>
                      <span className="mt-0.5 block text-sm text-slate-500 dark:text-slate-400">{n.message}</span>
                      <time className="mt-1 block text-xs text-slate-400" title={formatDateTime(n.created_at)}>
                        {timeAgo(n.created_at)}
                      </time>
                    </span>
                    {!n.is_read && <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-brand-600" aria-label="Unread" />}
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </Card>
      {data && (
        <Pagination
          page={data.page}
          pages={data.pages}
          total={data.total}
          pageSize={data.page_size}
          onChange={(p) => {
            setPage(p)
            refreshCount()
          }}
        />
      )}
    </div>
  )
}
