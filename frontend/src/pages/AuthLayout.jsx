import { CheckCircle2, Zap } from 'lucide-react'

const POINTS = [
  'Report, prioritise and assign bugs in seconds',
  'Drag issues across a live Kanban board',
  'Real-time notifications and a full audit trail',
  'Dashboards computed from your actual data',
]

export default function AuthLayout({ title, subtitle, children, footer }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="relative hidden overflow-hidden bg-gradient-to-br from-brand-700 via-brand-800 to-slate-900 p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="absolute -right-24 -top-24 h-80 w-80 rounded-full bg-brand-400/20 blur-3xl" aria-hidden />
        <div className="absolute -bottom-32 -left-16 h-96 w-96 rounded-full bg-fuchsia-500/10 blur-3xl" aria-hidden />
        <div className="relative flex items-center gap-2.5">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/20">
            <Zap className="h-5 w-5 fill-yellow-300 text-yellow-300" />
          </span>
          <span className="text-xl font-bold tracking-tight">BugZap</span>
        </div>
        <div className="relative max-w-md">
          <h2 className="text-3xl font-semibold leading-tight">Ship better software by squashing bugs faster.</h2>
          <p className="mt-3 text-brand-100">The intelligent bug tracker for developers, testers and project managers.</p>
          <ul className="mt-8 space-y-3">
            {POINTS.map((p) => (
              <li key={p} className="flex items-center gap-3 text-sm text-brand-50">
                <CheckCircle2 className="h-5 w-5 text-emerald-300" /> {p}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-brand-200">Intelligent Bug Tracking and Project Management System</p>
      </div>
      <div className="flex items-center justify-center bg-white px-4 py-12 dark:bg-slate-950 sm:px-8">
        <div className="w-full max-w-sm animate-slide-up">
          <div className="mb-8 flex items-center gap-2 lg:hidden">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-600">
              <Zap className="h-5 w-5 fill-yellow-300 text-yellow-300" />
            </span>
            <span className="text-lg font-bold">BugZap</span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">{title}</h1>
          <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">{subtitle}</p>
          <div className="mt-8">{children}</div>
          {footer && <div className="mt-6 text-center text-sm text-slate-500 dark:text-slate-400">{footer}</div>}
        </div>
      </div>
    </div>
  )
}
