import { Link } from 'react-router-dom'

import { Skeleton } from '../common'

const TONES = {
  brand: 'bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300',
  blue: 'bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300',
  green: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300',
  red: 'bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-300',
  amber: 'bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300',
  violet: 'bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300',
  slate: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
}

export default function StatCard({ label, value, icon: Icon, tone = 'brand', to, loading, hint }) {
  const body = (
    <div className="flex h-full items-start justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-card transition hover:border-slate-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700">
      <div className="min-w-0">
        <p className="text-xs font-medium uppercase leading-tight tracking-wide text-slate-500 dark:text-slate-400">{label}</p>
        {loading ? (
          <Skeleton className="mt-2 h-7 w-14" />
        ) : (
          <p className="mt-1 text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">{value}</p>
        )}
        {hint && <p className="mt-0.5 text-xs leading-tight text-slate-400">{hint}</p>}
      </div>
      {Icon && (
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${TONES[tone]}`}>
          <Icon className="h-[18px] w-[18px]" aria-hidden />
        </span>
      )}
    </div>
  )
  return to ? (
    <Link
      to={to}
      className="block rounded-xl focus-visible:ring-2 focus-visible:ring-brand-500"
      aria-label={`${label}: ${value}`}
    >
      {body}
    </Link>
  ) : (
    body
  )
}
