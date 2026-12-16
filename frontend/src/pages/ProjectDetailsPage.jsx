import { Archive, ArchiveRestore, Calendar, Pencil, Plus, SquareKanban, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'

import {
  Avatar,
  Button,
  Card,
  CardHeader,
  ConfirmDialog,
  ErrorState,
  PageHeader,
  PageLoader,
  PriorityBadge,
  ProjectStatusBadge,
  SkeletonRows,
} from '../components/common'
import ActivityFeed from '../components/dashboard/ActivityFeed'
import IssueTable from '../components/issues/IssueTable'
import MemberManager from '../components/projects/MemberManager'
import ProgressBar from '../components/projects/ProgressBar'
import ProjectForm from '../components/projects/ProjectForm'
import { useToast } from '../context/ToastContext'
import { useAsync, useDocumentTitle } from '../hooks'
import { errorMessage } from '../services/api'
import { issuesApi, projectsApi } from '../services/endpoints'
import { formatDate } from '../utils/format'
import NotFoundPage from './NotFoundPage'

const TABS = ['Overview', 'Issues', 'Members', 'Activity']

export default function ProjectDetailsPage() {
  const { projectId } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const [tab, setTab] = useState('Overview')
  const [editing, setEditing] = useState(false)
  const [confirm, setConfirm] = useState(null) // 'archive' | 'delete'
  const [busy, setBusy] = useState(false)

  const project = useAsync(() => projectsApi.get(projectId), [projectId])
  const issues = useAsync(
    () => issuesApi.list({ project_id: projectId, page_size: tab === 'Issues' ? 50 : 6, sort_by: 'updated_at' }),
    [projectId, tab],
  )
  const activity = useAsync(() => (tab === 'Activity' ? projectsApi.activity(projectId) : Promise.resolve([])), [projectId, tab])
  useDocumentTitle(project.data?.name ?? 'Project')

  if (project.loading && !project.data) return <PageLoader />
  if (project.error?.response?.status === 404) return <NotFoundPage />
  if (project.error) return <ErrorState message={errorMessage(project.error)} onRetry={project.reload} />

  const p = project.data
  const archived = p.status === 'archived'
  const canDelete = ['owner', 'admin'].includes(p.my_role)

  const save = async (payload) => {
    await projectsApi.update(p.id, payload)
    toast.success('Project updated')
    setEditing(false)
    project.reload({ silent: true })
  }

  const runConfirmed = async () => {
    setBusy(true)
    try {
      if (confirm === 'archive') {
        await (archived ? projectsApi.unarchive(p.id) : projectsApi.archive(p.id))
        toast.success(archived ? 'Project restored' : 'Project archived')
        project.reload({ silent: true })
      } else {
        await projectsApi.remove(p.id, p.project_key)
        toast.success(`Project ${p.name} deleted`)
        navigate('/projects')
      }
      setConfirm(null)
    } catch (error) {
      toast.error(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  const progress = p.progress || {}
  return (
    <div>
      <PageHeader
        breadcrumb={
          <Link to="/projects" className="hover:underline">
            Projects
          </Link>
        }
        title={
          <span className="flex items-center gap-3">
            {p.name}
            <span className="font-mono text-sm font-medium text-slate-400">{p.project_key}</span>
          </span>
        }
        actions={
          <>
            <Button variant="secondary" icon={SquareKanban} to={`/board?project=${p.id}`}>
              Board
            </Button>
            {!archived && (
              <Button icon={Plus} to={`/issues/new?project=${p.id}`}>
                New issue
              </Button>
            )}
            {p.can_manage && !archived && (
              <Button variant="secondary" icon={Pencil} onClick={() => setEditing(true)}>
                Edit
              </Button>
            )}
            {p.can_manage && (
              <Button variant="secondary" icon={archived ? ArchiveRestore : Archive} onClick={() => setConfirm('archive')}>
                {archived ? 'Restore' : 'Archive'}
              </Button>
            )}
            {canDelete && archived && (
              <Button variant="danger" icon={Trash2} onClick={() => setConfirm('delete')}>
                Delete
              </Button>
            )}
          </>
        }
      />

      {archived && (
        <div className="mb-5 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
          This project is archived and read-only. Restore it to make changes.
        </div>
      )}

      <div className="mb-6 border-b border-slate-200 dark:border-slate-800">
        <nav className="-mb-px flex gap-6 overflow-x-auto" role="tablist">
          {TABS.map((t) => (
            <button
              key={t}
              role="tab"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={`whitespace-nowrap border-b-2 px-1 pb-3 text-sm font-medium transition-colors ${
                tab === t
                  ? 'border-brand-600 text-brand-700 dark:border-brand-400 dark:text-brand-300'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              {t}
              {t === 'Members' && <span className="ml-1.5 text-xs text-slate-400">{p.members.length}</span>}
            </button>
          ))}
        </nav>
      </div>

      {tab === 'Overview' && (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-2">
            <Card>
              <CardHeader title="About" className="mb-3" />
              <p className="prose-text">{p.description || 'No description yet.'}</p>
            </Card>
            <Card padded={false}>
              <div className="flex items-center justify-between p-5 pb-3">
                <CardHeader title="Recently updated issues" />
                <button
                  type="button"
                  onClick={() => setTab('Issues')}
                  className="text-sm font-medium text-brand-600 hover:underline dark:text-brand-400"
                >
                  View all
                </button>
              </div>
              {issues.loading ? <SkeletonRows rows={3} /> : <IssueTable issues={issues.data?.items || []} compact hideProject />}
            </Card>
          </div>
          <div className="space-y-6">
            <Card>
              <CardHeader title="Progress" className="mb-4" />
              <div className="mb-2 flex items-end justify-between">
                <span className="text-3xl font-semibold tabular-nums text-slate-900 dark:text-white">
                  {progress.percent_complete ?? 0}%
                </span>
                <span className="text-sm text-slate-500">
                  {progress.done_issues ?? 0} / {progress.total_issues ?? 0} done
                </span>
              </div>
              <ProgressBar percent={progress.percent_complete ?? 0} className="h-2" />
              <dl className="mt-5 space-y-3 text-sm">
                {[
                  ['Status', <ProjectStatusBadge key="s" status={p.status} />],
                  ['Priority', <PriorityBadge key="p" priority={p.priority} />],
                  [
                    'Owner',
                    <span key="o" className="flex items-center gap-2">
                      <Avatar user={p.owner} size="xs" /> {p.owner.full_name}
                    </span>,
                  ],
                  [
                    'Start date',
                    <span key="sd" className="inline-flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5" /> {formatDate(p.start_date)}
                    </span>,
                  ],
                  [
                    'Due date',
                    <span key="dd" className="inline-flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5" /> {formatDate(p.due_date)}
                    </span>,
                  ],
                  ['Open issues', progress.open_issues ?? 0],
                  ['Created', formatDate(p.created_at)],
                ].map(([label, value]) => (
                  <div key={label} className="flex items-center justify-between gap-4">
                    <dt className="text-slate-500 dark:text-slate-400">{label}</dt>
                    <dd className="text-right text-slate-800 dark:text-slate-200">{value}</dd>
                  </div>
                ))}
              </dl>
            </Card>
          </div>
        </div>
      )}

      {tab === 'Issues' && (
        <Card padded={false}>
          {issues.loading ? (
            <SkeletonRows rows={6} />
          ) : (
            <>
              <IssueTable issues={issues.data?.items || []} hideProject />
              {issues.data?.total > issues.data?.items.length && (
                <div className="border-t border-slate-100 p-3 text-center dark:border-slate-800">
                  <Link
                    to={`/issues?project=${p.id}`}
                    className="text-sm font-medium text-brand-600 hover:underline dark:text-brand-400"
                  >
                    View all {issues.data.total} issues with filters →
                  </Link>
                </div>
              )}
            </>
          )}
        </Card>
      )}

      {tab === 'Members' && (
        <Card>
          <MemberManager project={p} onChanged={() => project.reload({ silent: true })} />
        </Card>
      )}

      {tab === 'Activity' && (
        <Card>{activity.loading ? <SkeletonRows rows={5} /> : <ActivityFeed items={activity.data || []} />}</Card>
      )}

      <ProjectForm open={editing} onClose={() => setEditing(false)} onSubmit={save} project={p} />
      <ConfirmDialog
        open={confirm === 'archive'}
        onClose={() => setConfirm(null)}
        onConfirm={runConfirmed}
        loading={busy}
        title={archived ? 'Restore project?' : 'Archive project?'}
        confirmLabel={archived ? 'Restore' : 'Archive'}
        message={
          archived
            ? 'The project will become active again and can be edited.'
            : 'Archived projects become read-only and are hidden from the default project list. You can restore them later.'
        }
      />
      <ConfirmDialog
        open={confirm === 'delete'}
        onClose={() => setConfirm(null)}
        onConfirm={runConfirmed}
        loading={busy}
        danger
        title="Delete project permanently?"
        confirmLabel="Delete project"
        confirmText={p.project_key}
        message={
          <>
            This permanently deletes <strong>{p.name}</strong> with all of its issues, comments and attachments. This cannot be
            undone.
          </>
        }
      />
    </div>
  )
}
