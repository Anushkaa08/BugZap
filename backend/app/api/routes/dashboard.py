from typing import Annotated

from fastapi import APIRouter, Query

from app.api.deps import CurrentUser, DbSession
from app.schemas.collaboration import ActivityOut, DashboardSummary, IssueStatistics, ProjectStatistics
from app.services import activity_service, dashboard_service
from app.services.project_service import get_visible_project

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])


def _check_project(db, user, project_id):
    if project_id is not None:
        get_visible_project(db, user, project_id)


@router.get("/summary", response_model=DashboardSummary)
def summary(user: CurrentUser, db: DbSession, project_id: int | None = None):
    _check_project(db, user, project_id)
    return dashboard_service.summary(db, user, project_id)


@router.get("/issue-statistics", response_model=IssueStatistics)
def issue_statistics(
    user: CurrentUser,
    db: DbSession,
    project_id: int | None = None,
    days: Annotated[int, Query(ge=7, le=180)] = 30,
):
    _check_project(db, user, project_id)
    return dashboard_service.issue_statistics(db, user, project_id, days)


@router.get("/project-statistics", response_model=ProjectStatistics)
def project_statistics(user: CurrentUser, db: DbSession):
    return dashboard_service.project_statistics(db, user)


@router.get("/activity", response_model=list[ActivityOut], summary="Recent activity across visible projects")
def recent_activity(user: CurrentUser, db: DbSession, limit: Annotated[int, Query(ge=1, le=50)] = 15):
    return activity_service.recent(db, user, limit=limit)
