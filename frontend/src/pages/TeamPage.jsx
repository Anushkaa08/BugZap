import { Search, UserPlus, Users } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link } from 'react-router-dom'

import {
  Avatar,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Input,
  Modal,
  PageHeader,
  Pagination,
  RoleBadge,
  Select,
  SkeletonRows,
} from '../components/common'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { useAsync, useDebounce, useDocumentTitle } from '../hooks'
import { errorMessage } from '../services/api'
import { usersApi } from '../services/endpoints'
import { ROLES } from '../utils/constants'
import { formatDate } from '../utils/format'
import { PASSWORD_RULES } from '../utils/validation'

function CreateUserModal({ open, onClose, onCreated }) {
  const toast = useToast()
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ defaultValues: { full_name: '', email: '', role: 'developer', job_title: '', password: '' } })

  const submit = async (values) => {
    try {
      const user = await usersApi.create({ ...values, job_title: values.job_title.trim() || null })
      toast.success(`${user.full_name} added to the workspace`)
      reset()
      onCreated()
    } catch (error) {
      setError('root', { message: errorMessage(error) })
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Add a team member"
      description="Create an account and share the temporary password with them securely."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={handleSubmit(submit)} loading={isSubmitting}>
            Create user
          </Button>
        </>
      }
    >
      <form onSubmit={handleSubmit(submit)} className="grid gap-4 sm:grid-cols-2" noValidate>
        {errors.root && (
          <p role="alert" className="text-sm text-red-600 sm:col-span-2">
            {errors.root.message}
          </p>
        )}
        <Input
          label="Full name"
          required
          error={errors.full_name?.message}
          {...register('full_name', { required: 'Name is required' })}
        />
        <Input
          label="Email"
          type="email"
          required
          error={errors.email?.message}
          {...register('email', {
            required: 'Email is required',
            pattern: { value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, message: 'Invalid email' },
          })}
        />
        <Select label="Role" options={ROLES} {...register('role')} />
        <Input label="Job title" {...register('job_title')} />
        <Input
          label="Temporary password"
          type="password"
          required
          className="sm:col-span-2"
          error={errors.password?.message}
          {...register('password', PASSWORD_RULES)}
        />
        <button type="submit" className="hidden" aria-hidden tabIndex={-1} />
      </form>
    </Modal>
  )
}

