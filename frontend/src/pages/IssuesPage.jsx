import { Plus, Search } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'

import { Button, Card, ErrorState, PageHeader, Pagination, Select, SkeletonRows } from '../components/common'
import IssueFilters, { EMPTY_FILTERS, filtersToParams } from '../components/issues/IssueFilters'
import IssueTable from '../components/issues/IssueTable'
import { useAsync, useDebounce, useDocumentTitle } from '../hooks'
import { useLookups } from '../hooks/useLookups'
import { errorMessage } from '../services/api'
import { issuesApi } from '../services/endpoints'
import { SORT_OPTIONS } from '../utils/constants'

const LIST_KEYS = ['status', 'priority', 'severity', 'type']
const PAGE_SIZE = 20

/** Read filters from the URL so views are shareable and survive refresh. */
function readFilters(params) {
  const filters = { ...EMPTY_FILTERS }
  Object.keys(EMPTY_FILTERS).forEach((key) => {
    if (LIST_KEYS.includes(key)) filters[key] = params.getAll(key)
    else if (key === 'overdue' || key === 'mine') filters[key] = params.get(key) === 'true'
    else filters[key] = params.get(key) ?? ''
  })
  return filters
}

function writeParams({ filters, q, sort, order, page }) {
  const params = new URLSearchParams()
  if (q) params.set('q', q)
  Object.entries(filters).forEach(([key, value]) => {
    if (Array.isArray(value)) value.forEach((v) => params.append(key, v))
    else if (value === true) params.set(key, 'true')
    else if (value) params.set(key, value)
  })
  if (sort !== 'created_at') params.set('sort', sort)
  if (order !== 'desc') params.set('order', order)
  if (page > 1) params.set('page', String(page))
  return params
}

export default function IssuesPage() {
  useDocumentTitle('Issues')
  const [params, setParams] = useSearchParams()
  const filters = useMemo(() => readFilters(params), [params])
  const sort = params.get('sort') || 'created_at'
  const order = params.get('order') || 'desc'
  const page = Number(params.get('page') || 1)
  const urlQuery = params.get('q') || ''
  const [query, setQuery] = useState(urlQuery)
  const debouncedQuery = useDebounce(query.trim(), 350)
  const { projects, users } = useLookups()

  const update = (changes) => {
    const next = { filters, q: urlQuery, sort, order, page: 1, ...changes }
    setParams(writeParams(next), { replace: true })
  }

  // Keep the box in sync when the URL changes from elsewhere (e.g. global search).
  useEffect(() => setQuery(urlQuery), [urlQuery])
  useEffect(() => {
    if (debouncedQuery !== urlQuery) update({ q: debouncedQuery })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedQuery])

  const paramsKey = params.toString()
  const issues = useAsync(
    () =>
      issuesApi.list({
        q: urlQuery,
        ...filtersToParams(filters),
        sort_by: sort,
        sort_order: order,
        page,
        page_size: PAGE_SIZE,
      }),
    [paramsKey],
  )

  const onSort = (field) => {
    const nextOrder =
      sort === field
        ? order === 'asc'
          ? 'desc'
          : 'asc'
        : ['title', 'key', 'due_date', 'priority', 'severity', 'status'].includes(field)
          ? 'asc'
          : 'desc'
    update({ sort: field, order: nextOrder, page })
  }

  const data = issues.data
  return (
    <div>
      <PageHeader
        title="Issues"
        description={
          data
            ? `${data.total} issue${data.total === 1 ? '' : 's'} match your filters`
            : 'Search and filter every issue you can access.'
        }
        actions={
          <Button icon={Plus} to={filters.project ? `/issues/new?project=${filters.project}` : '/issues/new'}>
            New issue
          </Button>
        }
      />
      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by title, description or key (e.g. CP-12)"
            aria-label="Search issues"
            className="h-9 w-full rounded-lg border-0 bg-white pl-9 pr-3 text-sm shadow-sm ring-1 ring-inset ring-slate-300 focus:ring-2 focus:ring-brand-500 dark:bg-slate-900 dark:ring-slate-700"
          />
        </div>
        <div className="flex gap-2">
          <Select
            aria-label="Sort by"
            value={sort}
            onChange={(e) => update({ sort: e.target.value })}
            options={SORT_OPTIONS.map((o) => ({ ...o, label: `Sort: ${o.label}` }))}
            className="w-44"
          />
          <Select
            aria-label="Sort order"
            value={order}
            onChange={(e) => update({ order: e.target.value })}
            options={[
              { value: 'desc', label: 'Descending' },
              { value: 'asc', label: 'Ascending' },
            ]}
            className="w-36"
          />
        </div>
      </div>
      <div className="mb-4">
        <IssueFilters filters={filters} onChange={(next) => update({ filters: next })} projects={projects} users={users} />
      </div>
      <Card padded={false} className="overflow-hidden">
        {issues.error ? (
          <ErrorState message={errorMessage(issues.error)} onRetry={issues.reload} />
        ) : issues.loading && !data ? (
          <SkeletonRows rows={8} />
        ) : (
          <div className={issues.loading ? 'opacity-60 transition-opacity' : ''}>
            <IssueTable
              issues={data.items}
              sort={{ by: sort, order }}
              onSort={onSort}
              emptyAction={
                <Button icon={Plus} to="/issues/new" size="sm">
                  Create issue
                </Button>
              }
            />
          </div>
        )}
      </Card>
      {data && (
        <Pagination
          page={data.page}
          pages={data.pages}
          total={data.total}
          pageSize={data.page_size}
          onChange={(p) => update({ page: p })}
        />
      )}
    </div>
  )
}
