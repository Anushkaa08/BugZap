import asyncio

from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from app.api.deps import CurrentUser, DbSession, user_from_token
from app.core.exceptions import AppError
from app.db.session import SessionLocal
from app.schemas.collaboration import NotificationOut, UnreadCount
from app.schemas.common import Page, make_page
from app.schemas.user import UserSettings, UserSettingsUpdate
from app.services import notification_service, user_service
from app.services.realtime import manager
from app.utils.pagination import Pagination

router = APIRouter(prefix="/notifications", tags=["Notifications"])
settings_router = APIRouter(prefix="/settings", tags=["Settings"])
ws_router = APIRouter(tags=["Notifications"])


@router.get("", response_model=Page[NotificationOut])
def list_notifications(user: CurrentUser, db: DbSession, pagination: Pagination, unread_only: bool = False):
    items, total = notification_service.list_for_user(
        db, user, unread_only=unread_only, page=pagination.page, page_size=pagination.page_size
    )
    return make_page(items, total, pagination.page, pagination.page_size)


@router.get("/unread-count", response_model=UnreadCount)
def unread_count(user: CurrentUser, db: DbSession):
    return {"unread": notification_service.unread_count(db, user)}


@router.patch("/read-all", response_model=UnreadCount, summary="Mark all as read (returns new unread count)")
def read_all(user: CurrentUser, db: DbSession):
    notification_service.mark_all_read(db, user)
    return {"unread": 0}


@router.patch("/{notification_id}/read", response_model=NotificationOut)
def mark_read(notification_id: int, user: CurrentUser, db: DbSession):
    return notification_service.mark_read(db, user, notification_id)


@ws_router.websocket("/ws/notifications")
async def notifications_socket(websocket: WebSocket):
    """Push channel. After connecting, the client must send {"token": "<access token>"}
    as its first message (keeps tokens out of URLs and access logs). The server then
    sends {"type": "notification"} whenever a new notification is stored."""
    await websocket.accept()
    try:
        first = await asyncio.wait_for(websocket.receive_json(), timeout=10)
        token = first.get("token", "") if isinstance(first, dict) else ""
    except (TimeoutError, ValueError, WebSocketDisconnect):
        await websocket.close(code=4401)
        return
    db = SessionLocal()
    try:
        user_id = user_from_token(db, token).id
    except AppError:
        await websocket.close(code=4401)
        return
    finally:
        db.close()
    manager.register(user_id, websocket)
    try:
        await websocket.send_json({"type": "connected"})
        while True:
            await websocket.receive_text()  # keep-alive pings from the client
    except WebSocketDisconnect:
        pass
    finally:
        manager.disconnect(user_id, websocket)


@settings_router.get("", response_model=UserSettings)
def get_settings(user: CurrentUser):
    return user


@settings_router.put("", response_model=UserSettings)
def update_settings(data: UserSettingsUpdate, user: CurrentUser, db: DbSession):
    return user_service.update_settings(db, user, data)
