import { useEffect, useMemo } from 'react'
import { useForm } from 'react-hook-form'

import { useAsync } from '../../hooks'
import { projectsApi } from '../../services/endpoints'
import { ISSUE_TYPES, PRIORITIES, SEVERITIES } from '../../utils/constants'
import { Button, Input, Select, Textarea } from '../common'

const EMPTY = {
  project_id: '',
  title: '',
  description: '',
  issue_type: 'bug',
  priority: 'medium',
  severity: 'minor',
  assignee_id: '',
  environment: '',
  steps_to_reproduce: '',
  expected_result: '',
  actual_result: '',
  due_date: '',
}

const blankToNull = (v) => (typeof v === 'string' && v.trim() === '' ? null : typeof v === 'string' ? v.trim() : v)

/**
 * Shared create/edit form. Projects can only be chosen when creating; the assignee
 * list is loaded from the selected project's members.
 */
export default function IssueForm({ issue, projects = [], defaultProjectId, onSubmit, onCancel, submitLabel = 'Create issue' }) {
  const editing = Boolean(issue)
  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ defaultValues: EMPTY })

  useEffect(() => {
    if (issue) {
      reset({
        ...EMPTY,
        ...Object.fromEntries(Object.entries(issue).map(([k, v]) => [k, v ?? ''])),
        project_id: String(issue.project_id),
        assignee_id: issue.assignee_id ? String(issue.assignee_id) : '',
      })
    } else {
      reset({ ...EMPTY, project_id: defaultProjectId ? String(defaultProjectId) : '' })
    }
  }, [issue, defaultProjectId, reset])

  const projectId = watch('project_id')
  const issueType = watch('issue_type')
  const members = useAsync(() => (projectId ? projectsApi.get(projectId) : Promise.resolve(null)), [projectId])
  const assigneeOptions = useMemo(
    () => (members.data?.members || []).map((m) => ({ value: String(m.user.id), label: m.user.full_name })),
    [members.data],
  )

  // Drop an assignee that is not a member of a newly selected project.
  useEffect(() => {
    const current = watch('assignee_id')
    if (current && members.data && !assigneeOptions.some((o) => o.value === current)) setValue('assignee_id', '')
  }, [assigneeOptions, members.data, setValue, watch])

  const submit = async (values) => {
    const payload = {
      title: values.title.trim(),
      description: blankToNull(values.description),
      issue_type: values.issue_type,
      priority: values.priority,
      severity: values.severity,
      environment: blankToNull(values.environment),
      steps_to_reproduce: blankToNull(values.steps_to_reproduce),
      expected_result: blankToNull(values.expected_result),
      actual_result: blankToNull(values.actual_result),
      due_date: values.due_date || null,
      assignee_id: values.assignee_id ? Number(values.assignee_id) : null,
    }
    if (!editing) payload.project_id = Number(values.project_id)
    try {
      await onSubmit(payload)
    } catch (error) {
      const detail = error?.response?.data?.detail
      setError('root', { message: typeof detail === 'string' ? detail : 'Could not save the issue. Please try again.' })
    }
  }

  const activeProjects = projects.filter((p) => p.status !== 'archived')

  return (
    <form onSubmit={handleSubmit(submit)} className="space-y-6" noValidate>
      {errors.root && (
        <div role="alert" className="rounded-lg bg-red-50 px-3 py-2.5 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">
          {errors.root.message}
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Select
          label="Project"
          required
          disabled={editing}
          error={errors.project_id?.message}
          options={activeProjects.map((p) => ({ value: String(p.id), label: `${p.name} (${p.project_key})` }))}
          placeholder={activeProjects.length ? 'Select a project' : 'No projects available'}
          {...register('project_id', { required: 'Choose a project' })}
        />
        <Select label="Issue type" options={ISSUE_TYPES} {...register('issue_type')} />
        <Input
          label="Title"
          required
          placeholder="Short, specific summary of the problem"
          className="sm:col-span-2"
          error={errors.title?.message}
          {...register('title', {
            required: 'Title is required',
            validate: (v) => v.trim().length >= 3 || 'Use at least 3 characters',
            maxLength: { value: 200, message: 'Keep the title under 200 characters' },
          })}
        />
        <Textarea
          label="Description"
          rows={4}
          placeholder="Context, impact and any useful links"
          className="sm:col-span-2"
          {...register('description')}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Select label="Priority" options={PRIORITIES} {...register('priority')} />
        <Select label="Severity" options={SEVERITIES} {...register('severity')} />
        <Select
          label="Assignee"
          options={assigneeOptions}
          placeholder={!projectId ? 'Select a project first' : members.loading ? 'Loading…' : 'Unassigned'}
          disabled={!projectId}
          {...register('assignee_id')}
        />
        <Input label="Due date" type="date" {...register('due_date')} />
      </div>

      <fieldset className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
        <legend className="px-1 text-sm font-semibold text-slate-700 dark:text-slate-300">
          Reproduction details {issueType !== 'bug' && <span className="font-normal text-slate-400">(optional)</span>}
        </legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Environment"
            placeholder="e.g. Chrome 131 / Windows 11, staging"
            className="sm:col-span-2"
            {...register('environment')}
          />
          <Textarea
            label="Steps to reproduce"
            rows={4}
            placeholder={'1. Go to …\n2. Click …\n3. See error'}
            className="sm:col-span-2"
            {...register('steps_to_reproduce')}
          />
          <Textarea label="Expected result" rows={3} {...register('expected_result')} />
          <Textarea label="Actual result" rows={3} {...register('actual_result')} />
        </div>
      </fieldset>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        {onCancel && (
          <Button variant="secondary" onClick={onCancel} disabled={isSubmitting}>
            Cancel
          </Button>
        )}
        <Button type="submit" loading={isSubmitting}>
          {submitLabel}
        </Button>
      </div>
    </form>
  )
}
