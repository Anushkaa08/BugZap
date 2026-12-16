import { FolderKanban } from 'lucide-react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'

import { Button, Card, EmptyState, PageHeader, PageLoader } from '../components/common'
import IssueForm from '../components/issues/IssueForm'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { useAsync, useDocumentTitle } from '../hooks'
import { issuesApi, projectsApi } from '../services/endpoints'

export default function CreateIssuePage() {
  useDocumentTitle('Create issue')
  const navigate = useNavigate()
  const toast = useToast()
  const { hasRole } = useAuth()
  const [params] = useSearchParams()
  const projects = useAsync(() => projectsApi.list({ page_size: 100, sort_by: 'name', sort_order: 'asc' }), [])

  const create = async (payload) => {
    const issue = await issuesApi.create(payload)
    toast.success(`${issue.issue_key} created`)
    navigate(`/issues/${issue.id}`)
  }

  if (projects.loading) return <PageLoader />
  const items = projects.data?.items ?? []

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        breadcrumb={
          <Link to="/issues" className="hover:underline">
            Issues
          </Link>
        }
        title="Create issue"
        description="Report a bug or plan new work. Clear reproduction steps help it get fixed faster."
      />
      <Card>
        {items.length === 0 ? (
          <EmptyState
            icon={FolderKanban}
            title="You are not on any project yet"
            description={
              hasRole('admin', 'project_manager')
                ? 'Create a project first, then add issues to it.'
                : 'Ask a project manager to add you to a project before reporting issues.'
            }
            action={hasRole('admin', 'project_manager') && <Button to="/projects">Go to projects</Button>}
          />
        ) : (
          <IssueForm projects={items} defaultProjectId={params.get('project')} onSubmit={create} onCancel={() => navigate(-1)} />
        )}
      </Card>
    </div>
  )
}
