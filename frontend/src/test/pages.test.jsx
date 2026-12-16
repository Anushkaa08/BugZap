import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import IssueTable from '../components/issues/IssueTable'
import CreateIssuePage from '../pages/CreateIssuePage'
import DashboardPage from '../pages/DashboardPage'
import IssueDetailsPage from '../pages/IssueDetailsPage'
import ProjectsPage from '../pages/ProjectsPage'
import { authApi, dashboardApi, issuesApi, projectsApi } from '../services/endpoints'
import { apiError } from './mockApi'
import { USERS, makeIssue, renderWithProviders } from './utils'

vi.mock('../services/endpoints', async () => (await import('./mockApi')).endpointMocks())

const SUMMARY = {
  total_projects: 3,
  total_issues: 28,
  open_issues: 21,
  resolved_issues: 7,
  critical_issues: 2,
  overdue_issues: 5,
  my_assigned_issues: 4,
}
const STATS = {
  by_status: [{ key: 'open', label: 'Open', count: 3 }],
  by_priority: [{ key: 'high', label: 'High', count: 3 }],
  by_type: [],
  by_assignee: [],
  over_time: [{ date: '2026-12-15', created: 1, resolved: 0 }],
  days: 30,
}
const PROJECT = {
  id: 1,
  name: 'Customer Portal',
  project_key: 'CP',
  description: 'Self-service portal',
  owner_id: 2,
  owner: USERS.pm,
  status: 'active',
  priority: 'high',
  start_date: null,
  due_date: null,
  created_at: '2026-11-01T00:00:00Z',
  updated_at: '2026-11-01T00:00:00Z',
  member_count: 2,
  progress: { total_issues: 4, done_issues: 1, open_issues: 3, percent_complete: 25 },
  my_role: 'owner',
  can_manage: true,
  members: [
    { id: 1, user: USERS.pm, member_role: 'manager', joined_at: '2026-11-01T00:00:00Z' },
    { id: 2, user: USERS.dev, member_role: 'member', joined_at: '2026-11-01T00:00:00Z' },
  ],
}
const page = (items) => ({ items, total: items.length, page: 1, page_size: 20, pages: 1 })

function signIn(user = USERS.pm) {
  authApi.me.mockResolvedValue(user)
}

describe('DashboardPage', () => {
  it('renders statistics returned by the API', async () => {
    signIn()
    dashboardApi.summary.mockResolvedValue(SUMMARY)
    dashboardApi.issueStats.mockResolvedValue(STATS)
    dashboardApi.projectStats.mockResolvedValue({ projects: [] })
    dashboardApi.activity.mockResolvedValue([])
    renderWithProviders(<DashboardPage />, { signedIn: true })
    expect(await screen.findByLabelText('Total issues: 28')).toBeInTheDocument()
    expect(screen.getByLabelText('Overdue: 5')).toBeInTheDocument()
    expect(screen.getByLabelText('Assigned to me: 4')).toBeInTheDocument()
    expect(screen.getByText('Create a project to track its progress.')).toBeInTheDocument() // empty chart state
  })

  it('shows an error state with retry when the API fails', async () => {
    signIn()
    dashboardApi.summary.mockRejectedValueOnce(apiError(500, 'boom')).mockResolvedValue(SUMMARY)
    dashboardApi.issueStats.mockResolvedValue(STATS)
    dashboardApi.projectStats.mockResolvedValue({ projects: [] })
    dashboardApi.activity.mockResolvedValue([])
    renderWithProviders(<DashboardPage />, { signedIn: true })
    expect(await screen.findByText('Could not load data')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByLabelText('Total issues: 28')).toBeInTheDocument()
  })
})

describe('ProjectsPage', () => {
  it('lists projects with progress and links to details', async () => {
    signIn()
    projectsApi.list.mockResolvedValue(page([PROJECT]))
    renderWithProviders(<ProjectsPage />, { signedIn: true })
    const card = await screen.findByRole('link', { name: /Customer Portal/ })
    expect(card).toHaveAttribute('href', '/projects/1')
    expect(within(card).getByText('25%')).toBeInTheDocument()
  })

  it('shows an empty state and lets managers create a project', async () => {
    signIn()
    projectsApi.list.mockResolvedValue(page([]))
    projectsApi.create.mockResolvedValue({ ...PROJECT, id: 9, name: 'New App' })
    renderWithProviders(<ProjectsPage />, { signedIn: true })
    expect(await screen.findByText('No projects yet')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'New project' }))
    const dialog = screen.getByRole('dialog')
    await userEvent.type(within(dialog).getByLabelText(/Project name/), 'New App')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Create project' }))
    await waitFor(() =>
      expect(projectsApi.create).toHaveBeenCalledWith(expect.objectContaining({ name: 'New App', status: 'active' })),
    )
  })

  it('hides project creation from developers', async () => {
    signIn(USERS.dev)
    projectsApi.list.mockResolvedValue(page([]))
    renderWithProviders(<ProjectsPage />, { signedIn: true })
    expect(await screen.findByText('Ask a project manager to add you to a project.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'New project' })).not.toBeInTheDocument()
  })
})