export default function TeamPage() {
  useDocumentTitle('Team')
  const { user: me, hasRole } = useAuth()
  const toast = useToast()
  const isAdmin = hasRole('admin')
  const [search, setSearch] = useState('')
  const [role, setRole] = useState('')
  const [status, setStatus] = useState(isAdmin ? '' : 'true')
  const [page, setPage] = useState(1)
  const [creating, setCreating] = useState(false)
  const [toggling, setToggling] = useState(null)
  const [busy, setBusy] = useState(false)
  const q = useDebounce(search.trim(), 300)

  const users = useAsync(
    () => usersApi.list({ search: q, role, is_active: status === '' ? undefined : status, page, page_size: 15 }),
    [q, role, status, page],
  )

  const changeRole = async (user, newRole) => {
    try {
      await usersApi.update(user.id, { role: newRole })
      toast.success(`${user.full_name} is now ${ROLES.find((r) => r.value === newRole).label}`)
      users.reload({ silent: true })
    } catch (error) {
      toast.error(errorMessage(error))
    }
  }

  const toggleActive = async () => {
    setBusy(true)
    try {
      if (toggling.is_active) await usersApi.deactivate(toggling.id)
      else await usersApi.update(toggling.id, { is_active: true })
      toast.success(`${toggling.full_name} ${toggling.is_active ? 'deactivated' : 'reactivated'}`)
      setToggling(null)
      users.reload({ silent: true })
    } catch (error) {
      toast.error(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  const data = users.data
  return (
    <div>
      <PageHeader
        title="Team"
        description="Everyone in your BugZap workspace."
        actions={
          isAdmin && (
            <Button icon={UserPlus} onClick={() => setCreating(true)}>
              Add user
            </Button>
          )
        }
      />
      <div className="mb-4 flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setPage(1)
            }}
            placeholder="Search by name or email"
            aria-label="Search people"
            className="h-9 w-full rounded-lg border-0 bg-white pl-9 pr-3 text-sm shadow-sm ring-1 ring-inset ring-slate-300 focus:ring-2 focus:ring-brand-500 dark:bg-slate-900 dark:ring-slate-700"
          />
        </div>
        <Select
          aria-label="Filter by role"
          value={role}
          onChange={(e) => {
            setRole(e.target.value)
            setPage(1)
          }}
          options={ROLES}
          placeholder="All roles"
          className="sm:w-48"
        />
        {isAdmin && (
          <Select
            aria-label="Filter by account status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value)
              setPage(1)
            }}
            options={[
              { value: 'true', label: 'Active' },
              { value: 'false', label: 'Deactivated' },
            ]}
            placeholder="All accounts"
            className="sm:w-40"
          />
        )}
      </div>

      <Card padded={false} className="overflow-hidden">
        {users.error ? (
          <ErrorState message={errorMessage(users.error)} onRetry={users.reload} />
        ) : users.loading && !data ? (
          <SkeletonRows rows={6} />
        ) : data.items.length === 0 ? (
          <EmptyState icon={Users} title="No people found" description="Try a different search or filter." />
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 dark:divide-slate-800">
              <thead className="bg-slate-50/70 dark:bg-slate-900/60">
                <tr>
                  <th className="table-header">Name</th>
                  <th className="table-header">Role</th>
                  <th className="table-header hidden md:table-cell">Job title</th>
                  <th className="table-header hidden lg:table-cell">Joined</th>
                  {isAdmin && <th className="table-header text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white dark:divide-slate-800 dark:bg-slate-900">
                {data.items.map((u) => (
                  <tr key={u.id} className={u.is_active ? '' : 'opacity-60'}>
                    <td className="px-4 py-3">
                      <Link to={`/users/${u.id}`} className="flex items-center gap-3">
                        <Avatar user={u} />
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-medium text-slate-900 hover:underline dark:text-white">
                            {u.full_name} {u.id === me.id && <span className="text-xs font-normal text-slate-400">(you)</span>}
                          </span>
                          <span className="block truncate text-xs text-slate-500">{u.email}</span>
                        </span>
                      </Link>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      {isAdmin && u.id !== me.id ? (
                        <Select
                          aria-label={`Role for ${u.full_name}`}
                          value={u.role}
                          onChange={(e) => changeRole(u, e.target.value)}
                          options={ROLES}
                          className="w-44"
                        />
                      ) : (
                        <RoleBadge role={u.role} />
                      )}
                    </td>
                    <td className="hidden px-4 py-3 text-sm text-slate-600 dark:text-slate-400 md:table-cell">
                      {u.job_title || '—'}
                    </td>
                    <td className="hidden whitespace-nowrap px-4 py-3 text-sm text-slate-500 lg:table-cell">
                      {formatDate(u.created_at)}
                    </td>
                    {isAdmin && (
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        {u.id !== me.id && (
                          <Button size="sm" variant={u.is_active ? 'danger-ghost' : 'secondary'} onClick={() => setToggling(u)}>
                            {u.is_active ? 'Deactivate' : 'Reactivate'}
                          </Button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      {data && <Pagination page={data.page} pages={data.pages} total={data.total} pageSize={data.page_size} onChange={setPage} />}

      <CreateUserModal
        open={creating}
        onClose={() => setCreating(false)}
        onCreated={() => {
          setCreating(false)
          users.reload()
        }}
      />
      <ConfirmDialog
        open={Boolean(toggling)}
        onClose={() => setToggling(null)}
        onConfirm={toggleActive}
        loading={busy}
        danger={toggling?.is_active}
        title={toggling?.is_active ? 'Deactivate account?' : 'Reactivate account?'}
        confirmLabel={toggling?.is_active ? 'Deactivate' : 'Reactivate'}
        message={
          toggling?.is_active
            ? `${toggling?.full_name} will be signed out and can no longer log in. Their issues and history are kept.`
            : `${toggling?.full_name} will be able to sign in again.`
        }
      />
    </div>
  )
}
