from fastapi import APIRouter

from app.api.routes import auth, dashboard, issues, notifications, projects, users

api_router = APIRouter(prefix="/api")
api_router.include_router(auth.router)
api_router.include_router(users.router)
api_router.include_router(projects.router)
api_router.include_router(issues.router)
api_router.include_router(issues.comments_router)
api_router.include_router(issues.attachments_router)
api_router.include_router(dashboard.router)
api_router.include_router(notifications.router)
api_router.include_router(notifications.settings_router)
api_router.include_router(notifications.ws_router)