describe('CreateIssuePage', () => {
  it('validates and submits a new issue', async () => {
    signIn()
    projectsApi.list.mockResolvedValue(page([PROJECT]))
    projectsApi.get.mockResolvedValue(PROJECT)
    issuesApi.create.mockResolvedValue(makeIssue({ id: 42, issue_key: 'CP-42' }))
    renderWithProviders(<CreateIssuePage />, { signedIn: true, route: '/issues/new?project=1' })
    await screen.findByText('Reproduction details')
    await userEvent.click(screen.getByRole('button', { name: 'Create issue' }))
    expect(await screen.findByText('Title is required')).toBeInTheDocument()

    await userEvent.type(screen.getByLabelText(/Title/), 'Checkout crashes')
    await userEvent.selectOptions(screen.getByLabelText('Priority'), 'critical')
    await waitFor(() => expect(screen.getByRole('option', { name: 'Rohan Verma' })).toBeInTheDocument())
    await userEvent.selectOptions(screen.getByLabelText('Assignee'), '3')
    await userEvent.type(screen.getByLabelText('Steps to reproduce'), '1. Pay')
    await userEvent.click(screen.getByRole('button', { name: 'Create issue' }))
    await waitFor(() =>
      expect(issuesApi.create).toHaveBeenCalledWith(
        expect.objectContaining({
          project_id: 1,
          title: 'Checkout crashes',
          priority: 'critical',
          assignee_id: 3,
          steps_to_reproduce: '1. Pay',
          description: null,
        }),
      ),
    )
  })

  it('shows a server error from the API', async () => {
    signIn()
    projectsApi.list.mockResolvedValue(page([PROJECT]))
    projectsApi.get.mockResolvedValue(PROJECT)
    issuesApi.create.mockRejectedValue(apiError(422, 'Assignee must be a member of the project.'))
    renderWithProviders(<CreateIssuePage />, { signedIn: true, route: '/issues/new?project=1' })
    await screen.findByText('Reproduction details')
    await userEvent.type(screen.getByLabelText(/Title/), 'Broken thing')
    await userEvent.click(screen.getByRole('button', { name: 'Create issue' }))
    expect(await screen.findByText('Assignee must be a member of the project.')).toBeInTheDocument()
  })
})

describe('IssueDetailsPage', () => {
  it('changes status through the allowed transitions', async () => {
    signIn(USERS.dev)
    const issue = { ...makeIssue(), attachments: [], allowed_transitions: ['in_progress'], can_edit: true, can_delete: false }
    issuesApi.get.mockResolvedValue(issue)
    issuesApi.comments.mockResolvedValue([])
    issuesApi.history.mockResolvedValue([])
    projectsApi.get.mockResolvedValue(PROJECT)
    issuesApi.changeStatus.mockResolvedValue({ ...issue, status: 'in_progress', allowed_transitions: ['open', 'in_review'] })
    renderWithProviders(<IssueDetailsPage />, { signedIn: true, route: '/issues/1', path: '/issues/:issueId' })
    await userEvent.click(await screen.findByRole('button', { name: 'Start progress' }))
    await waitFor(() => expect(issuesApi.changeStatus).toHaveBeenCalledWith(1, 'in_progress', undefined))
    expect(await screen.findByRole('button', { name: 'Send for review' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Delete/ })).not.toBeInTheDocument()
  })

  it('reports permission errors from the API', async () => {
    signIn(USERS.dev)
    const issue = {
      ...makeIssue({ status: 'in_review' }),
      attachments: [],
      allowed_transitions: ['in_progress', 'resolved'],
      can_edit: true,
      can_delete: false,
    }
    issuesApi.get.mockResolvedValue(issue)
    issuesApi.comments.mockResolvedValue([])
    issuesApi.history.mockResolvedValue([])
    projectsApi.get.mockResolvedValue(PROJECT)
    issuesApi.changeStatus.mockRejectedValue(
      apiError(403, 'Only QA testers, project managers or admins can mark issues as Resolved.'),
    )
    renderWithProviders(<IssueDetailsPage />, { signedIn: true, route: '/issues/1', path: '/issues/:issueId' })
    await userEvent.click(await screen.findByRole('button', { name: 'Resolve' }))
    await userEvent.click(screen.getByRole('button', { name: 'Mark resolved' }))
    expect(await screen.findByText(/Only QA testers/)).toBeInTheDocument()
  })
})

describe('IssueTable', () => {
  it('renders issues and sortable headers', async () => {
    const onSort = vi.fn()
    renderWithProviders(
      <IssueTable
        issues={[makeIssue(), makeIssue({ id: 2, issue_key: 'CP-2', title: 'Second', assignee: null })]}
        sort={{ by: 'created_at', order: 'desc' }}
        onSort={onSort}
      />,
    )
    expect(screen.getByText('Login fails with uppercase email')).toBeInTheDocument()
    expect(screen.getByText('Unassigned')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /Priority/ }))
    expect(onSort).toHaveBeenCalledWith('priority')
  })

  it('shows an empty state', () => {
    renderWithProviders(<IssueTable issues={[]} />)
    expect(screen.getByText('No issues found')).toBeInTheDocument()
  })
})
