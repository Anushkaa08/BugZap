import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from '@dnd-kit/core'
import { Plus, RefreshCw, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'

import { Button, ErrorState, PageHeader, Select, Skeleton } from '../components/common'
import KanbanCard from '../components/issues/KanbanCard'
import { useToast } from '../context/ToastContext'
import { useAsync, useDebounce, useDocumentTitle } from '../hooks'
import { useLookups } from '../hooks/useLookups'
import { errorMessage } from '../services/api'
import { issuesApi } from '../services/endpoints'
import { ISSUE_TYPES, PRIORITIES, STATUS_MAP, labelFor } from '../utils/constants'
import { KANBAN_COLUMNS, groupByColumn, targetStatusForDrop } from '../utils/kanban'

const BOARD_LIMIT = 100

function DraggableCard({ issue }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: issue.id, data: { issue } })
  return (
    <div ref={setNodeRef}>
      <KanbanCard issue={issue} dragging={isDragging} dragHandleProps={{ ...attributes, ...listeners }} />
    </div>
  )
}

function Column({ column, issues, activeIssue }) {
  const { setNodeRef, isOver } = useDroppable({ id: column.id })
  const canDrop = activeIssue ? targetStatusForDrop(activeIssue.status, column.id) : null
  const highlight =
    activeIssue && isOver
      ? canDrop
        ? 'ring-2 ring-brand-400 bg-brand-50/60 dark:bg-brand-500/10'
        : 'ring-2 ring-red-300 bg-red-50/60 dark:bg-red-500/10'
      : ''
  const dimmed = activeIssue && !canDrop && !isOver ? 'opacity-60' : ''
  const color = STATUS_MAP[column.id]?.dot

  return (
    <section
      ref={setNodeRef}
      aria-label={`${column.title} column`}
      className={`flex w-72 shrink-0 flex-col rounded-xl bg-slate-100/80 transition dark:bg-slate-900/60 lg:w-auto lg:min-w-0 lg:flex-1 ${highlight} ${dimmed}`}
    >
      <header className="flex items-center gap-2 px-3 pb-2 pt-3">
        <span className={`h-2 w-2 rounded-full ${color}`} aria-hidden />
        <h2 className="text-sm font-semibold text-slate-700 dark:text-slate-200">{column.title}</h2>
        <span className="rounded-full bg-white px-2 text-xs font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400">
          {issues.length}
        </span>
      </header>
      <div
        className="flex min-h-[120px] flex-1 flex-col gap-2 overflow-y-auto px-2 pb-3"
        style={{ maxHeight: 'calc(100vh - 290px)' }}
      >
        {issues.map((issue) => (
          <DraggableCard key={issue.id} issue={issue} />
        ))}
        {issues.length === 0 && (
          <p className="rounded-lg border border-dashed border-slate-300 px-3 py-6 text-center text-xs text-slate-400 dark:border-slate-700">
            {activeIssue && canDrop ? `Drop to move to ${labelFor(STATUS_MAP, canDrop)}` : 'No issues'}
          </p>
        )}
      </div>
    </section>
  )
}

