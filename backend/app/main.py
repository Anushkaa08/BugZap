"""BugZap API entry point.

Run locally:  uvicorn app.main:app --reload   (from the backend/ folder)
Docs:         http://localhost:8000/docs
"""

import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from app.api.router import api_router
from app.core.config import settings
from app.core.exceptions import register_exception_handlers
from app.db.session import engine
from app.services.attachment_service import upload_dir

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")

API_DESCRIPTION = """
**BugZap** – Intelligent Bug Tracking and Project Management System.

Authenticate with `POST /api/auth/login`, then click **Authorize** and paste the
`access_token`. All endpoints except register/login/refresh/health require a token.
"""


def create_app() -> FastAPI:
    app = FastAPI(
        title=settings.APP_NAME,
        version="1.0.0",
        description=API_DESCRIPTION,
        docs_url="/docs",
        redoc_url="/redoc",
        openapi_url="/openapi.json",
    )
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.CORS_ORIGINS,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type"],
    )

    @app.middleware("http")
    async def security_headers(request, call_next):
        response = await call_next(request)
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        return response

    register_exception_handlers(app)
    app.include_router(api_router)

    @app.get("/api/health", tags=["Health"], summary="Liveness + database check")
    def health():
        try:
            with engine.connect() as conn:
                conn.execute(text("SELECT 1"))
            db_status = "ok"
        except Exception:  # pragma: no cover - only when DB is down
            db_status = "unavailable"
        return {"status": "ok" if db_status == "ok" else "degraded", "database": db_status, "version": "1.0.0"}

    @app.get("/", include_in_schema=False)
    def root():
        return {"name": settings.APP_NAME, "docs": "/docs", "health": "/api/health"}

    upload_dir()
    return app


app = create_app()
