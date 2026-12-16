import { CircleAlert, Inbox, LoaderCircle, RefreshCw } from 'lucide-react'

import { initials } from '../../utils/format'
import Button from './Button'

const AVATAR_COLORS = [
  'bg-brand-500',
  'bg-emerald-500',
  'bg-amber-500',
  'bg-rose-500',
  'bg-cyan-500',
  'bg-violet-500',
  'bg-orange-500',
  'bg-teal-500',
]

export function Avatar({ user, size = 'md', className = '' }) {
  const dims = {
    xs: 'h-5 w-5 text-[10px]',
    sm: 'h-7 w-7 text-xs',
    md: 'h-8 w-8 text-xs',
    lg: 'h-12 w-12 text-base',
    xl: 'h-20 w-20 text-2xl',
  }[size]
  if (!user) {
    return (
      <span
        className={`inline-flex ${dims} items-center justify-center rounded-full border border-dashed border-slate-300 text-slate-400 dark:border-slate-600 ${className}`}
        title="Unassigned"
      >
        ?
      </span>
    )
  }
  if (user.profile_image) {
    return <img src={user.profile_image} alt={user.full_name} className={`${dims} rounded-full object-cover ${className}`} />
  }
  const color = AVATAR_COLORS[(user.id ?? 0) % AVATAR_COLORS.length]
  return (
    <span
      className={`inline-flex ${dims} shrink-0 items-center justify-center rounded-full font-semibold text-white ${color} ${className}`}
      title={user.full_name}
      aria-label={user.full_name}
    >
      {initials(user.full_name)}
    </span>
  )
}

export function Spinner({ className = 'h-5 w-5', label = 'Loading' }) {
  return (
    <span role="status" className="inline-flex items-center">
      <LoaderCircle className={`animate-spin text-brand-500 ${className}`} aria-hidden />
      <span className="sr-only">{label}</span>
    </span>
  )
}

export function PageLoader() {
  return (
    <div className="flex min-h-[40vh] items-center justify-center">
      <Spinner className="h-7 w-7" />
    </div>
  )
}

export function Skeleton({ className = 'h-4 w-full' }) {
  return <div className={`animate-pulse rounded-md bg-slate-200/80 dark:bg-slate-700/60 ${className}`} aria-hidden />
}

export function SkeletonRows({ rows = 5 }) {
  return (
    <div className="space-y-3 p-4" role="status" aria-label="Loading">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-3">
          <Skeleton className="h-8 w-8 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-3.5 w-2/3" />
            <Skeleton className="h-3 w-1/3" />
          </div>
        </div>
      ))}
    </div>
  )
}

export function EmptyState({ icon: Icon = Inbox, title, description, action, className = '' }) {
  return (
    <div className={`flex flex-col items-center justify-center px-6 py-12 text-center ${className}`}>
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800">
        <Icon className="h-6 w-6 text-slate-400" aria-hidden />
      </div>
      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{title}</h3>
      {description && <p className="mt-1 max-w-sm text-sm text-slate-500 dark:text-slate-400">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function ErrorState({ message = 'Something went wrong.', onRetry, className = '' }) {
  return (
    <div className={`flex flex-col items-center justify-center px-6 py-12 text-center ${className}`} role="alert">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-red-50 dark:bg-red-500/10">
        <CircleAlert className="h-6 w-6 text-red-500" aria-hidden />
      </div>
      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Could not load data</h3>
      <p className="mt-1 max-w-sm text-sm text-slate-500 dark:text-slate-400">{message}</p>
      {onRetry && (
        <Button variant="secondary" size="sm" icon={RefreshCw} className="mt-4" onClick={() => onRetry()}>
          Try again
        </Button>
      )}
    </div>
  )
}
