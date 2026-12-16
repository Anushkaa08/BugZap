from datetime import date
from typing import Annotated, Literal

from fastapi import APIRouter, File, Query, Response, UploadFile, status
from fastapi.responses import FileResponse

from app.api.deps import CurrentUser, DbSession
from app.models import IssuePriority, IssueSeverity, IssueStatus, IssueType
from app.schemas.collaboration import ActivityOut, CommentCreate, CommentOut, CommentUpdate
from app.schemas.common import Page, make_page
from app.schemas.issue import (
    AssigneeChange,
    AttachmentOut,
    IssueCreate,
    IssueDetail,
    IssueOut,
    IssueUpdate,
    StatusChange,
)
from app.services import activity_service, attachment_service, comment_service, issue_service
from app.utils.pagination import Pagination

router = APIRouter(prefix="/issues", tags=["Issues"])
comments_router = APIRouter(prefix="/comments", tags=["Comments"])
attachments_router = APIRouter(prefix="/attachments", tags=["Attachments"])


@router.get("", response_model=Page[IssueOut], summary="Search, filter, sort and paginate issues")
def list_issues(
    user: CurrentUser,
    db: DbSession,
    pagination: Pagination,
    q: Annotated[str | None, Query(max_length=200, description="Matches title, description or key")] = None,
    project_id: int | None = None,
    status_filter: Annotated[list[IssueStatus] | None, Query(alias="status")] = None,
    priority: Annotated[list[IssuePriority] | None, Query()] = None,
    severity: Annotated[list[IssueSeverity] | None, Query()] = None,
    issue_type: Annotated[list[IssueType] | None, Query()] = None,
    assignee_id: int | None = None,
    unassigned: bool = False,
    assigned_to_me: bool = False,
    reporter_id: int | None = None,
    created_from: date | None = None,
    created_to: date | None = None,
    overdue: bool = False,
    sort_by: Literal[
        "created_at", "updated_at", "due_date", "title", "status", "priority", "severity", "key"
    ] = "created_at",
    sort_order: Literal["asc", "desc"] = "desc",
):
    items, total = issue_service.search_issues(
        db,
        user,
        q=q,
        project_id=project_id,
        status=status_filter,
        priority=priority,
        severity=severity,
        issue_type=issue_type,
        assignee_id=user.id if assigned_to_me else assignee_id,
        unassigned=unassigned,
        reporter_id=reporter_id,
        created_from=created_from,
        created_to=created_to,
        overdue=overdue,
        sort_by=sort_by,
        sort_order=sort_order,
        page=pagination.page,
        page_size=pagination.page_size,
    )
    return make_page(items, total, pagination.page, pagination.page_size)


@router.post("", response_model=IssueDetail, status_code=status.HTTP_201_CREATED)
def create_issue(data: IssueCreate, user: CurrentUser, db: DbSession):
    issue = issue_service.create_issue(db, user, data)
    return issue_service.serialize_detail(db, user, issue)


@router.get("/{issue_id}", response_model=IssueDetail)
def get_issue(issue_id: int, user: CurrentUser, db: DbSession):
    issue = issue_service.get_visible_issue(db, user, issue_id)
    return issue_service.serialize_detail(db, user, issue)


@router.put("/{issue_id}", response_model=IssueDetail)
def update_issue(issue_id: int, data: IssueUpdate, user: CurrentUser, db: DbSession):
    issue = issue_service.update_issue(db, user, issue_id, data)
    return issue_service.serialize_detail(db, user, issue)


@router.delete("/{issue_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_issue(issue_id: int, user: CurrentUser, db: DbSession):
    issue_service.delete_issue(db, user, issue_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.patch("/{issue_id}/status", response_model=IssueDetail, summary="Move an issue through its lifecycle")
def change_status(issue_id: int, data: StatusChange, user: CurrentUser, db: DbSession):
    issue = issue_service.change_status(db, user, issue_id, data.status, data.resolution)
    return issue_service.serialize_detail(db, user, issue)


@router.patch("/{issue_id}/assignee", response_model=IssueDetail)
def change_assignee(issue_id: int, data: AssigneeChange, user: CurrentUser, db: DbSession):
    issue = issue_service.change_assignee(db, user, issue_id, data.assignee_id)
    return issue_service.serialize_detail(db, user, issue)


@router.get("/{issue_id}/history", response_model=list[ActivityOut])
def issue_history(issue_id: int, user: CurrentUser, db: DbSession):
    issue_service.get_visible_issue(db, user, issue_id)
    return activity_service.issue_history(db, issue_id)


# ---------------------------------------------------------------- comments
@router.get("/{issue_id}/comments", response_model=list[CommentOut], tags=["Comments"])
def list_comments(issue_id: int, user: CurrentUser, db: DbSession):
    return comment_service.list_comments(db, user, issue_id)


@router.post("/{issue_id}/comments", response_model=CommentOut, status_code=status.HTTP_201_CREATED, tags=["Comments"])
def add_comment(issue_id: int, data: CommentCreate, user: CurrentUser, db: DbSession):
    return comment_service.add_comment(db, user, issue_id, data.body)


@comments_router.put("/{comment_id}", response_model=CommentOut)
def update_comment(comment_id: int, data: CommentUpdate, user: CurrentUser, db: DbSession):
    return comment_service.update_comment(db, user, comment_id, data.body)


@comments_router.delete("/{comment_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_comment(comment_id: int, user: CurrentUser, db: DbSession):
    comment_service.delete_comment(db, user, comment_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ---------------------------------------------------------------- attachments
@router.post(
    "/{issue_id}/attachments", response_model=AttachmentOut, status_code=status.HTTP_201_CREATED, tags=["Attachments"]
)
async def upload_attachment(issue_id: int, user: CurrentUser, db: DbSession, file: UploadFile = File(...)):
    return await attachment_service.save_upload(db, user, issue_id, file)


@attachments_router.get("/{attachment_id}/download", response_class=FileResponse)
def download_attachment(attachment_id: int, user: CurrentUser, db: DbSession):
    attachment, path = attachment_service.get_attachment(db, user, attachment_id)
    return FileResponse(
        path,
        media_type=attachment.content_type,
        filename=attachment.original_filename,
        headers={"X-Content-Type-Options": "nosniff"},
    )


@attachments_router.delete("/{attachment_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_attachment(attachment_id: int, user: CurrentUser, db: DbSession):
    attachment_service.delete_attachment(db, user, attachment_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
