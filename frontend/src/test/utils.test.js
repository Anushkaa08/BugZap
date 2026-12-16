import { describe, expect, it } from 'vitest'

import { cleanParams, errorMessage } from '../services/api'
import { describeActivity } from '../utils/activity'
import { dueLabel, formatBytes, initials, parseDate, timeAgo } from '../utils/format'
import { columnForStatus, groupByColumn, targetStatusForDrop } from '../utils/kanban'

describe('kanban rules', () => {
  it('maps statuses to columns (reopened lives in Open)', () => {
    expect(columnForStatus('reopened')).toBe('open')
    expect(columnForStatus('in_review')).toBe('in_review')
  })

  it('allows only valid lifecycle moves', () => {
    expect(targetStatusForDrop('open', 'in_progress')).toBe('in_progress')
    expect(targetStatusForDrop('in_review', 'resolved')).toBe('resolved')
    expect(targetStatusForDrop('open', 'resolved')).toBeNull()
    expect(targetStatusForDrop('in_progress', 'closed')).toBeNull()
    expect(targetStatusForDrop('open', 'open')).toBeNull()
  })

  it('treats dropping a done issue on Open as a reopen', () => {
    expect(targetStatusForDrop('resolved', 'open')).toBe('reopened')
    expect(targetStatusForDrop('closed', 'open')).toBe('reopened')
    expect(targetStatusForDrop('in_progress', 'open')).toBe('open')
  })

  it('groups issues by column', () => {
    const groups = groupByColumn([{ status: 'open' }, { status: 'reopened' }, { status: 'closed' }])
    expect(groups.open).toHaveLength(2)
    expect(groups.closed).toHaveLength(1)
    expect(groups.in_review).toHaveLength(0)
  })
})

describe('format helpers', () => {
  it('parses naive API timestamps as UTC and plain dates as local', () => {
    expect(parseDate('2026-01-01T00:00:00').toISOString()).toBe('2026-01-01T00:00:00.000Z')
    expect(parseDate('2026-03-05').getDate()).toBe(5)
    expect(parseDate(null)).toBeNull()
  })

  it('describes due dates', () => {
    const now = new Date(2026, 5, 10)
    expect(dueLabel('2026-06-10', now)).toBe('Due today')
    expect(dueLabel('2026-06-11', now)).toBe('Due tomorrow')
    expect(dueLabel('2026-06-15', now)).toBe('Due in 5 days')
    expect(dueLabel('2026-06-08', now)).toBe('Overdue by 2 days')
  })

  it('formats relative time, initials and sizes', () => {
    const now = Date.parse('2026-06-10T12:00:00Z')
    expect(timeAgo('2026-06-10T11:59:50Z', now)).toBe('just now')
    expect(timeAgo('2026-06-10T09:00:00Z', now)).toBe('3h ago')
    expect(initials('Ada Lovelace King')).toBe('AK')
    expect(initials('')).toBe('?')
    expect(formatBytes(2048)).toBe('2.0 KB')
  })
})

describe('api helpers', () => {
  it('extracts readable error messages', () => {
    expect(errorMessage({ response: { status: 409, data: { detail: 'Key taken' } } })).toBe('Key taken')
    expect(errorMessage({ response: { status: 500, data: {} } })).toMatch(/server ran into a problem/)
    expect(errorMessage({ request: {} })).toMatch(/Cannot reach/)
  })

  it('serialises arrays as repeated params and drops empty values', () => {
    expect(cleanParams({ status: ['open', 'closed'], q: '', overdue: false, page: 2 }).toString()).toBe(
      'status=open&status=closed&page=2',
    )
  })

  it('describes activity entries', () => {
    expect(describeActivity({ action: 'status_changed', old_value: 'open', new_value: 'in_review' })).toBe(
      'changed status from Open to In Review',
    )
    expect(describeActivity({ action: 'assignee_changed', old_value: null, new_value: 'Dev One' })).toBe('assigned to Dev One')
  })
})
