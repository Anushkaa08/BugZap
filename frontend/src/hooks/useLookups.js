import { projectsApi, usersApi } from '../services/endpoints'
import { useAsync } from './index'

/** Projects and people for filter dropdowns (max 100 each, which is the API page limit). */
export function useLookups({ includeArchived = true } = {}) {
  const projects = useAsync(
    () => projectsApi.list({ page_size: 100, include_archived: includeArchived, sort_by: 'name', sort_order: 'asc' }),
    [includeArchived],
  )
  const users = useAsync(() => usersApi.list({ page_size: 100 }), [])
  return {
    projects: projects.data?.items ?? [],
    users: users.data?.items ?? [],
    loading: projects.loading || users.loading,
  }
}
