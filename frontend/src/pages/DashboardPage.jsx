import { CalendarClock, CheckCircle2, CircleDot, Flame, FolderKanban, ListTodo, Plus, UserCheck } from 'lucide-react'
import { useState } from 'react'

import { AssigneeChart, PriorityChart, ProjectProgressChart, StatusChart, TrendChart } from '../components/charts/Charts'
import { Button, Card, CardHeader, ErrorState, PageHeader, Select, SkeletonRows } from '../components/common'
import ActivityFeed from '../components/dashboard/ActivityFeed'
import StatCard from '../components/dashboard/StatCard'
import { useAuth } from '../context/AuthContext'
import { useAsync, useDocumentTitle } from '../hooks'
import { errorMessage } from '../services/api'
import { dashboardApi } from '../services/endpoints'

const RANGES = [
  { value: '7', label: 'Last 7 days' },
  { value: '30', label: 'Last 30 days' },
  { value: '90', label: 'Last 90 days' },
]

function greeting() {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
}

export default function DashboardPage() {
  useDocumentTitle('Dashboard')
  const { user } = useAuth()
  const [days, setDays] = useState('30')
  const summary = useAsync(() => dashboardApi.summary(), [])
  const stats = useAsync(() => dashboardApi.issueStats({ days }), [days])
  const projects = useAsync(() => dashboardApi.projectStats(), [])
  const activity = useAsync(() => dashboardApi.activity(12), [])

  const s = summary.data
  const cards = [
    { label: 'Total projects', value: s?.total_projects, icon: FolderKanban, tone: 'brand', to: '/projects' },
    { label: 'Total issues', value: s?.total_issues, icon: ListTodo, tone: 'slate', to: '/issues' },
    {
      label: 'Open issues',
      value: s?.open_issues,
      icon: CircleDot,
      tone: 'blue',
      to: '/issues?status=open&status=in_progress&status=in_review&status=reopened',
    },
    {
      label: 'Resolved',
      value: s?.resolved_issues,
      icon: CheckCircle2,
      tone: 'green',
      to: '/issues?status=resolved&status=closed',
    },
    {
      label: 'Critical',
      value: s?.critical_issues,
      icon: Flame,
      tone: 'red',
      to: '/issues?priority=critical&status=open&status=in_progress&status=in_review&status=reopened',
      hint: 'Open & critical',
    },
    { label: 'Overdue', value: s?.overdue_issues, icon: CalendarClock, tone: 'amber', to: '/issues?overdue=true' },
    {
      label: 'Assigned to me',
      value: s?.my_assigned_issues,
      icon: UserCheck,
      tone: 'violet',
      to: '/issues?mine=true',
      hint: 'Not yet done',
    },
  ]

  return (
    <div>
      <PageHeader
        title={`${greeting()}, ${user?.full_name?.split(' ')[0] ?? ''}`}
        description="Here is what is happening across your projects."
        actions={
          <>
            <Select
              aria-label="Chart range"
              value={days}
              onChange={(e) => setDays(e.target.value)}
              options={RANGES}
              className="w-40"
            />
            <Button to="/issues/new" icon={Plus}>
              New issue
            </Button>
          </>
        }
      />

      {summary.error ? (
        <Card>
          <ErrorState message={errorMessage(summary.error)} onRetry={summary.reload} />
        </Card>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-7">
          {cards.map((card) => (
            <StatCard key={card.label} {...card} value={card.value ?? 0} loading={summary.loading} />
          ))}
        </div>
      )}

      {stats.error && (
        <Card className="mt-6">
          <ErrorState message={errorMessage(stats.error)} onRetry={stats.reload} />
        </Card>
      )}

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <TrendChart data={stats.data?.over_time} days={Number(days)} loading={stats.loading} />
        </div>
        <StatusChart data={stats.data?.by_status} loading={stats.loading} />
        <PriorityChart data={stats.data?.by_priority} loading={stats.loading} />
        <AssigneeChart data={stats.data?.by_assignee} loading={stats.loading} />
        <ProjectProgressChart data={projects.data?.projects} loading={projects.loading} />
      </div>

      <Card className="mt-6">
        <CardHeader title="Recent activity" description="Latest changes across your projects" className="mb-5" />
        {activity.loading ? (
          <SkeletonRows rows={4} />
        ) : activity.error ? (
          <ErrorState message={errorMessage(activity.error)} onRetry={activity.reload} />
        ) : (
          <ActivityFeed items={activity.data} emptyText="Create a project or issue and its history will show up here." />
        )}
      </Card>
    </div>
  )
}
