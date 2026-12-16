from typing import Annotated

from fastapi import APIRouter, Query, status

from app.api.deps import AdminUser, CurrentUser, DbSession
from app.core.exceptions import PermissionDeniedError
from app.core.permissions import is_admin
from app.models import UserRole
from app.schemas.collaboration import ActivityOut
from app.schemas.common import Page, make_page
from app.schemas.user import AdminUserUpdate, UserCreate, UserOut, UserProfile
from app.services import activity_service, user_service
from app.utils.pagination import Pagination

router = APIRouter(prefix="/users", tags=["Users"])


@router.get("", response_model=Page[UserOut], summary="List / search users (team directory)")
def list_users(
    user: CurrentUser,
    db: DbSession,
    pagination: Pagination,
    search: Annotated[str | None, Query(max_length=100)] = None,
    role: UserRole | None = None,
    is_active: bool | None = None,
    project_id: int | None = None,
):
    # Non-admins only see active colleagues.
    if not is_admin(user):
        is_active = True
    items, total = user_service.list_users(
        db,
        search=search,
        role=role,
        is_active=is_active,
        project_id=project_id,
        page=pagination.page,
        page_size=pagination.page_size,
    )
    return make_page(items, total, pagination.page, pagination.page_size)


@router.post("", response_model=UserOut, status_code=status.HTTP_201_CREATED, summary="Create a user (admin)")
def create_user(data: UserCreate, admin: AdminUser, db: DbSession):
    return user_service.create_user(db, data, actor=admin)


@router.get("/{user_id}", response_model=UserProfile)
def get_user(user_id: int, user: CurrentUser, db: DbSession):
    target = user_service.get_user(db, user_id)
    if not target.is_active and not is_admin(user):
        raise PermissionDeniedError("This account is inactive.")
    data = UserOut.model_validate(target).model_dump()
    data["stats"] = user_service.user_stats(db, user, target)
    return data


@router.get("/{user_id}/activity", response_model=list[ActivityOut])
def user_activity(user_id: int, user: CurrentUser, db: DbSession, limit: Annotated[int, Query(ge=1, le=50)] = 15):
    return activity_service.by_actor(db, user, user_id, limit)


@router.put("/{user_id}", response_model=UserOut, summary="Update a user (self or admin)")
def update_user(user_id: int, data: AdminUserUpdate, user: CurrentUser, db: DbSession):
    return user_service.update_user(db, user, user_id, data)


@router.delete("/{user_id}", response_model=UserOut, summary="Deactivate a user (admin, soft delete)")
def deactivate_user(user_id: int, admin: AdminUser, db: DbSession):
    return user_service.deactivate_user(db, admin, user_id)
