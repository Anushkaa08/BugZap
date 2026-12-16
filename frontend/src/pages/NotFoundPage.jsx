import { Bug } from 'lucide-react'

import { Button } from '../components/common'
import { useDocumentTitle } from '../hooks'

export default function NotFoundPage() {
  useDocumentTitle('Page not found')
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center text-center">
      <div className="mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-50 dark:bg-brand-500/10">
        <Bug className="h-8 w-8 text-brand-600 dark:text-brand-400" />
      </div>
      <p className="font-mono text-sm font-semibold text-brand-600 dark:text-brand-400">404</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900 dark:text-white">This page escaped our tracker</h1>
      <p className="mt-2 max-w-md text-slate-500 dark:text-slate-400">
        The page you are looking for does not exist, was moved, or you do not have access to it.
      </p>
      <div className="mt-6 flex gap-3">
        <Button to="/dashboard">Back to dashboard</Button>
        <Button to="/issues" variant="secondary">
          Browse issues
        </Button>
      </div>
    </div>
  )
}