export default function KanbanPage() {
  useDocumentTitle('Kanban board')
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const project = params.get('project') || ''
  const priority = params.get('priority') || ''
  const assignee = params.get('assignee') || ''
  const type = params.get('type') || ''
  const [search, setSearch] = useState('')
  const q = useDebounce(search.trim(), 300)
  const [activeIssue, setActiveIssue] = useState(null)
  const { projects, users } = useLookups({ includeArchived: false })

  const setFilter = (key, value) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }

  const board = useAsync(
    () =>
      issuesApi.list({
        project_id: project,
        priority,
        issue_type: type,
        assignee_id: assignee && assignee !== 'none' ? assignee : undefined,
        unassigned: assignee === 'none',
        q,
        sort_by: 'priority',
        sort_order: 'asc',
        page_size: BOARD_LIMIT,
      }),
    [project, priority, assignee, type, q],
  )
  const columns = useMemo(() => groupByColumn(board.data?.items || []), [board.data])

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }), useSensor(KeyboardSensor))

  const onDragEnd = async ({ active, over }) => {
    setActiveIssue(null)
    if (!over) return
    const issue = active.data.current.issue
    const target = targetStatusForDrop(issue.status, over.id)
    if (!target) {
      if (over.id !== KANBAN_COLUMNS.find((c) => c.statuses.includes(issue.status))?.id) {
        toast.error(
          `${issue.issue_key} cannot move from ${labelFor(STATUS_MAP, issue.status)} to ${KANBAN_COLUMNS.find((c) => c.id === over.id)?.title}.`,
        )
      }
      return
    }
    const previous = board.data
    // Optimistic update, then persist; roll back if the server refuses.
    board.setData((data) => ({ ...data, items: data.items.map((i) => (i.id === issue.id ? { ...i, status: target } : i)) }))
    try {
      const updated = await issuesApi.changeStatus(issue.id, target)
      board.setData((data) => ({
        ...data,
        items: data.items.map((i) => (i.id === issue.id ? { ...i, ...updated, comment_count: i.comment_count } : i)),
      }))
      toast.success(`${issue.issue_key} moved to ${labelFor(STATUS_MAP, target)}`)
    } catch (error) {
      board.setData(previous)
      toast.error(errorMessage(error, 'Could not update the issue status.'))
    }
  }

  const userOptions = [{ value: 'none', label: 'Unassigned' }, ...users.map((u) => ({ value: String(u.id), label: u.full_name }))]

  return (
    <div>
      <PageHeader
        title="Kanban board"
        description="Drag cards between columns to update their status. Changes are saved immediately."
        actions={
          <>
            <Button
              variant="secondary"
              icon={RefreshCw}
              onClick={() => board.reload({ silent: true })}
              aria-label="Refresh board"
            >
              <span className="hidden sm:inline">Refresh</span>
            </Button>
            <Button icon={Plus} to={project ? `/issues/new?project=${project}` : '/issues/new'}>
              New issue
            </Button>
          </>
        }
      />
      <div className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter cards…"
            aria-label="Filter cards"
            className="h-9 w-full rounded-lg border-0 bg-white pl-9 pr-3 text-sm shadow-sm ring-1 ring-inset ring-slate-300 focus:ring-2 focus:ring-brand-500 dark:bg-slate-900 dark:ring-slate-700"
          />
        </div>
        <Select
          aria-label="Project"
          value={project}
          onChange={(e) => setFilter('project', e.target.value)}
          options={projects.map((p) => ({ value: String(p.id), label: p.name }))}
          placeholder="All projects"
        />
        <Select
          aria-label="Priority"
          value={priority}
          onChange={(e) => setFilter('priority', e.target.value)}
          options={PRIORITIES}
          placeholder="All priorities"
        />
        <Select
          aria-label="Assignee"
          value={assignee}
          onChange={(e) => setFilter('assignee', e.target.value)}
          options={userOptions}
          placeholder="All assignees"
        />
        <Select
          aria-label="Issue type"
          value={type}
          onChange={(e) => setFilter('type', e.target.value)}
          options={ISSUE_TYPES}
          placeholder="All types"
        />
      </div>

      {board.error ? (
        <ErrorState message={errorMessage(board.error)} onRetry={board.reload} />
      ) : board.loading && !board.data ? (
        <div className="flex gap-4 overflow-hidden">
          {KANBAN_COLUMNS.map((c) => (
            <Skeleton key={c.id} className="h-96 w-72 shrink-0 rounded-xl lg:flex-1" />
          ))}
        </div>
      ) : (
        <>
          {board.data.total > BOARD_LIMIT && (
            <p className="mb-3 text-xs text-amber-700 dark:text-amber-300">
              Showing the {BOARD_LIMIT} highest-priority of {board.data.total} issues. Use the filters to narrow the board.
            </p>
          )}
          <DndContext
            sensors={sensors}
            onDragStart={({ active }) => setActiveIssue(active.data.current.issue)}
            onDragCancel={() => setActiveIssue(null)}
            onDragEnd={onDragEnd}
          >
            <div className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-4 sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0">
              {KANBAN_COLUMNS.map((column) => (
                <Column key={column.id} column={column} issues={columns[column.id]} activeIssue={activeIssue} />
              ))}
            </div>
            <DragOverlay>{activeIssue ? <KanbanCard issue={activeIssue} overlay /> : null}</DragOverlay>
          </DndContext>
        </>
      )}
    </div>
  )
}
