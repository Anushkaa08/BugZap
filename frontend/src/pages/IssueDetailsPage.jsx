import { ArrowRight, CalendarClock, ChevronDown, Pencil, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'

import {
  Avatar,
  Button,
  Card,
  CardHeader,
  ConfirmDialog,
  ErrorState,
  Modal,
  PageLoader,
  PriorityBadge,
  SeverityBadge,
  Select,
  StatusBadge,
  Textarea,
  TypeIcon,
} from '../components/common'
import ActivityFeed from '../components/dashboard/ActivityFeed'
import AttachmentList from '../components/issues/AttachmentList'
import CommentSection from '../components/issues/CommentSection'
import IssueForm from '../components/issues/IssueForm'
import { useNotifications } from '../context/NotificationContext'
import { useToast } from '../context/ToastContext'
import { useAsync, useClickOutside, useDocumentTitle } from '../hooks'
import { errorMessage } from '../services/api'
import { issuesApi, projectsApi } from '../services/endpoints'
import { STATUS_MAP, labelFor } from '../utils/constants'
import { dueLabel, formatDate, formatDateTime } from '../utils/format'
import NotFoundPage from './NotFoundPage'

const TRANSITION_VERB = {
  open: 'Move back to Open',
  in_progress: 'Start progress',
  in_review: 'Send for review',
  resolved: 'Resolve',
  closed: 'Close',
  reopened: 'Reopen',
}

function StatusMenu({ issue, onSelect }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  const close = useCallback(() => setOpen(false), [])
  useClickOutside(ref, close, open)
  const options = issue.allowed_transitions
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        disabled={!options.length}
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Status: ${labelFor(STATUS_MAP, issue.status)}. Change status`}
        className="inline-flex items-center gap-2 rounded-lg px-1 py-1 hover:bg-slate-100 disabled:cursor-default disabled:hover:bg-transparent dark:hover:bg-slate-800"
      >
        <StatusBadge status={issue.status} />
        {options.length > 0 && <ChevronDown className="h-4 w-4 text-slate-400" />}
      </button>
      {open && (
        <div
          role="menu"
          className="absolute left-0 top-10 z-20 w-56 animate-fade-in rounded-xl border border-slate-200 bg-white py-1 shadow-pop dark:border-slate-700 dark:bg-slate-900"
        >
          {options.map((status) => (
            <button
              key={status}
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false)
                onSelect(status)
              }}
              className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <span className="text-slate-700 dark:text-slate-200">{TRANSITION_VERB[status]}</span>
              <span className="flex items-center gap-1">
                <ArrowRight className="h-3 w-3 text-slate-400" />
                <StatusBadge status={status} />
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function Section({ title, children }) {
  if (!children) return null
  return (
    <div>
      <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">{title}</h3>
      <p className="prose-text">{children}</p>
    </div>
  )
}

export default function IssueDetailsPage() {
  const { issueId } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const { refreshCount } = useNotifications()
  const [tab, setTab] = useState('comments')
  const [editing, setEditing] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [busy, setBusy] = useState(false)
  const [resolving, setResolving] = useState(null) // target status needing a resolution note
  const [resolution, setResolution] = useState('')

  const issue = useAsync(() => issuesApi.get(issueId), [issueId])
  const comments = useAsync(() => issuesApi.comments(issueId), [issueId])
  const history = useAsync(() => issuesApi.history(issueId), [issueId])
  const projectId = issue.data?.project_id
  const project = useAsync(() => (projectId ? projectsApi.get(projectId) : Promise.resolve(null)), [projectId])
  useDocumentTitle(issue.data ? `${issue.data.issue_key} ${issue.data.title}` : 'Issue')

  // Notification links can point at a comment (#comment-12); scroll to it once loaded.
  useEffect(() => {
    if (comments.data && window.location.hash.startsWith('#comment-')) {
      document.querySelector(window.location.hash)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  }, [comments.data])

  const refreshAll = () => {
    issue.reload({ silent: true })
    history.reload({ silent: true })
    refreshCount()
  }

  if (issue.loading && !issue.data) return <PageLoader />
  if (issue.error?.response?.status === 404) return <NotFoundPage />
  if (issue.error) return <ErrorState message={errorMessage(issue.error)} onRetry={issue.reload} />

  const it = issue.data
  const readOnly = !it.can_edit
  const canModerate = Boolean(project.data?.can_manage)
  // Viewers may comment and attach files; only archived projects are fully read-only.
  const archived = project.data?.status === 'archived'

  const changeStatus = async (status, note) => {
    if ((status === 'resolved' || status === 'closed') && note === undefined) {
      setResolution(it.resolution ?? '')
      setResolving(status)
      return
    }
    setBusy(true)
    try {
      const updated = await issuesApi.changeStatus(it.id, status, note || undefined)
      issue.setData(updated)
      history.reload({ silent: true })
      toast.success(`${it.issue_key} moved to ${labelFor(STATUS_MAP, status)}`)
      setResolving(null)
    } catch (error) {
      toast.error(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  const changeAssignee = async (value) => {
    try {
      const updated = await issuesApi.changeAssignee(it.id, value ? Number(value) : null)
      issue.setData(updated)
      history.reload({ silent: true })
      toast.success(updated.assignee ? `Assigned to ${updated.assignee.full_name}` : 'Issue unassigned')
    } catch (error) {
      toast.error(errorMessage(error))
    }
  }

  const save = async (payload) => {
    const updated = await issuesApi.update(it.id, payload)
    issue.setData(updated)
    history.reload({ silent: true })
    setEditing(false)
    toast.success('Issue updated')
  }

  const remove = async () => {
    setBusy(true)
    try {
      await issuesApi.remove(it.id)
      toast.success(`${it.issue_key} deleted`)
      navigate('/issues')
    } catch (error) {
      toast.error(errorMessage(error))
      setBusy(false)
    }
  }

  const memberOptions = (project.data?.members || []).map((m) => ({ value: String(m.user.id), label: m.user.full_name }))
  const details = [
    ['Status', <StatusMenu key="s" issue={it} onSelect={(s) => changeStatus(s)} />],
    [
      'Assignee',
      readOnly ? (
        <span key="a" className="flex items-center gap-2 text-sm">
          <Avatar user={it.assignee} size="xs" /> {it.assignee?.full_name ?? 'Unassigned'}
        </span>
      ) : (
        <Select
          key="a"
          aria-label="Assignee"
          value={it.assignee_id ? String(it.assignee_id) : ''}
          onChange={(e) => changeAssignee(e.target.value)}
          options={memberOptions}
          placeholder="Unassigned"
          className="w-full"
        />
      ),
    ],
    [
      'Reporter',
      <Link key="r" to={`/users/${it.reporter.id}`} className="flex items-center gap-2 text-sm hover:underline">
        <Avatar user={it.reporter} size="xs" /> {it.reporter.full_name}
      </Link>,
    ],
    ['Type', <TypeIcon key="t" type={it.issue_type} withLabel />],
    ['Priority', <PriorityBadge key="p" priority={it.priority} />],
    ['Severity', <SeverityBadge key="sv" severity={it.severity} />],
    [
      'Due date',
      it.due_date ? (
        <span
          key="d"
          className={`inline-flex items-center gap-1 text-sm ${it.is_overdue ? 'font-medium text-red-600 dark:text-red-400' : ''}`}
        >
          <CalendarClock className="h-3.5 w-3.5" /> {formatDate(it.due_date)}
          {it.is_overdue || it.status !== 'closed' ? (
            <span className="text-xs text-slate-400">({dueLabel(it.due_date)})</span>
          ) : null}
        </span>
      ) : (
        <span key="d" className="text-sm text-slate-400">
          None
        </span>
      ),
    ],
    [
      'Project',
      <Link key="pr" to={`/projects/${it.project.id}`} className="text-sm text-brand-600 hover:underline dark:text-brand-400">
        {it.project.name}
      </Link>,
    ],
    [
      'Created',
      <span key="c" className="text-sm">
        {formatDateTime(it.created_at)}
      </span>,
    ],
    [
      'Updated',
      <span key="u" className="text-sm">
        {formatDateTime(it.updated_at)}
      </span>,
    ],
  ]
  if (it.resolved_at)
    details.push([
      'Resolved',
      <span key="rs" className="text-sm">
        {formatDateTime(it.resolved_at)}
      </span>,
    ])

  return (
    <div>
      <div className="mb-6">
        <div className="mb-2 flex flex-wrap items-center gap-2 text-sm text-slate-500">
          <Link to="/issues" className="hover:underline">
            Issues
          </Link>
          <span>/</span>
          <Link to={`/projects/${it.project.id}`} className="hover:underline">
            {it.project.name}
          </Link>
          <span>/</span>
          <span className="inline-flex items-center gap-1.5 font-mono">
            <TypeIcon type={it.issue_type} /> {it.issue_key}
          </span>
        </div>
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">{it.title}</h1>
          <div className="flex shrink-0 gap-2">
            {it.allowed_transitions.slice(0, 2).map((status) => (
              <Button
                key={status}
                variant={status === 'resolved' ? 'primary' : 'secondary'}
                size="sm"
                onClick={() => changeStatus(status)}
                disabled={busy}
              >
                {TRANSITION_VERB[status]}
              </Button>
            ))}
            {it.can_edit && (
              <Button variant="secondary" size="sm" icon={Pencil} onClick={() => setEditing(true)}>
                Edit
              </Button>
            )}
            {it.can_delete && (
              <Button variant="danger-ghost" size="sm" icon={Trash2} onClick={() => setDeleting(true)} aria-label="Delete issue">
                <span className="hidden sm:inline">Delete</span>
              </Button>
            )}
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card className="space-y-5">
            <Section title="Description">{it.description || 'No description provided.'}</Section>
            {it.environment && <Section title="Environment">{it.environment}</Section>}
            <Section title="Steps to reproduce">{it.steps_to_reproduce}</Section>
            {(it.expected_result || it.actual_result) && (
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-3 dark:border-emerald-500/20 dark:bg-emerald-500/5">
                  <Section title="Expected result">{it.expected_result || '—'}</Section>
                </div>
                <div className="rounded-lg border border-red-200 bg-red-50/50 p-3 dark:border-red-500/20 dark:bg-red-500/5">
                  <Section title="Actual result">{it.actual_result || '—'}</Section>
                </div>
              </div>
            )}
            {it.resolution && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 dark:border-emerald-500/30 dark:bg-emerald-500/10">
                <Section title="Resolution">{it.resolution}</Section>
              </div>
            )}
          </Card>

          <Card>
            <CardHeader title="Attachments" className="mb-3" />
            <AttachmentList
              issueId={it.id}
              attachments={it.attachments}
              onChange={refreshAll}
              readOnly={archived}
              canModerate={canModerate}
            />
          </Card>

          <Card>
            <div className="mb-5 flex gap-4 border-b border-slate-200 dark:border-slate-800" role="tablist">
              {[
                ['comments', `Comments (${comments.data?.length ?? 0})`],
                ['history', 'History'],
              ].map(([key, label]) => (
                <button
                  key={key}
                  role="tab"
                  aria-selected={tab === key}
                  onClick={() => setTab(key)}
                  className={`-mb-px border-b-2 pb-2.5 text-sm font-medium ${
                    tab === key
                      ? 'border-brand-600 text-brand-700 dark:border-brand-400 dark:text-brand-300'
                      : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            {tab === 'comments' ? (
              <CommentSection
                issueId={it.id}
                comments={comments.data || []}
                onChange={() => {
                  comments.reload({ silent: true })
                  history.reload({ silent: true })
                }}
                readOnly={archived}
                canModerate={canModerate}
              />
            ) : (
              <ActivityFeed items={history.data || []} linkable={false} />
            )}
          </Card>
        </div>

        <Card className="h-fit lg:sticky lg:top-24">
          <CardHeader title="Details" className="mb-4" />
          <dl className="space-y-3.5">
            {details.map(([label, value]) => (
              <div key={label} className="grid grid-cols-[90px_1fr] items-center gap-3">
                <dt className="text-sm text-slate-500 dark:text-slate-400">{label}</dt>
                <dd className="min-w-0 text-slate-800 dark:text-slate-200">{value}</dd>
              </div>
            ))}
          </dl>
          {readOnly && (
            <p className="mt-4 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500 dark:bg-slate-800 dark:text-slate-400">
              You can view and comment on this issue. Only its reporter, assignee, QA testers and project managers can change it.
            </p>
          )}
        </Card>
      </div>

      <Modal open={editing} onClose={() => setEditing(false)} title={`Edit ${it.issue_key}`} size="lg">
        <IssueForm
          issue={it}
          projects={[it.project]}
          onSubmit={save}
          onCancel={() => setEditing(false)}
          submitLabel="Save changes"
        />
      </Modal>

      <Modal
        open={Boolean(resolving)}
        onClose={() => setResolving(null)}
        title={resolving === 'closed' ? `Close ${it.issue_key}` : `Resolve ${it.issue_key}`}
        description="Optionally describe how the issue was resolved."
        footer={
          <>
            <Button variant="secondary" onClick={() => setResolving(null)}>
              Cancel
            </Button>
            <Button onClick={() => changeStatus(resolving, resolution)} loading={busy}>
              {resolving === 'closed' ? 'Close issue' : 'Mark resolved'}
            </Button>
          </>
        }
      >
        <Textarea
          label="Resolution"
          rows={4}
          value={resolution}
          onChange={(e) => setResolution(e.target.value)}
          placeholder="e.g. Fixed in v1.4.2 – email addresses are now normalised"
        />
      </Modal>

      <ConfirmDialog
        open={deleting}
        onClose={() => setDeleting(false)}
        onConfirm={remove}
        loading={busy}
        danger
        title={`Delete ${it.issue_key}?`}
        confirmLabel="Delete issue"
        message="The issue, its comments and attachments will be removed permanently. The deletion stays in the project audit log."
      />
    </div>
  )
}
