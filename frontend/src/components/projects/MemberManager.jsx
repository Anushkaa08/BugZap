import { Crown, Trash2, UserPlus, Users } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'

import { useToast } from '../../context/ToastContext'
import { useAsync } from '../../hooks'
import { errorMessage } from '../../services/api'
import { projectsApi, usersApi } from '../../services/endpoints'
import { Avatar, Button, ConfirmDialog, EmptyState, Modal, RoleBadge, Select } from '../common'

const MEMBER_ROLES = [
  { value: 'member', label: 'Member' },
  { value: 'manager', label: 'Manager' },
]

export default function MemberManager({ project, onChanged }) {
  const toast = useToast()
  const [adding, setAdding] = useState(false)
  const [selected, setSelected] = useState('')
  const [memberRole, setMemberRole] = useState('member')
  const [busy, setBusy] = useState(false)
  const [removing, setRemoving] = useState(null)
  const canManage = project.can_manage && project.status !== 'archived'

  const users = useAsync(() => (adding ? usersApi.list({ page_size: 100 }) : Promise.resolve(null)), [adding])
  const candidates = useMemo(() => {
    const memberIds = new Set(project.members.map((m) => m.user.id))
    return (users.data?.items || [])
      .filter((u) => !memberIds.has(u.id))
      .map((u) => ({ value: String(u.id), label: `${u.full_name} (${u.email})` }))
  }, [users.data, project.members])

  const add = async () => {
    if (!selected) return
    setBusy(true)
    try {
      await projectsApi.addMember(project.id, { user_id: Number(selected), member_role: memberRole })
      toast.success('Member added')
      setAdding(false)
      setSelected('')
      setMemberRole('member')
      onChanged()
    } catch (error) {
      toast.error(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  const changeRole = async (member, role) => {
    try {
      await projectsApi.updateMember(project.id, member.user.id, role)
      toast.success(`${member.user.full_name} is now a ${role}`)
      onChanged()
    } catch (error) {
      toast.error(errorMessage(error))
    }
  }

  const remove = async () => {
    setBusy(true)
    try {
      await projectsApi.removeMember(project.id, removing.user.id)
      toast.success(`${removing.user.full_name} removed from the project`)
      setRemoving(null)
      onChanged()
    } catch (error) {
      toast.error(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <p className="text-sm text-slate-500 dark:text-slate-400">{project.members.length} people on this project</p>
        {canManage && (
          <Button size="sm" icon={UserPlus} onClick={() => setAdding(true)}>
            Add member
          </Button>
        )}
      </div>
      {project.members.length === 0 ? (
        <EmptyState icon={Users} title="No members yet" />
      ) : (
        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
          {project.members.map((member) => {
            const isOwner = member.user.id === project.owner_id
            return (
              <li key={member.id} className="flex flex-wrap items-center gap-3 py-3">
                <Avatar user={member.user} />
                <div className="min-w-0 flex-1">
                  <Link
                    to={`/users/${member.user.id}`}
                    className="flex items-center gap-1.5 text-sm font-medium text-slate-900 hover:underline dark:text-white"
                  >
                    {member.user.full_name}
                    {isOwner && <Crown className="h-3.5 w-3.5 text-amber-500" aria-label="Project owner" />}
                  </Link>
                  <p className="truncate text-xs text-slate-500">{member.user.email}</p>
                </div>
                <RoleBadge role={member.user.role} />
                {canManage && !isOwner ? (
                  <>
                    <Select
                      aria-label={`Project role for ${member.user.full_name}`}
                      value={member.member_role}
                      onChange={(e) => changeRole(member, e.target.value)}
                      options={MEMBER_ROLES}
                      className="w-32"
                    />
                    <Button
                      variant="danger-ghost"
                      size="icon"
                      onClick={() => setRemoving(member)}
                      aria-label={`Remove ${member.user.full_name}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </>
                ) : (
                  <span className="w-32 text-right text-xs font-medium capitalize text-slate-500">
                    {isOwner ? 'Owner' : member.member_role}
                  </span>
                )}
              </li>
            )
          })}
        </ul>
      )}

      <Modal
        open={adding}
        onClose={() => setAdding(false)}
        title="Add team member"
        description={`Give someone access to ${project.name}.`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setAdding(false)}>
              Cancel
            </Button>
            <Button onClick={add} loading={busy} disabled={!selected}>
              Add member
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Select
            label="Person"
            value={selected}
            onChange={(e) => setSelected(e.target.value)}
            options={candidates}
            placeholder={
              users.loading ? 'Loading people…' : candidates.length ? 'Select a person' : 'Everyone is already a member'
            }
          />
          <Select
            label="Project role"
            value={memberRole}
            onChange={(e) => setMemberRole(e.target.value)}
            options={MEMBER_ROLES}
            hint="Managers can edit the project, manage members and delete issues."
          />
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(removing)}
        onClose={() => setRemoving(null)}
        onConfirm={remove}
        loading={busy}
        danger
        title="Remove member?"
        confirmLabel="Remove"
        message={
          <>
            <strong>{removing?.user.full_name}</strong> will lose access to this project. Their open issues here will be
            unassigned.
          </>
        }
      />
    </div>
  )
}
