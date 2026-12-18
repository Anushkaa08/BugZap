
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useForm } from 'react-hook-form'

import { Button, Input } from '../components/common'
import { errorMessage } from '../services/api'
import AuthLayout from './AuthLayout'

export default function ForgotPasswordPage() {
  const [message, setMessage] = useState('')
  const [serverError, setServerError] = useState('')

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ defaultValues: { email: '' } })

  const onSubmit = async ({ email }) => {
    setMessage('')
    setServerError('')

    try {
      // API integration will be added in the next step.
      const response = await fetch(
        `${import.meta.env.VITE_API_URL}/api/auth/forgot-password`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: email.trim() }),
        },
      )

      if (!response.ok) {
        const data = await response.json()
        throw new Error(data.detail || 'Unable to send reset link.')
      }

      setMessage('If an account exists, a password reset link has been sent to your email.')
    } catch (error) {
      setServerError(errorMessage(error, 'Unable to send reset link. Please try again.'))
    }
  }

  return (
    <AuthLayout
      title="Forgot password?"
      subtitle="Enter your registered email to receive a password reset link."
      footer={
        <Link
          to="/login"
          className="font-medium text-brand-600 hover:text-brand-700 dark:text-brand-400"
        >
          Back to sign in
        </Link>
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        {message && (
          <div role="status" className="rounded-lg bg-green-50 px-3 py-2.5 text-sm text-green-700">
            {message}
          </div>
        )}

        {serverError && (
          <div role="alert" className="rounded-lg bg-red-50 px-3 py-2.5 text-sm text-red-700">
            {serverError}
          </div>
        )}

        <Input
          label="Registered email"
          type="email"
          autoComplete="email"
          placeholder="you@company.com"
          error={errors.email?.message}
          {...register('email', {
            required: 'Email is required',
            pattern: {
              value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
              message: 'Enter a valid email address',
            },
          })}
        />

        <Button type="submit" className="w-full" size="lg" loading={isSubmitting}>
          Send reset link
        </Button>
      </form>
    </AuthLayout>
  )
}
