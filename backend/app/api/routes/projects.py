from typing import Annotated, Literal

from fastapi import APIRouter, Query, Response, status

from app.api.deps import CurrentUser, DbSession
from app.models import ProjectStatus
from app.schemas.collaboration import ActivityOut
from app.schemas.common import Page, make_page
from app.schemas.project import (
    MemberAdd,
    MemberOut,
    MemberUpdate,
    ProjectCreate,
    ProjectDetail,
    ProjectOut,
    ProjectUpdate,
)
from app.services import activity_service, project_service
from app.utils.pagination import Pagination

router = APIRouter(prefix="/projects", tags=["Projects"])


@router.get("", response_model=Page[ProjectOut])
def list_projects(
    user: CurrentUser,
    db: DbSession,
    pagination: Pagination,
    search: Annotated[str | None, Query(max_length=100)] = None,
    status_filter: Annotated[ProjectStatus | None, Query(alias="status")] = None,
    include_archived: bool = False,
    sort_by: Literal["name", "created_at", "due_date", "status"] = "created_at",
    sort_order: Literal["asc", "desc"] = "desc",
):
    items, total = project_service.list_projects(
        db,
        user,
        search=search,
        status=status_filter,
        include_archived=include_archived,
        sort_by=sort_by,
        sort_order=sort_order,
        page=pagination.page,
        page_size=pagination.page_size,
    )
    return make_page(items, total, pagination.page, pagination.page_size)


@router.post("", response_model=ProjectDetail, status_code=status.HTTP_201_CREATED)
def create_project(data: ProjectCreate, user: CurrentUser, db: DbSession):
    project = project_service.create_project(db, user, data)
    return project_service.serialize_detail(db, user, project)


@router.get("/{project_id}", response_model=ProjectDetail)
def get_project(project_id: int, user: CurrentUser, db: DbSession):
    project = project_service.get_visible_project(db, user, project_id)
    return project_service.serialize_detail(db, user, project)


@router.put("/{project_id}", response_model=ProjectDetail)
def update_project(project_id: int, data: ProjectUpdate, user: CurrentUser, db: DbSession):
    project = project_service.update_project(db, user, project_id, data)
    return project_service.serialize_detail(db, user, project)


@router.post("/{project_id}/archive", response_model=ProjectDetail)
def archive_project(project_id: int, user: CurrentUser, db: DbSession):
    project = project_service.archive_project(db, user, project_id, True)
    return project_service.serialize_detail(db, user, project)


@router.post("/{project_id}/unarchive", response_model=ProjectDetail)
def unarchive_project(project_id: int, user: CurrentUser, db: DbSession):
    project = project_service.archive_project(db, user, project_id, False)
    return project_service.serialize_detail(db, user, project)


@router.delete(
    "/{project_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete an archived project (requires ?confirm_key=<PROJECT KEY>)",
)
def delete_project(project_id: int, user: CurrentUser, db: DbSession, confirm_key: str | None = None):
    project_service.delete_project(db, user, project_id, confirm_key)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/{project_id}/members", response_model=list[MemberOut])
def list_members(project_id: int, user: CurrentUser, db: DbSession):
    return project_service.serialize_detail(db, user, project_service.get_visible_project(db, user, project_id))[
        "members"
    ]


@router.post("/{project_id}/members", response_model=MemberOut, status_code=status.HTTP_201_CREATED)
def add_member(project_id: int, data: MemberAdd, user: CurrentUser, db: DbSession):
    return project_service.add_member(db, user, project_id, data)


@router.patch("/{project_id}/members/{user_id}", response_model=MemberOut, summary="Change a member's project role")
def update_member(project_id: int, user_id: int, data: MemberUpdate, user: CurrentUser, db: DbSession):
    return project_service.update_member(db, user, project_id, user_id, data.member_role)


@router.delete("/{project_id}/members/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_member(project_id: int, user_id: int, user: CurrentUser, db: DbSession):
    project_service.remove_member(db, user, project_id, user_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/{project_id}/activity", response_model=list[ActivityOut])
def project_activity(
    project_id: int, user: CurrentUser, db: DbSession, limit: Annotated[int, Query(ge=1, le=100)] = 30
):
    project_service.get_visible_project(db, user, project_id)
    return activity_service.recent(db, user, limit=limit, project_id=project_id)
