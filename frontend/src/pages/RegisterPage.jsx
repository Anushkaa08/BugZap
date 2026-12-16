import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useNavigate } from 'react-router-dom'

import { Button, Input, Select } from '../components/common'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { useDocumentTitle } from '../hooks'
import { errorMessage } from '../services/api'
import { REGISTRATION_ROLES } from '../utils/constants'
import { PASSWORD_RULES } from '../utils/validation'
import AuthLayout from './AuthLayout'

export default function RegisterPage() {
  useDocumentTitle('Create account')
  const { register: signUp } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const [serverError, setServerError] = useState('')
  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm({ defaultValues: { full_name: '', email: '', password: '', confirm: '', role: 'developer' } })

  const onSubmit = async ({ confirm: _confirm, ...payload }) => {
    setServerError('')
    try {
      const user = await signUp({ ...payload, email: payload.email.trim(), full_name: payload.full_name.trim() })
      toast.success(
        user.role === 'admin'
          ? 'Welcome! As the first user you are the workspace administrator.'
          : `Welcome to BugZap, ${user.full_name.split(' ')[0]}!`,
      )
      navigate('/dashboard', { replace: true })
    } catch (error) {
      setServerError(errorMessage(error, 'Unable to create your account.'))
    }
  }

  return (
    <AuthLayout
      title="Create your account"
      subtitle="Start tracking bugs with your team."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" className="font-medium text-brand-600 hover:text-brand-700 dark:text-brand-400">
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        {serverError && (
          <div
            role="alert"
            className="rounded-lg bg-red-50 px-3 py-2.5 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300"
          >
            {serverError}
          </div>
        )}
        <Input
          label="Full name"
          autoComplete="name"
          placeholder="Ada Lovelace"
          error={errors.full_name?.message}
          {...register('full_name', {
            required: 'Full name is required',
            validate: (v) => v.trim().length >= 2 || 'Name must be at least 2 characters',
          })}
        />
        <Input
          label="Work email"
          type="email"
          autoComplete="email"
          placeholder="you@company.com"
          error={errors.email?.message}
          {...register('email', {
            required: 'Email is required',
            pattern: { value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, message: 'Enter a valid email address' },
          })}
        />
        <Select label="Role" options={REGISTRATION_ROLES} hint="Admins can change roles later." {...register('role')} />
        <Input
          label="Password"
          type="password"
          autoComplete="new-password"
          hint="At least 8 characters with a letter and a number."
          error={errors.password?.message}
          {...register('password', PASSWORD_RULES)}
        />
        <Input
          label="Confirm password"
          type="password"
          autoComplete="new-password"
          error={errors.confirm?.message}
          {...register('confirm', {
            required: 'Please confirm your password',
            validate: (v) => v === watch('password') || 'Passwords do not match',
          })}
        />
        <Button type="submit" className="w-full" size="lg" loading={isSubmitting}>
          Create account
        </Button>
      </form>
    </AuthLayout>
  )
}
