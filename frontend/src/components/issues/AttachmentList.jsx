import { Download, FileText, Paperclip, Trash2, Upload } from 'lucide-react'
import { useRef, useState } from 'react'

import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { errorMessage } from '../../services/api'
import { attachmentsApi, issuesApi } from '../../services/endpoints'
import { formatBytes, timeAgo } from '../../utils/format'
import { Button, ConfirmDialog } from '../common'

export const MAX_UPLOAD_MB = 5
export const ACCEPTED = '.png,.jpg,.jpeg,.gif,.webp,.pdf,.txt,.log,.csv,.json,.zip'

export default function AttachmentList({ issueId, attachments, onChange, readOnly, canModerate }) {
  const { user } = useAuth()
  const toast = useToast()
  const input = useRef(null)
  const [uploading, setUploading] = useState(false)
  const [deleting, setDeleting] = useState(null)
  const [busy, setBusy] = useState(false)

  const upload = async (file) => {
    if (!file) return
    if (file.size > MAX_UPLOAD_MB * 1024 * 1024) {
      toast.error(`${file.name} is larger than ${MAX_UPLOAD_MB} MB.`)
      return
    }
    setUploading(true)
    try {
      await issuesApi.uploadAttachment(issueId, file)
      toast.success(`${file.name} attached`)
      onChange()
    } catch (error) {
      toast.error(errorMessage(error, 'Upload failed.'))
    } finally {
      setUploading(false)
      if (input.current) input.current.value = ''
    }
  }

  const download = async (attachment) => {
    try {
      const res = await attachmentsApi.download(attachment.id)
      const url = URL.createObjectURL(res.data)
      const a = document.createElement('a')
      a.href = url
      a.download = attachment.original_filename
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (error) {
      toast.error(errorMessage(error, 'Download failed.'))
    }
  }

  const remove = async () => {
    setBusy(true)
    try {
      await attachmentsApi.remove(deleting.id)
      setDeleting(null)
      onChange()
    } catch (error) {
      toast.error(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      {attachments.length === 0 ? (
        <p className="text-sm text-slate-500 dark:text-slate-400">No attachments.</p>
      ) : (
        <ul className="space-y-2">
          {attachments.map((a) => (
            <li key={a.id} className="flex items-center gap-3 rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-700">
              <FileText className="h-4 w-4 shrink-0 text-slate-400" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-slate-800 dark:text-slate-200" title={a.original_filename}>
                  {a.original_filename}
                </p>
                <p className="text-xs text-slate-500">
                  {formatBytes(a.size_bytes)} · {a.uploaded_by?.full_name ?? 'Unknown'} · {timeAgo(a.created_at)}
                </p>
              </div>
              <Button variant="ghost" size="icon" onClick={() => download(a)} aria-label={`Download ${a.original_filename}`}>
                <Download className="h-4 w-4" />
              </Button>
              {!readOnly && (a.uploaded_by?.id === user?.id || canModerate) && (
                <Button
                  variant="danger-ghost"
                  size="icon"
                  onClick={() => setDeleting(a)}
                  aria-label={`Delete ${a.original_filename}`}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {!readOnly && (
        <>
          <input
            ref={input}
            type="file"
            accept={ACCEPTED}
            className="hidden"
            onChange={(e) => upload(e.target.files?.[0])}
            data-testid="attachment-input"
          />
          <Button
            variant="secondary"
            size="sm"
            icon={uploading ? undefined : Upload}
            loading={uploading}
            className="mt-3"
            onClick={() => input.current?.click()}
          >
            Attach file
          </Button>
          <p className="mt-1.5 flex items-center gap-1 text-xs text-slate-400">
            <Paperclip className="h-3 w-3" /> Images, PDF, text, logs, CSV, JSON or ZIP · max {MAX_UPLOAD_MB} MB
          </p>
        </>
      )}
      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={remove}
        loading={busy}
        danger
        title="Delete attachment?"
        confirmLabel="Delete"
        message={`${deleting?.original_filename} will be removed permanently.`}
      />
    </div>
  )
}
