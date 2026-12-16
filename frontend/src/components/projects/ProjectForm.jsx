import { useEffect } from 'react'
import { useForm } from 'react-hook-form'

import { PRIORITIES, PROJECT_STATUSES } from '../../utils/constants'
import { Button, Input, Modal, Select, Textarea } from '../common'

const EMPTY = { name: '', project_key: '', description: '', status: 'active', priority: 'medium', start_date: '', due_date: '' }

/** Create / edit project dialog. `onSubmit(payload)` should throw on API errors. */
export default function ProjectForm({ open, onClose, onSubmit, project }) {
  const editing = Boolean(project)
  const {
    register,
    handleSubmit,
    reset,
    watch,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ defaultValues: EMPTY })

  useEffect(() => {
    if (!open) return
    reset(
      project
        ? {
            ...EMPTY,
            ...project,
            description: project.description ?? '',
            start_date: project.start_date ?? '',
            due_date: project.due_date ?? '',
          }
        : EMPTY,
    )
  }, [open, project, reset])

  const submit = async (values) => {
    const payload = {
      name: values.name.trim(),
      description: values.description.trim() || null,
      status: values.status,
      priority: values.priority,
      start_date: values.start_date || null,
      due_date: values.due_date || null,
    }
    if (!editing && values.project_key.trim()) payload.project_key = values.project_key.trim().toUpperCase()
    try {
      await onSubmit(payload)
    } catch (error) {
      const detail = error?.response?.data?.detail
      if (error?.response?.data?.code === 'key_taken') setError('project_key', { message: detail })
      else setError('root', { message: typeof detail === 'string' ? detail : 'Could not save the project.' })
    }
  }

  const statuses = PROJECT_STATUSES.filter((s) => editing || s.value !== 'archived')

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editing ? 'Edit project' : 'Create project'}
      description={
        editing ? `Update details for ${project.project_key}.` : 'Projects group issues and the people working on them.'
      }
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button onClick={handleSubmit(submit)} loading={isSubmitting}>
            {editing ? 'Save changes' : 'Create project'}
          </Button>
        </>
      }
    >
      <form onSubmit={handleSubmit(submit)} className="grid gap-4 sm:grid-cols-2" noValidate>
        {errors.root && (
          <p
            role="alert"
            className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300 sm:col-span-2"
          >
            {errors.root.message}
          </p>
        )}
        <Input
          label="Project name"
          required
          placeholder="Customer Portal"
          error={errors.name?.message}
          className={editing ? 'sm:col-span-2' : ''}
          {...register('name', {
            required: 'Project name is required',
            validate: (v) => v.trim().length >= 2 || 'Use at least 2 characters',
            maxLength: { value: 120, message: 'Keep it under 120 characters' },
          })}
        />
        {!editing && (
          <Input
            label="Project key"
            placeholder="Auto-generated"
            hint="2–10 letters/digits, used in issue IDs (e.g. CP-12)."
            error={errors.project_key?.message}
            {...register('project_key', {
              validate: (v) => !v || /^[A-Za-z][A-Za-z0-9]{1,9}$/.test(v.trim()) || 'Start with a letter; 2–10 letters or digits',
            })}
          />
        )}
        <Textarea
          label="Description"
          rows={3}
          placeholder="What is this project about?"
          className="sm:col-span-2"
          {...register('description', { maxLength: { value: 5000, message: 'Too long' } })}
        />
        <Select label="Status" options={statuses} {...register('status')} />
        <Select label="Priority" options={PRIORITIES} {...register('priority')} />
        <Input label="Start date" type="date" {...register('start_date')} />
        <Input
          label="Due date"
          type="date"
          error={errors.due_date?.message}
          {...register('due_date', {
            validate: (v) => !v || !watch('start_date') || v >= watch('start_date') || 'Due date must be after the start date',
          })}
        />
        <button type="submit" className="hidden" aria-hidden tabIndex={-1} />
      </form>
    </Modal>
  )
}
