import { render } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

import { AuthProvider } from '../context/AuthContext'
import { NotificationProvider } from '../context/NotificationContext'
import { ThemeProvider } from '../context/ThemeContext'
import { ToastProvider } from '../context/ToastContext'

export const USERS = {
  pm: { id: 2, full_name: 'Priya Sharma', email: 'pm@bugzap.dev', role: 'project_manager', is_active: true },
  dev: { id: 3, full_name: 'Rohan Verma', email: 'dev@bugzap.dev', role: 'developer', is_active: true },
}

/** Render with every app provider. Pass `user` to start signed in (authApi.me must be mocked). */
export function renderWithProviders(ui, { route = '/', path = '*', signedIn = false } = {}) {
  if (signedIn) localStorage.setItem('bz_access', 'test-token')
  return render(
    <MemoryRouter initialEntries={[route]}>
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
            <NotificationProvider>
              <Routes>
                <Route path={path} element={ui} />
                <Route path="/login" element={<p>Login screen</p>} />
                <Route path="/dashboard" element={<p>Dashboard screen</p>} />
              </Routes>
            </NotificationProvider>
          </AuthProvider>
        </ToastProvider>
      </ThemeProvider>
    </MemoryRouter>,
  )
}

export function makeIssue(overrides = {}) {
  return {
    id: 1,
    issue_key: 'CP-1',
    number: 1,
    title: 'Login fails with uppercase email',
    description: null,
    project_id: 1,
    project: { id: 1, name: 'Customer Portal', project_key: 'CP' },
    reporter_id: 2,
    reporter: USERS.pm,
    assignee_id: 3,
    assignee: USERS.dev,
    issue_type: 'bug',
    priority: 'high',
    severity: 'major',
    status: 'open',
    due_date: null,
    created_at: '2026-12-01T10:00:00Z',
    updated_at: '2026-12-02T10:00:00Z',
    comment_count: 2,
    is_overdue: false,
    ...overrides,
  }
}
