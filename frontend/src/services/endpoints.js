import api, { cleanParams } from './api'

const data = (promise) => promise.then((res) => res.data)

export const authApi = {
  login: (credentials) => data(api.post('/auth/login', credentials)),
  register: (payload) => data(api.post('/auth/register', payload)),
  logout: (refresh_token) => data(api.post('/auth/logout', { refresh_token })),
  me: () => data(api.get('/auth/me')),
  updateMe: (payload) => data(api.put('/auth/me', payload)),
  changePassword: (payload) => data(api.post('/auth/change-password', payload)),
}

export const usersApi = {
  list: (params) => data(api.get('/users', { params: cleanParams(params) })),
  get: (id) => data(api.get(`/users/${id}`)),
  activity: (id) => data(api.get(`/users/${id}/activity`)),
  create: (payload) => data(api.post('/users', payload)),
  update: (id, payload) => data(api.put(`/users/${id}`, payload)),
  deactivate: (id) => data(api.delete(`/users/${id}`)),
}

export const projectsApi = {
  list: (params) => data(api.get('/projects', { params: cleanParams(params) })),
  get: (id) => data(api.get(`/projects/${id}`)),
  create: (payload) => data(api.post('/projects', payload)),
  update: (id, payload) => data(api.put(`/projects/${id}`, payload)),
  archive: (id) => data(api.post(`/projects/${id}/archive`)),
  unarchive: (id) => data(api.post(`/projects/${id}/unarchive`)),
  remove: (id, confirmKey) => data(api.delete(`/projects/${id}`, { params: { confirm_key: confirmKey } })),
  addMember: (id, payload) => data(api.post(`/projects/${id}/members`, payload)),
  updateMember: (id, userId, member_role) => data(api.patch(`/projects/${id}/members/${userId}`, { member_role })),
  removeMember: (id, userId) => data(api.delete(`/projects/${id}/members/${userId}`)),
  activity: (id) => data(api.get(`/projects/${id}/activity`)),
}

export const issuesApi = {
  list: (params) => data(api.get('/issues', { params: cleanParams(params) })),
  get: (id) => data(api.get(`/issues/${id}`)),
  create: (payload) => data(api.post('/issues', payload)),
  update: (id, payload) => data(api.put(`/issues/${id}`, payload)),
  remove: (id) => data(api.delete(`/issues/${id}`)),
  changeStatus: (id, status, resolution) => data(api.patch(`/issues/${id}/status`, { status, resolution })),
  changeAssignee: (id, assignee_id) => data(api.patch(`/issues/${id}/assignee`, { assignee_id })),
  history: (id) => data(api.get(`/issues/${id}/history`)),
  comments: (id) => data(api.get(`/issues/${id}/comments`)),
  addComment: (id, body) => data(api.post(`/issues/${id}/comments`, { body })),
  uploadAttachment: (id, file) => {
    const form = new FormData()
    form.append('file', file)
    return data(api.post(`/issues/${id}/attachments`, form))
  },
}

export const commentsApi = {
  update: (id, body) => data(api.put(`/comments/${id}`, { body })),
  remove: (id) => data(api.delete(`/comments/${id}`)),
}

export const attachmentsApi = {
  download: (id) => api.get(`/attachments/${id}/download`, { responseType: 'blob' }),
  remove: (id) => data(api.delete(`/attachments/${id}`)),
}

export const dashboardApi = {
  summary: (params) => data(api.get('/dashboard/summary', { params: cleanParams(params) })),
  issueStats: (params) => data(api.get('/dashboard/issue-statistics', { params: cleanParams(params) })),
  projectStats: () => data(api.get('/dashboard/project-statistics')),
  activity: (limit = 12) => data(api.get('/dashboard/activity', { params: { limit } })),
}

export const notificationsApi = {
  list: (params) => data(api.get('/notifications', { params: cleanParams(params) })),
  unreadCount: () => data(api.get('/notifications/unread-count')),
  markRead: (id) => data(api.patch(`/notifications/${id}/read`)),
  markAllRead: () => data(api.patch('/notifications/read-all')),
}

export const settingsApi = {
  get: () => data(api.get('/settings')),
  update: (payload) => data(api.put('/settings', payload)),
}
