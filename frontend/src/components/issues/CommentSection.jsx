import { MessageSquare, Pencil, Trash2 } from 'lucide-react'
import { useState } from 'react'

import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { errorMessage } from '../../services/api'
import { commentsApi, issuesApi } from '../../services/endpoints'
import { formatDateTime, timeAgo } from '../../utils/format'
import { Avatar, Button, ConfirmDialog, EmptyState, Textarea } from '../common'

export default function CommentSection({ issueId, comments, onChange, readOnly, canModerate }) {
  const { user } = useAuth()
  const toast = useToast()
  const [body, setBody] = useState('')
  const [posting, setPosting] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [editBody, setEditBody] = useState('')
  const [deleting, setDeleting] = useState(null)
  const [busy, setBusy] = useState(false)

  const post = async (e) => {
    e.preventDefault()
    if (!body.trim()) return
    setPosting(true)
    try {
      await issuesApi.addComment(issueId, body.trim())
      setBody('')
      onChange()
    } catch (error) {
      toast.error(errorMessage(error))
    } finally {
      setPosting(false)
    }
  }

  const saveEdit = async (id) => {
    if (!editBody.trim()) return
    setBusy(true)
    try {
      await commentsApi.update(id, editBody.trim())
      setEditingId(null)
      onChange()
    } catch (error) {
      toast.error(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    setBusy(true)
    try {
      await commentsApi.remove(deleting.id)
      setDeleting(null)
      toast.success('Comment deleted')
      onChange()
    } catch (error) {
      toast.error(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      {comments.length === 0 ? (
        <EmptyState
          icon={MessageSquare}
          title="No comments yet"
          description="Start the discussion about this issue."
          className="py-6"
        />
      ) : (
        <ul className="space-y-5">
          {comments.map((c) => {
            const mine = c.author.id === user?.id
            return (
              <li key={c.id} id={`comment-${c.id}`} className="flex gap-3">
                <Avatar user={c.author} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 text-sm">
                    <span className="font-medium text-slate-900 dark:text-white">{c.author.full_name}</span>
                    <time className="text-xs text-slate-400" title={formatDateTime(c.created_at)} dateTime={c.created_at}>
                      {timeAgo(c.created_at)}
                    </time>
                    {c.is_edited && (
                      <span className="text-xs text-slate-400" title={`Edited ${formatDateTime(c.edited_at)}`}>
                        (edited)
                      </span>
                    )}
                    {!readOnly && (mine || canModerate) && editingId !== c.id && (
                      <span className="ml-auto flex gap-1">
                        {mine && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(c.id)
                              setEditBody(c.body)
                            }}
                            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
                            aria-label="Edit comment"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setDeleting(c)}
                          className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10"
                          aria-label="Delete comment"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </span>
                    )}
                  </div>
                  {editingId === c.id ? (
                    <div className="mt-2 space-y-2">
                      <Textarea
                        value={editBody}
                        onChange={(e) => setEditBody(e.target.value)}
                        rows={3}
                        aria-label="Edit comment"
                      />
                      <div className="flex gap-2">
                        <Button size="sm" onClick={() => saveEdit(c.id)} loading={busy} disabled={!editBody.trim()}>
                          Save
                        </Button>
                        <Button size="sm" variant="secondary" onClick={() => setEditingId(null)}>
                          Cancel
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-1 rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-800/60">
                      <p className="prose-text">{c.body}</p>
                    </div>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}

      {!readOnly && (
        <form onSubmit={post} className="mt-6 flex gap-3">
          <Avatar user={user} />
          <div className="flex-1 space-y-2">
            <Textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) post(e)
              }}
              rows={3}
              placeholder="Add a comment… (Ctrl+Enter to post)"
              aria-label="New comment"
              maxLength={10000}
            />
            <div className="flex justify-end">
              <Button type="submit" size="sm" loading={posting} disabled={!body.trim()}>
                Comment
              </Button>
            </div>
          </div>
        </form>
      )}

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={remove}
        loading={busy}
        danger
        title="Delete comment?"
        confirmLabel="Delete"
        message="This comment will be removed permanently. The deletion is recorded in the issue history."
      />
    </div>
  )
}
