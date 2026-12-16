import { BarChart3 } from 'lucide-react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

import { PRIORITY_MAP, STATUS_MAP } from '../../utils/constants'
import { formatDate } from '../../utils/format'
import { Card, CardHeader, EmptyState, Skeleton } from '../common'

const tooltipStyle = { borderRadius: 8, fontSize: 12 }
const axisProps = { tickLine: false, axisLine: false, fontSize: 12 }

export function ChartCard({
  title,
  description,
  loading,
  empty,
  emptyText = 'No data to chart yet.',
  height = 260,
  children,
  className = '',
}) {
  return (
    <Card className={className}>
      <CardHeader title={title} description={description} className="mb-4" />
      <div style={{ height }} className="w-full">
        {loading ? (
          <Skeleton className="h-full w-full" />
        ) : empty ? (
          <EmptyState icon={BarChart3} title="No data yet" description={emptyText} className="h-full py-0" />
        ) : (
          children
        )}
      </div>
    </Card>
  )
}

const total = (items) => items.reduce((sum, i) => sum + i.count, 0)

export function StatusChart({ data = [], loading }) {
  const items = data.filter((d) => d.count > 0)
  return (
    <ChartCard
      title="Issues by status"
      description="Current distribution across the workflow"
      loading={loading}
      empty={!total(data)}
    >
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={items} dataKey="count" nameKey="label" innerRadius="55%" outerRadius="85%" paddingAngle={2} stroke="none">
            {items.map((d) => (
              <Cell key={d.key} fill={STATUS_MAP[d.key]?.color ?? '#94a3b8'} />
            ))}
          </Pie>
          <Tooltip contentStyle={tooltipStyle} />
          <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
        </PieChart>
      </ResponsiveContainer>
    </ChartCard>
  )
}

export function PriorityChart({ data = [], loading }) {
  return (
    <ChartCard title="Issues by priority" description="All issues, any status" loading={loading} empty={!total(data)}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
          <CartesianGrid vertical={false} strokeDasharray="3 3" />
          <XAxis dataKey="label" {...axisProps} />
          <YAxis allowDecimals={false} {...axisProps} />
          <Tooltip cursor={{ fill: 'rgba(148,163,184,0.12)' }} contentStyle={tooltipStyle} />
          <Bar dataKey="count" name="Issues" radius={[6, 6, 0, 0]} maxBarSize={48}>
            {data.map((d) => (
              <Cell key={d.key} fill={PRIORITY_MAP[d.key]?.color ?? '#6366f1'} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  )
}

export function TrendChart({ data = [], loading, days }) {
  const empty = !data.some((d) => d.created || d.resolved)
  return (
    <ChartCard
      title="Bugs created vs resolved"
      description={`Daily totals over the last ${days} days`}
      loading={loading}
      empty={empty}
      emptyText="Create or resolve issues to see the trend."
      height={280}
    >
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
          <defs>
            <linearGradient id="createdFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#6366f1" stopOpacity={0.35} />
              <stop offset="100%" stopColor="#6366f1" stopOpacity={0} />
            </linearGradient>
            <linearGradient id="resolvedFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#10b981" stopOpacity={0.3} />
              <stop offset="100%" stopColor="#10b981" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} strokeDasharray="3 3" />
          <XAxis
            dataKey="date"
            tickFormatter={(d) => formatDate(d, { day: 'numeric', month: 'short' })}
            minTickGap={24}
            {...axisProps}
          />
          <YAxis allowDecimals={false} {...axisProps} />
          <Tooltip labelFormatter={(d) => formatDate(d)} contentStyle={tooltipStyle} />
          <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
          <Area type="monotone" dataKey="created" name="Created" stroke="#6366f1" strokeWidth={2} fill="url(#createdFill)" />
          <Area type="monotone" dataKey="resolved" name="Resolved" stroke="#10b981" strokeWidth={2} fill="url(#resolvedFill)" />
        </AreaChart>
      </ResponsiveContainer>
    </ChartCard>
  )
}

export function ProjectProgressChart({ data = [], loading }) {
  const rows = data.map((p) => ({ ...p, label: p.project_key }))
  return (
    <ChartCard
      title="Project progress"
      description="Resolved + closed vs open issues"
      loading={loading}
      empty={!rows.length}
      emptyText="Create a project to track its progress."
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} layout="vertical" margin={{ top: 0, right: 12, left: 0, bottom: 0 }}>
          <CartesianGrid horizontal={false} strokeDasharray="3 3" />
          <XAxis type="number" allowDecimals={false} {...axisProps} />
          <YAxis type="category" dataKey="label" width={56} {...axisProps} />
          <Tooltip
            contentStyle={tooltipStyle}
            labelFormatter={(key) => {
              const p = rows.find((r) => r.label === key)
              return p ? `${p.name} · ${p.percent_complete}% complete` : key
            }}
          />
          <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
          <Bar dataKey="done" name="Done" stackId="a" fill="#10b981" maxBarSize={22} />
          <Bar dataKey="open" name="Open" stackId="a" fill="#cbd5e1" radius={[0, 6, 6, 0]} maxBarSize={22} />
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  )
}

export function AssigneeChart({ data = [], loading }) {
  return (
    <ChartCard
      title="Open issues by assignee"
      description="Current workload (top 10)"
      loading={loading}
      empty={!data.length}
      emptyText="No open issues are assigned yet."
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 0, right: 12, left: 0, bottom: 0 }}>
          <CartesianGrid horizontal={false} strokeDasharray="3 3" />
          <XAxis type="number" allowDecimals={false} {...axisProps} />
          <YAxis type="category" dataKey="label" width={110} {...axisProps} />
          <Tooltip cursor={{ fill: 'rgba(148,163,184,0.12)' }} contentStyle={tooltipStyle} />
          <Bar dataKey="count" name="Open issues" fill="#6366f1" radius={[0, 6, 6, 0]} maxBarSize={20} />
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  )
}
