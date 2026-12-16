"""WebSocket connection registry for real-time notification pushes.

Notifications are always written to the database first. After the DB transaction
commits, connected clients for the affected users receive a small
{"type": "notification"} event and re-fetch from the REST API. If no socket is
connected (or WebSockets are blocked), the frontend falls back to polling.
"""

import asyncio
import logging
from collections import defaultdict

from fastapi import WebSocket
from sqlalchemy import event
from sqlalchemy.orm import Session

logger = logging.getLogger("bugzap.realtime")


class ConnectionManager:
    def __init__(self) -> None:
        self._connections: dict[int, set[WebSocket]] = defaultdict(set)
        self._loop: asyncio.AbstractEventLoop | None = None

    def register(self, user_id: int, websocket: WebSocket) -> None:
        """Track an already-accepted, authenticated socket (call from the event loop)."""
        self._loop = asyncio.get_running_loop()
        self._connections[user_id].add(websocket)

    def disconnect(self, user_id: int, websocket: WebSocket) -> None:
        self._connections[user_id].discard(websocket)
        if not self._connections[user_id]:
            self._connections.pop(user_id, None)

    def connection_count(self, user_id: int) -> int:
        return len(self._connections.get(user_id, ()))

    def push(self, user_id: int, payload: dict) -> None:
        """Thread-safe: may be called from sync route handlers running in a threadpool."""
        sockets = list(self._connections.get(user_id, ()))
        if not sockets or self._loop is None or self._loop.is_closed():
            return
        for ws in sockets:
            try:
                asyncio.run_coroutine_threadsafe(ws.send_json(payload), self._loop)
            except RuntimeError:  # pragma: no cover - loop shutting down
                logger.debug("Could not push to websocket for user %s", user_id)


manager = ConnectionManager()

PENDING_KEY = "pending_notification_pushes"


def queue_push(db: Session, user_id: int) -> None:
    db.info.setdefault(PENDING_KEY, set()).add(user_id)


@event.listens_for(Session, "after_commit")
def _flush_pushes(session: Session) -> None:
    pending = session.info.pop(PENDING_KEY, None)
    for user_id in pending or ():
        manager.push(user_id, {"type": "notification"})


@event.listens_for(Session, "after_rollback")
def _drop_pushes(session: Session) -> None:
    session.info.pop(PENDING_KEY, None)
