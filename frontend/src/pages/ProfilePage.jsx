import { CheckCircle2, CircleDot, FolderKanban, Mail, Pencil, Send } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'

import { Avatar, Button, Card, CardHeader, ErrorState, PageLoader, RoleBadge, SkeletonRows } from '../components/common'
import ActivityFeed from '../components/dashboard/ActivityFeed'
import StatCard from '../components/dashboard/StatCard'
import IssueTable from '../components/issues/IssueTable'
import { useAuth } from '../context/AuthContext'
import { useAsync, useDocumentTitle } from '../hooks'
import { errorMessage } from '../services/api'
import { issuesApi, usersApi } from '../services/endpoints'
import { formatDate, timeAgo } from '../utils/format'
import NotFoundPage from './NotFoundPage'

export default function ProfilePage() {
  const { userId } = useParams()
  const { user: me } = useAuth()
  const profile = useAsync(() => usersApi.get(userId), [userId])
  const activity = useAsync(() => usersApi.activity(userId), [userId])
  const assigned = useAsync(
    () =>
      issuesApi.list({
        assignee_id: userId,
        status: ['open', 'in_progress', 'in_review', 'reopened'],
        sort_by: 'priority',
        sort_order: 'asc',
        page_size: 8,
      }),
    [userId],
  )
  useDocumentTitle(profile.data?.full_name ?? 'Profile')

  if (profile.loading && !profile.data) return <PageLoader />
  if (profile.error?.response?.status === 404) return <NotFoundPage />
  if (profile.error) return <ErrorState message={errorMessage(profile.error)} onRetry={profile.reload} />

  const u = profile.data
  const isMe = me?.id === u.id
  return (
    <div className="space-y-6">
      <Card className="flex flex-col gap-5 sm:flex-row sm:items-center">
        <Avatar user={u} size="xl" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold text-slate-900 dark:text-white">{u.full_name}</h1>
            <RoleBadge role={u.role} />
            {!u.is_active && (
              <span className="rounded bg-slate-200 px-2 py-0.5 text-xs font-medium text-slate-600">Deactivated</span>
            )}
          </div>
          {u.job_title && <p className="mt-0.5 text-slate-600 dark:text-slate-300">{u.job_title}</p>}
          <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm text-slate-500">
            <a href={`mailto:${u.email}`} className="inline-flex items-center gap-1.5 hover:text-brand-600">
              <Mail className="h-4 w-4" /> {u.email}
            </a>
            <span>Joined {formatDate(u.created_at)}</span>
            {u.last_login_at && <span>Last active {timeAgo(u.last_login_at)}</span>}
          </div>
        </div>
        {isMe && (
          <Button variant="secondary" icon={Pencil} to="/settings">
            Edit profile
          </Button>
        )}
      </Card>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Open assigned"
          value={u.stats.assigned_open}
          icon={CircleDot}
          tone="blue"
          to={`/issues?assignee=${u.id}&status=open&status=in_progress&status=in_review&status=reopened`}
        />
        <StatCard
          label="Resolved"
          value={u.stats.resolved}
          icon={CheckCircle2}
          tone="green"
          to={`/issues?assignee=${u.id}&status=resolved&status=closed`}
        />
        <StatCard label="Reported" value={u.stats.reported} icon={Send} tone="violet" to={`/issues?reporter=${u.id}`} />
        <StatCard label="Projects" value={u.stats.projects} icon={FolderKanban} tone="brand" />
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <Card padded={false} className="lg:col-span-3">
          <div className="flex items-center justify-between p-5 pb-3">
            <CardHeader title="Current work" description="Open issues assigned, by priority" />
            <Link
              to={`/issues?assignee=${u.id}`}
              className="text-sm font-medium text-brand-600 hover:underline dark:text-brand-400"
            >
              All issues
            </Link>
          </div>
          {assigned.loading ? <SkeletonRows rows={3} /> : <IssueTable issues={assigned.data?.items || []} compact />}
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader title="Recent activity" className="mb-4" />
          {activity.loading ? <SkeletonRows rows={4} /> : <ActivityFeed items={activity.data || []} compact />}
        </Card>
      </div>
    </div>
  )
}
