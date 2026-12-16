import { Monitor, Moon, Sun } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'

import { Button, Card, CardHeader, Input, PageHeader, Skeleton, Toggle } from '../components/common'
import { useAuth } from '../context/AuthContext'
import { useTheme } from '../context/ThemeContext'
import { useToast } from '../context/ToastContext'
import { useAsync, useDocumentTitle } from '../hooks'
import { errorMessage } from '../services/api'
import { authApi, settingsApi } from '../services/endpoints'
import { PASSWORD_RULES } from '../utils/validation'

function ProfileForm() {
  const { user, setUser } = useAuth()
  const toast = useToast()
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm({ defaultValues: { full_name: '', email: '', job_title: '', profile_image: '' } })

  useEffect(() => {
    if (user)
      reset({
        full_name: user.full_name,
        email: user.email,
        job_title: user.job_title ?? '',
        profile_image: user.profile_image ?? '',
      })
  }, [user, reset])

  const submit = async (values) => {
    try {
      const updated = await authApi.updateMe({
        full_name: values.full_name.trim(),
        email: values.email.trim(),
        job_title: values.job_title.trim() || null,
        profile_image: values.profile_image.trim() || null,
      })
      setUser(updated)
      toast.success('Profile saved')
    } catch (error) {
      toast.error(errorMessage(error))
    }
  }

  return (
    <Card>
      <CardHeader title="Profile" description="How you appear to your teammates." className="mb-5" />
      <form onSubmit={handleSubmit(submit)} className="grid gap-4 sm:grid-cols-2" noValidate>
        <Input
          label="Full name"
          error={errors.full_name?.message}
          {...register('full_name', { required: 'Name is required', minLength: { value: 2, message: 'Too short' } })}
        />
        <Input
          label="Email"
          type="email"
          error={errors.email?.message}
          {...register('email', {
            required: 'Email is required',
            pattern: { value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, message: 'Invalid email' },
          })}
        />
        <Input label="Job title" placeholder="e.g. Frontend Developer" {...register('job_title')} />
        <Input
          label="Profile image URL"
          placeholder="https://…"
          error={errors.profile_image?.message}
          {...register('profile_image', {
            validate: (v) => !v || /^https?:\/\//.test(v) || 'Must start with http:// or https://',
          })}
        />
        <div className="flex justify-end sm:col-span-2">
          <Button type="submit" loading={isSubmitting} disabled={!isDirty}>
            Save profile
          </Button>
        </div>
      </form>
    </Card>
  )
}

function PasswordForm() {
  const toast = useToast()
  const {
    register,
    handleSubmit,
    reset,
    watch,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ defaultValues: { current_password: '', new_password: '', confirm: '' } })

  const submit = async ({ current_password, new_password }) => {
    try {
      await authApi.changePassword({ current_password, new_password })
      reset()
      toast.success('Password changed. Other sessions were signed out.')
    } catch (error) {
      setError('current_password', { message: errorMessage(error) })
    }
  }

  return (
    <Card>
      <CardHeader title="Password" description="Use a strong password you don't use elsewhere." className="mb-5" />
      <form onSubmit={handleSubmit(submit)} className="grid gap-4 sm:grid-cols-3" noValidate>
        <Input
          label="Current password"
          type="password"
          autoComplete="current-password"
          error={errors.current_password?.message}
          {...register('current_password', { required: 'Required' })}
        />
        <Input
          label="New password"
          type="password"
          autoComplete="new-password"
          error={errors.new_password?.message}
          {...register('new_password', PASSWORD_RULES)}
        />
        <Input
          label="Confirm new password"
          type="password"
          autoComplete="new-password"
          error={errors.confirm?.message}
          {...register('confirm', { validate: (v) => v === watch('new_password') || 'Passwords do not match' })}
        />
        <div className="flex justify-end sm:col-span-3">
          <Button type="submit" loading={isSubmitting}>
            Change password
          </Button>
        </div>
      </form>
    </Card>
  )
}

const THEMES = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'System', icon: Monitor },
]

const PREFS = [
  ['notify_assignments', 'Issue assignments', 'When an issue is assigned to you'],
  ['notify_comments', 'Comments', 'When someone comments on an issue you reported or are assigned'],
  ['notify_status_changes', 'Status changes', 'When issues you are involved in change status'],
  ['notify_due_dates', 'Due date reminders', 'When your issues are due within two days or overdue'],
  ['notify_projects', 'Project invitations', 'When you are added to a project'],
]

function PreferencesCard() {
  const toast = useToast()
  const { theme, setTheme } = useTheme()
  const settings = useAsync(() => settingsApi.get(), [])
  const [saving, setSaving] = useState(null)

  const update = async (changes, key) => {
    const previous = settings.data
    settings.setData((s) => ({ ...s, ...changes }))
    setSaving(key)
    try {
      await settingsApi.update(changes)
    } catch (error) {
      settings.setData(previous)
      toast.error(errorMessage(error))
    } finally {
      setSaving(null)
    }
  }

  return (
    <>
      <Card>
        <CardHeader title="Appearance" description="Choose how BugZap looks on this device and your account." className="mb-5" />
        <div className="grid grid-cols-3 gap-3" role="radiogroup" aria-label="Theme">
          {THEMES.map(({ value, label, icon: Icon }) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={theme === value}
              onClick={() => {
                setTheme(value)
                update({ theme: value }, 'theme')
              }}
              className={`flex flex-col items-center gap-2 rounded-xl border-2 p-4 text-sm font-medium transition ${
                theme === value
                  ? 'border-brand-500 bg-brand-50 text-brand-700 dark:bg-brand-500/10 dark:text-brand-300'
                  : 'border-slate-200 text-slate-600 hover:border-slate-300 dark:border-slate-700 dark:text-slate-300'
              }`}
            >
              <Icon className="h-5 w-5" /> {label}
            </button>
          ))}
        </div>
      </Card>
      <Card>
        <CardHeader title="Notifications" description="Choose which in-app notifications you receive." className="mb-2" />
        {settings.loading ? (
          <div className="space-y-3 py-2">
            {PREFS.map(([key]) => (
              <Skeleton key={key} className="h-10 w-full" />
            ))}
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {PREFS.map(([key, label, description]) => (
              <Toggle
                key={key}
                label={label}
                description={description}
                checked={Boolean(settings.data?.[key])}
                disabled={saving === key}
                onChange={(value) => update({ [key]: value }, key)}
              />
            ))}
          </div>
        )}
      </Card>
    </>
  )
}

export default function SettingsPage() {
  useDocumentTitle('Settings')
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title="Settings" description="Manage your profile, security and preferences." />
      <ProfileForm />
      <PasswordForm />
      <PreferencesCard />
    </div>
  )
}
