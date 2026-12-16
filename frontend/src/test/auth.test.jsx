import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { authApi } from '../services/endpoints'
import LoginPage from '../pages/LoginPage'
import RegisterPage from '../pages/RegisterPage'
import { ProtectedRoute } from '../routes/guards'
import { apiError } from './mockApi'
import { USERS, renderWithProviders } from './utils'

vi.mock('../services/endpoints', async () => (await import('./mockApi')).endpointMocks())

const session = (user) => ({ access_token: 'a', refresh_token: 'r', token_type: 'bearer', expires_in: 1800, user })

describe('LoginPage', () => {
  it('validates required fields and email format', async () => {
    renderWithProviders(<LoginPage />)
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByText('Email is required')).toBeInTheDocument()
    expect(screen.getByText('Password is required')).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('Email'), 'not-an-email')
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByText('Enter a valid email address')).toBeInTheDocument()
    expect(authApi.login).not.toHaveBeenCalled()
  })

  it('signs in, stores tokens and redirects to the dashboard', async () => {
    authApi.login.mockResolvedValue(session(USERS.pm))
    renderWithProviders(<LoginPage />)
    await userEvent.type(screen.getByLabelText('Email'), 'pm@bugzap.dev')
    await userEvent.type(screen.getByLabelText('Password'), 'BugZap@123')
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByText('Dashboard screen')).toBeInTheDocument()
    expect(authApi.login).toHaveBeenCalledWith({ email: 'pm@bugzap.dev', password: 'BugZap@123' })
    expect(localStorage.getItem('bz_access')).toBe('a')
  })

  it('shows the API error message on failure', async () => {
    authApi.login.mockRejectedValue(apiError(401, 'Incorrect email or password.'))
    renderWithProviders(<LoginPage />)
    await userEvent.type(screen.getByLabelText('Email'), 'pm@bugzap.dev')
    await userEvent.type(screen.getByLabelText('Password'), 'wrong')
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Incorrect email or password.')
  })
})

describe('RegisterPage', () => {
  it('enforces password rules and matching confirmation', async () => {
    renderWithProviders(<RegisterPage />)
    await userEvent.type(screen.getByLabelText('Full name'), 'Ada Lovelace')
    await userEvent.type(screen.getByLabelText('Work email'), 'ada@example.com')
    await userEvent.type(screen.getByLabelText('Password'), 'letters')
    await userEvent.type(screen.getByLabelText('Confirm password'), 'different')
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }))
    expect(await screen.findByText('Use at least 8 characters')).toBeInTheDocument()
    expect(screen.getByText('Passwords do not match')).toBeInTheDocument()
    expect(authApi.register).not.toHaveBeenCalled()
  })

  it('registers with the chosen role', async () => {
    authApi.register.mockResolvedValue(session({ ...USERS.dev, role: 'qa_tester' }))
    renderWithProviders(<RegisterPage />)
    await userEvent.type(screen.getByLabelText('Full name'), ' Meera Nair ')
    await userEvent.type(screen.getByLabelText('Work email'), 'meera@example.com')
    await userEvent.selectOptions(screen.getByLabelText('Role'), 'qa_tester')
    await userEvent.type(screen.getByLabelText('Password'), 'Passw0rd1')
    await userEvent.type(screen.getByLabelText('Confirm password'), 'Passw0rd1')
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }))
    await waitFor(() =>
      expect(authApi.register).toHaveBeenCalledWith({
        full_name: 'Meera Nair',
        email: 'meera@example.com',
        password: 'Passw0rd1',
        role: 'qa_tester',
      }),
    )
    expect(await screen.findByText('Dashboard screen')).toBeInTheDocument()
  })

  it('does not offer the admin role', () => {
    renderWithProviders(<RegisterPage />)
    expect(screen.queryByRole('option', { name: 'Admin' })).not.toBeInTheDocument()
  })
})

describe('ProtectedRoute', () => {
  it('redirects anonymous visitors to login', async () => {
    renderWithProviders(<ProtectedRoute />)
    expect(await screen.findByText('Login screen')).toBeInTheDocument()
  })

  it('restores a saved session and renders the page', async () => {
    authApi.me.mockResolvedValue(USERS.pm)
    renderWithProviders(<ProtectedRoute />, { signedIn: true })
    await waitFor(() => expect(authApi.me).toHaveBeenCalled())
    expect(screen.queryByText('Login screen')).not.toBeInTheDocument()
  })

  it('clears an invalid token and redirects', async () => {
    authApi.me.mockRejectedValue(apiError(401, 'expired'))
    renderWithProviders(<ProtectedRoute />, { signedIn: true })
    expect(await screen.findByText('Login screen')).toBeInTheDocument()
    expect(localStorage.getItem('bz_access')).toBeNull()
  })

  it('blocks users without the required role', async () => {
    authApi.me.mockResolvedValue(USERS.dev)
    renderWithProviders(<ProtectedRoute roles={['admin']} />, { signedIn: true })
    expect(await screen.findByText('Dashboard screen')).toBeInTheDocument()
  })
})
