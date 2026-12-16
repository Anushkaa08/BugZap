import { vi } from 'vitest'

/** Factory for vi.mock('../services/endpoints'): every endpoint is a vi.fn(). */
export function endpointMocks() {
  const fn = () => vi.fn()
  return {
    authApi: { login: fn(), register: fn(), logout: fn(), me: fn(), updateMe: fn(), changePassword: fn() },
    usersApi: { list: fn(), get: fn(), activity: fn(), create: fn(), update: fn(), deactivate: fn() },
    projectsApi: {
      list: fn(),
      get: fn(),
      create: fn(),
      update: fn(),
      archive: fn(),
      unarchive: fn(),
      remove: fn(),
      addMember: fn(),
      updateMember: fn(),
      removeMember: fn(),
      activity: fn(),
    },
    issuesApi: {
      list: fn(),
      get: fn(),
      create: fn(),
      update: fn(),
      remove: fn(),
      changeStatus: fn(),
      changeAssignee: fn(),
      history: fn(),
      comments: fn(),
      addComment: fn(),
      uploadAttachment: fn(),
    },
    commentsApi: { update: fn(), remove: fn() },
    attachmentsApi: { download: fn(), remove: fn() },
    dashboardApi: { summary: fn(), issueStats: fn(), projectStats: fn(), activity: fn() },
    notificationsApi: { list: fn(), unreadCount: vi.fn().mockResolvedValue({ unread: 0 }), markRead: fn(), markAllRead: fn() },
    settingsApi: { get: vi.fn().mockResolvedValue({ theme: 'light' }), update: vi.fn().mockResolvedValue({}) },
  }
}

export const apiError = (status, detail, code) =>
  Object.assign(new Error(detail), { response: { status, data: { detail, code } } })
