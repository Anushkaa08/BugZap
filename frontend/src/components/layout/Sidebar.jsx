import { Bell, FolderKanban, LayoutDashboard, ListTodo, Plus, Settings, SquareKanban, Users, X, Zap } from 'lucide-react'
import { NavLink } from 'react-router-dom'

import { useNotifications } from '../../context/NotificationContext'

const NAV = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/projects', label: 'Projects', icon: FolderKanban },
  { to: '/issues', label: 'Issues', icon: ListTodo },
  { to: '/board', label: 'Kanban Board', icon: SquareKanban },
  { to: '/team', label: 'Team', icon: Users },
]
const SECONDARY = [
  { to: '/notifications', label: 'Notifications', icon: Bell, badge: true },
  { to: '/settings', label: 'Settings', icon: Settings },
]

function NavItem({ to, label, icon: Icon, badge, count, onNavigate }) {
  return (
    <NavLink
      to={to}
      onClick={onNavigate}
      className={({ isActive }) =>
        `group flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
          isActive
            ? 'bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300'
            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white'
        }`
      }
    >
      <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden />
      <span className="flex-1">{label}</span>
      {badge && count > 0 && (
        <span className="rounded-full bg-brand-600 px-1.5 py-0.5 text-[11px] font-semibold leading-none text-white">
          {count > 99 ? '99+' : count}
        </span>
      )}
    </NavLink>
  )
}

export default function Sidebar({ open, onClose }) {
  const { unread } = useNotifications()
  const content = (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center justify-between px-5">
        <NavLink to="/dashboard" className="flex items-center gap-2" onClick={onClose}>
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 shadow-sm">
            <Zap className="h-[18px] w-[18px] fill-yellow-300 text-yellow-300" aria-hidden />
          </span>
          <span className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">BugZap</span>
        </NavLink>
        <button type="button" onClick={onClose} className="rounded-md p-1 text-slate-500 lg:hidden" aria-label="Close menu">
          <X className="h-5 w-5" />
        </button>
      </div>
      <div className="px-3 pb-3">
        <NavLink
          to="/issues/new"
          onClick={onClose}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-brand-600 px-3 py-2 text-sm font-medium text-white shadow-sm hover:bg-brand-700"
        >
          <Plus className="h-4 w-4" /> New issue
        </NavLink>
      </div>
      <nav className="flex-1 space-y-1 overflow-y-auto px-3" aria-label="Main">
        {NAV.map((item) => (
          <NavItem key={item.to} {...item} onNavigate={onClose} />
        ))}
        <div className="my-4 border-t border-slate-200 dark:border-slate-800" />
        {SECONDARY.map((item) => (
          <NavItem key={item.to} {...item} count={unread} onNavigate={onClose} />
        ))}
      </nav>
      <p className="px-5 py-4 text-xs text-slate-400">BugZap v1.0</p>
    </div>
  )

  return (
    <>
      <aside className="hidden w-60 shrink-0 border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 lg:fixed lg:inset-y-0 lg:block">
        {content}
      </aside>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 animate-fade-in bg-slate-900/50" onClick={onClose} aria-hidden />
          <aside className="relative h-full w-64 animate-slide-up bg-white shadow-pop dark:bg-slate-900">{content}</aside>
        </div>
      )}
    </>
  )
}
