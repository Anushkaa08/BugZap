"""Secure attachment storage.

- Extension allow-list + size limit (streamed, so oversized uploads are rejected
  without buffering them entirely).
- Files are stored under random names outside any static route; downloads go
  through an authenticated endpoint that re-checks project access.
- Content signatures are checked for common image/PDF types so a renamed
  executable cannot masquerade as a .png.
"""

import logging
import os
import uuid
from pathlib import Path

from fastapi import UploadFile
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.exceptions import NotFoundError, PermissionDeniedError, ValidationFailedError
from app.core.permissions import can_manage_project, can_view_project
from app.models import Attachment, ProjectStatus, User
from app.services import activity_service
from app.services.issue_service import get_visible_issue

logger = logging.getLogger("bugzap.attachments")

SIGNATURES = {
    ".png": [b"\x89PNG\r\n\x1a\n"],
    ".jpg": [b"\xff\xd8\xff"],
    ".jpeg": [b"\xff\xd8\xff"],
    ".gif": [b"GIF87a", b"GIF89a"],
    ".pdf": [b"%PDF"],
    ".zip": [b"PK\x03\x04", b"PK\x05\x06"],
}
TEXT_TYPES = {".txt", ".log", ".csv", ".json"}
CONTENT_TYPES = {
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".gif": "image/gif",
    ".webp": "image/webp",
    ".pdf": "application/pdf",
    ".txt": "text/plain",
    ".log": "text/plain",
    ".csv": "text/csv",
    ".json": "application/json",
    ".zip": "application/zip",
}
CHUNK = 64 * 1024


def upload_dir() -> Path:
    path = Path(settings.UPLOAD_DIR)
    path.mkdir(parents=True, exist_ok=True)
    return path


def _safe_name(name: str) -> str:
    base = os.path.basename(name or "file").replace("\x00", "")
    return base[:200] or "file"


def _check_signature(ext: str, head: bytes) -> None:
    if ext in SIGNATURES and not any(head.startswith(sig) for sig in SIGNATURES[ext]):
        raise ValidationFailedError("File content does not match its extension.", "invalid_file")
    if ext == ".webp" and not (head[:4] == b"RIFF" and head[8:12] == b"WEBP"):
        raise ValidationFailedError("File content does not match its extension.", "invalid_file")
    if ext in TEXT_TYPES and b"\x00" in head:
        raise ValidationFailedError("Text files must not contain binary data.", "invalid_file")


async def save_upload(db: Session, user: User, issue_id: int, upload: UploadFile) -> Attachment:
    issue = get_visible_issue(db, user, issue_id)
    if issue.project.status == ProjectStatus.ARCHIVED:
        raise ValidationFailedError("Archived projects are read-only.")
    original = _safe_name(upload.filename or "")
    ext = Path(original).suffix.lower()
    if ext not in settings.ALLOWED_UPLOAD_EXTENSIONS:
        allowed = ", ".join(settings.ALLOWED_UPLOAD_EXTENSIONS)
        raise ValidationFailedError(f"File type not allowed. Allowed types: {allowed}", "invalid_file_type")

    stored = f"{uuid.uuid4().hex}{ext}"
    target = upload_dir() / stored
    size = 0
    try:
        with target.open("wb") as fh:
            first = True
            while chunk := await upload.read(CHUNK):
                if first:
                    _check_signature(ext, chunk[:16])
                    first = False
                size += len(chunk)
                if size > settings.max_upload_bytes:
                    raise ValidationFailedError(
                        f"File is too large. Maximum size is {settings.MAX_UPLOAD_SIZE_MB} MB.", "file_too_large"
                    )
                fh.write(chunk)
        if size == 0:
            raise ValidationFailedError("File is empty.", "invalid_file")
    except Exception:
        target.unlink(missing_ok=True)
        raise

    attachment = Attachment(
        issue_id=issue.id,
        uploaded_by_id=user.id,
        original_filename=original,
        stored_filename=stored,
        content_type=CONTENT_TYPES.get(ext, "application/octet-stream"),
        size_bytes=size,
    )
    db.add(attachment)
    db.flush()
    activity_service.log(
        db,
        user,
        "attachment_added",
        "issue",
        issue.id,
        project_id=issue.project_id,
        field="attachment",
        new_value=original,
    )
    db.commit()
    db.refresh(attachment, attribute_names=["uploaded_by"])
    return attachment


def get_attachment(db: Session, user: User, attachment_id: int) -> tuple[Attachment, Path]:
    attachment = db.get(Attachment, attachment_id)
    if attachment is None or not can_view_project(db, user, attachment.issue.project):
        raise NotFoundError("Attachment not found.")
    path = upload_dir() / attachment.stored_filename
    if not path.is_file():
        raise NotFoundError("Attachment file is missing from storage.")
    return attachment, path


def delete_attachment(db: Session, user: User, attachment_id: int) -> None:
    attachment = db.get(Attachment, attachment_id)
    if attachment is None or not can_view_project(db, user, attachment.issue.project):
        raise NotFoundError("Attachment not found.")
    if attachment.uploaded_by_id != user.id and not can_manage_project(db, user, attachment.issue.project):
        raise PermissionDeniedError("You can only delete attachments you uploaded.")
    stored = attachment.stored_filename
    activity_service.log(
        db,
        user,
        "attachment_removed",
        "issue",
        attachment.issue_id,
        project_id=attachment.issue.project_id,
        field="attachment",
        old_value=attachment.original_filename,
    )
    db.delete(attachment)
    db.commit()
    remove_files([stored])


def remove_files(names: list[str]) -> None:
    for name in names:
        try:
            (upload_dir() / name).unlink(missing_ok=True)
        except OSError:  # pragma: no cover
            logger.warning("Could not remove attachment file %s", name)
