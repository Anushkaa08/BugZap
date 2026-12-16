import { Calendar, FolderKanban, Plus, Search, Users } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'

import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  PageHeader,
  Pagination,
  PriorityBadge,
  ProjectStatusBadge,
  Select,
  Skeleton,
} from '../components/common'
import ProgressBar from '../components/projects/ProgressBar'
import ProjectForm from '../components/projects/ProjectForm'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { useAsync, useDebounce, useDocumentTitle } from '../hooks'
import { errorMessage } from '../services/api'
import { projectsApi } from '../services/endpoints'
import { PROJECT_STATUSES } from '../utils/constants'
import { dueLabel, formatDate } from '../utils/format'

function ProjectCard({ project }) {
  const p = project.progress || {}
  return (
    <Link
      to={`/projects/${project.id}`}
      className="group flex flex-col rounded-xl border border-slate-200 bg-white p-5 shadow-card transition hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-900 dark:hover:border-brand-500/50"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-50 font-mono text-xs font-bold text-brand-700 dark:bg-brand-500/15 dark:text-brand-300">
            {project.project_key.slice(0, 3)}
          </span>
          <div className="min-w-0">
            <h3 className="truncate font-semibold text-slate-900 group-hover:text-brand-700 dark:text-white dark:group-hover:text-brand-300">
              {project.name}
            </h3>
            <p className="font-mono text-xs text-slate-500">{project.project_key}</p>
          </div>
        </div>
        <ProjectStatusBadge status={project.status} />
      </div>
      <p className="mt-3 line-clamp-2 min-h-[40px] text-sm text-slate-600 dark:text-slate-400">
        {project.description || 'No description provided.'}
      </p>
      <div className="mt-4">
        <div className="mb-1.5 flex justify-between text-xs text-slate-500">
          <span>
            {p.done_issues ?? 0} of {p.total_issues ?? 0} issues done
          </span>
          <span className="font-medium text-slate-700 dark:text-slate-300">{p.percent_complete ?? 0}%</span>
        </div>
        <ProgressBar percent={p.percent_complete ?? 0} />
      </div>
      <div className="mt-4 flex items-center gap-4 border-t border-slate-100 pt-3 text-xs text-slate-500 dark:border-slate-800">
        <span className="inline-flex items-center gap-1">
          <Users className="h-3.5 w-3.5" /> {project.member_count}
        </span>
        <span className="inline-flex items-center gap-1" title={formatDate(project.due_date)}>
          <Calendar className="h-3.5 w-3.5" /> {project.due_date ? dueLabel(project.due_date) : 'No due date'}
        </span>
        <span className="ml-auto">
          <PriorityBadge priority={project.priority} />
        </span>
      </div>
    </Link>
  )
}

export default function ProjectsPage() {
  useDocumentTitle('Projects')
  const { hasRole } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [sort, setSort] = useState('created_at')
  const [page, setPage] = useState(1)
  const [creating, setCreating] = useState(false)
  const debounced = useDebounce(search.trim(), 300)
  const canCreate = hasRole('admin', 'project_manager')

  const projects = useAsync(
    () =>
      projectsApi.list({
        search: debounced,
        status,
        include_archived: status === 'archived',
        sort_by: sort,
        sort_order: sort === 'name' || sort === 'due_date' ? 'asc' : 'desc',
        page,
        page_size: 12,
      }),
    [debounced, status, sort, page],
  )

  const create = async (payload) => {
    const project = await projectsApi.create(payload)
    toast.success(`Project ${project.name} created`)
    setCreating(false)
    navigate(`/projects/${project.id}`)
  }

  const data = projects.data
  return (
    <div>
      <PageHeader
        title="Projects"
        description="All projects you own or belong to."
        actions={
          canCreate && (
            <Button icon={Plus} onClick={() => setCreating(true)}>
              New project
            </Button>
          )
        }
      />
      <div className="mb-5 flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setPage(1)
            }}
            placeholder="Search projects by name, key or description"
            aria-label="Search projects"
            className="h-9 w-full rounded-lg border-0 bg-white pl-9 pr-3 text-sm shadow-sm ring-1 ring-inset ring-slate-300 focus:ring-2 focus:ring-brand-500 dark:bg-slate-900 dark:ring-slate-700"
          />
        </div>
        <Select
          aria-label="Filter by status"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value)
            setPage(1)
          }}
          options={PROJECT_STATUSES}
          placeholder="All active statuses"
          className="sm:w-48"
        />
        <Select
          aria-label="Sort projects"
          value={sort}
          onChange={(e) => setSort(e.target.value)}
          options={[
            { value: 'created_at', label: 'Newest first' },
            { value: 'name', label: 'Name (A–Z)' },
            { value: 'due_date', label: 'Due date' },
          ]}
          className="sm:w-40"
        />
      </div>

      {projects.error ? (
        <Card>
          <ErrorState message={errorMessage(projects.error)} onRetry={projects.reload} />
        </Card>
      ) : projects.loading && !data ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-56 rounded-xl" />
          ))}
        </div>
      ) : data.items.length === 0 ? (
        <Card>
          <EmptyState
            icon={FolderKanban}
            title={debounced || status ? 'No projects match your filters' : 'No projects yet'}
            description={
              canCreate
                ? 'Create a project to start tracking issues with your team.'
                : 'Ask a project manager to add you to a project.'
            }
            action={
              canCreate &&
              !debounced && (
                <Button icon={Plus} onClick={() => setCreating(true)}>
                  Create project
                </Button>
              )
            }
          />
        </Card>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {data.items.map((project) => (
              <ProjectCard key={project.id} project={project} />
            ))}
          </div>
          <Pagination page={data.page} pages={data.pages} total={data.total} pageSize={data.page_size} onChange={setPage} />
        </>
      )}

      <ProjectForm open={creating} onClose={() => setCreating(false)} onSubmit={create} />
    </div>
  )
}
