"""Small in-memory sliding-window rate limiter used as a FastAPI dependency.

Good enough for a single API process. For multi-instance deployments, swap the
storage for Redis (the interface stays the same).
"""

import time
from collections import defaultdict, deque
from threading import Lock

from fastapi import Request

from app.core.config import settings
from app.core.exceptions import RateLimitedError


class SlidingWindowLimiter:
    def __init__(self) -> None:
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = Lock()

    def hit(self, key: str, limit: int, window_seconds: int = 60) -> bool:
        now = time.monotonic()
        with self._lock:
            bucket = self._hits[key]
            while bucket and now - bucket[0] > window_seconds:
                bucket.popleft()
            if len(bucket) >= limit:
                return False
            bucket.append(now)
            return True

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()


limiter = SlidingWindowLimiter()


def auth_rate_limit(request: Request) -> None:
    if not settings.RATE_LIMIT_ENABLED:
        return
    client = request.client.host if request.client else "unknown"
    key = f"{client}:{request.url.path}"
    if not limiter.hit(key, settings.AUTH_RATE_LIMIT_PER_MINUTE):
        raise RateLimitedError("Too many attempts. Please wait a minute and try again.")
