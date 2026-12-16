from __future__ import annotations

from datetime import date, datetime

from sqlalchemy import Date, DateTime, ForeignKey, Index, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin
from app.models.enums import IssuePriority, IssueSeverity, IssueStatus, IssueType, db_enum


class Issue(TimestampMixin, Base):
    __tablename__ = "issues"
    __table_args__ = (
        UniqueConstraint("project_id", "number", name="uq_issues_project_number"),
        Index("ix_issues_project_status", "project_id", "status"),
        Index("ix_issues_assignee_status", "assignee_id", "status"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    project_id: Mapped[int] = mapped_column(ForeignKey("projects.id", ondelete="CASCADE"), nullable=False)
    number: Mapped[int] = mapped_column(Integer, nullable=False)
    issue_key: Mapped[str] = mapped_column(String(24), nullable=False, unique=True, index=True)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)

    reporter_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True)
    assignee_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)

    issue_type: Mapped[IssueType] = mapped_column(
        db_enum(IssueType, "issue_type"), nullable=False, default=IssueType.BUG, index=True
    )
    priority: Mapped[IssuePriority] = mapped_column(
        db_enum(IssuePriority, "issue_priority"), nullable=False, default=IssuePriority.MEDIUM, index=True
    )
    severity: Mapped[IssueSeverity] = mapped_column(
        db_enum(IssueSeverity, "issue_severity"), nullable=False, default=IssueSeverity.MINOR, index=True
    )
    status: Mapped[IssueStatus] = mapped_column(
        db_enum(IssueStatus, "issue_status"), nullable=False, default=IssueStatus.OPEN, index=True
    )

    environment: Mapped[str | None] = mapped_column(String(255), nullable=True)
    steps_to_reproduce: Mapped[str | None] = mapped_column(Text, nullable=True)
    expected_result: Mapped[str | None] = mapped_column(Text, nullable=True)
    actual_result: Mapped[str | None] = mapped_column(Text, nullable=True)

    due_date: Mapped[date | None] = mapped_column(Date, nullable=True, index=True)
    resolution: Mapped[str | None] = mapped_column(Text, nullable=True)
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True, index=True)

    project = relationship("Project", back_populates="issues")
    reporter = relationship("User", foreign_keys=[reporter_id])
    assignee = relationship("User", foreign_keys=[assignee_id])
    comments = relationship(
        "Comment", back_populates="issue", cascade="all, delete-orphan", order_by="Comment.created_at"
    )
    attachments = relationship("Attachment", back_populates="issue", cascade="all, delete-orphan")
