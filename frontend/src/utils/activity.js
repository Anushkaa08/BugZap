import { PRIORITY_MAP, STATUS_MAP, labelFor } from './constants'

const valueLabel = (field, value) => {
  if (value == null || value === '') return 'none'
  if (field === 'status') return labelFor(STATUS_MAP, value)
  if (field === 'priority') return labelFor(PRIORITY_MAP, value)
  return String(value).replace(/_/g, ' ')
}

/** Turn an activity-log row into a short human sentence (without the actor's name). */
export function describeActivity(entry) {
  const { action, field, old_value: oldValue, new_value: newValue, description } = entry
  switch (action) {
    case 'issue_created':
      return `created ${description?.replace('Created ', '') || 'an issue'}`
    case 'issue_deleted':
      return `deleted ${description?.replace('Deleted ', '') || 'an issue'}`
    case 'status_changed':
      return `changed status from ${valueLabel('status', oldValue)} to ${valueLabel('status', newValue)}`
    case 'priority_changed':
      return `changed priority from ${valueLabel('priority', oldValue)} to ${valueLabel('priority', newValue)}`
    case 'assignee_changed':
      if (!newValue) return `unassigned ${oldValue || 'the issue'}`
      return oldValue ? `reassigned from ${oldValue} to ${newValue}` : `assigned to ${newValue}`
    case 'issue_updated':
      if (['description', 'steps_to_reproduce', 'expected_result', 'actual_result'].includes(field))
        return `updated the ${field.replace(/_/g, ' ')}`
      return `changed ${field?.replace(/_/g, ' ')} from ${valueLabel(field, oldValue)} to ${valueLabel(field, newValue)}`
    case 'comment_added':
      return 'added a comment'
    case 'comment_edited':
      return 'edited a comment'
    case 'comment_deleted':
      return 'deleted a comment'
    case 'attachment_added':
      return `attached ${newValue}`
    case 'attachment_removed':
      return `removed attachment ${oldValue}`
    case 'project_created':
      return `created project ${newValue}`
    case 'project_archived':
      return 'archived the project'
    case 'project_updated':
      return `changed project ${field?.replace(/_/g, ' ')} to ${valueLabel(field, newValue)}`
    case 'project_deleted':
      return `deleted project ${oldValue}`
    case 'member_added':
      return description ? description.charAt(0).toLowerCase() + description.slice(1) : `added ${newValue}`
    case 'member_removed':
      return `removed ${oldValue} from the project`
    case 'member_role_changed':
      return description ? description.charAt(0).toLowerCase() + description.slice(1) : 'changed a member role'
    default:
      return description || action.replace(/_/g, ' ')
  }
}

/** Link target for an activity row, if any. */
export function activityLink(entry) {
  if (entry.action === 'issue_deleted' || entry.action === 'project_deleted') return null
  if (entry.entity_type === 'issue') return `/issues/${entry.entity_id}`
  if (entry.entity_type === 'project') return `/projects/${entry.entity_id}`
  return null
}
