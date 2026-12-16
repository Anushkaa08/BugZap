"""Optional demo data for local development.

Usage (from backend/, after `alembic upgrade head`):
    python -m app.db.seed            # add demo data (skips if already seeded)
    python -m app.db.seed --reset    # wipe ALL data, then seed

All demo accounts share the password in SEED_DEMO_PASSWORD (default: BugZap@123).
Refuses to run when ENVIRONMENT=production.
"""

import argparse
import os
import random
import sys
from datetime import UTC, date, datetime, timedelta

from sqlalchemy import select

from app.core.config import settings
from app.core.security import hash_password
from app.db.base import Base
from app.db.session import SessionLocal, engine
from app.models import (
    ActivityLog,
    Comment,
    Issue,
    IssuePriority,
    IssueSeverity,
    IssueStatus,
    IssueType,
    Notification,
    NotificationType,
    Project,
    ProjectMember,
    ProjectMemberRole,
    ProjectStatus,
    User,
    UserRole,
)

DEMO_PASSWORD = os.environ.get("SEED_DEMO_PASSWORD", "BugZap@123")

USERS = [
    ("Aarav Admin", "admin@bugzap.dev", UserRole.ADMIN, "Engineering Director"),
    ("Priya Sharma", "pm@bugzap.dev", UserRole.PROJECT_MANAGER, "Project Manager"),
    ("Rohan Verma", "dev@bugzap.dev", UserRole.DEVELOPER, "Backend Developer"),
    ("Sneha Iyer", "sneha@bugzap.dev", UserRole.DEVELOPER, "Frontend Developer"),
    ("Kabir Singh", "kabir@bugzap.dev", UserRole.DEVELOPER, "Mobile Developer"),
    ("Meera Nair", "qa@bugzap.dev", UserRole.QA_TESTER, "QA Engineer"),
]

PROJECTS = [
    (
        "Customer Portal",
        "CP",
        "Self-service web portal for customers: accounts, billing and support tickets.",
        ProjectStatus.ACTIVE,
    ),
    ("Mobile Banking App", "MBA", "React Native app for iOS and Android with UPI payments.", ProjectStatus.ACTIVE),
    ("Analytics Platform", "ANL", "Internal data pipeline and reporting dashboards.", ProjectStatus.PLANNING),
]

ISSUES = [
    ("Login fails when email contains uppercase letters", IssueType.BUG, IssuePriority.HIGH, IssueSeverity.MAJOR),
    (
        "Password reset email not delivered to Outlook addresses",
        IssueType.BUG,
        IssuePriority.CRITICAL,
        IssueSeverity.BLOCKER,
    ),
    ("Add dark mode to account settings", IssueType.FEATURE, IssuePriority.MEDIUM, IssueSeverity.MINOR),
    ("Invoice PDF shows wrong GST amount", IssueType.BUG, IssuePriority.CRITICAL, IssueSeverity.MAJOR),
    ("Improve dashboard load time", IssueType.IMPROVEMENT, IssuePriority.HIGH, IssueSeverity.MINOR),
    ("Document the public REST API", IssueType.DOCUMENTATION, IssuePriority.LOW, IssueSeverity.TRIVIAL),
    ("App crashes on Android 14 when opening camera", IssueType.BUG, IssuePriority.CRITICAL, IssueSeverity.BLOCKER),
    ("UPI payment timeout is too short", IssueType.BUG, IssuePriority.HIGH, IssueSeverity.MAJOR),
    ("Add biometric login", IssueType.FEATURE, IssuePriority.MEDIUM, IssueSeverity.MINOR),
    ("Set up nightly ETL job", IssueType.TASK, IssuePriority.MEDIUM, IssueSeverity.MINOR),
    ("Support ticket list does not paginate", IssueType.BUG, IssuePriority.MEDIUM, IssueSeverity.MINOR),
    ("Upgrade React to the latest version", IssueType.TASK, IssuePriority.LOW, IssueSeverity.TRIVIAL),
    ("Transaction history shows duplicates", IssueType.BUG, IssuePriority.HIGH, IssueSeverity.MAJOR),
    ("Add CSV export for reports", IssueType.FEATURE, IssuePriority.MEDIUM, IssueSeverity.MINOR),
    ("Session expires while filling long forms", IssueType.BUG, IssuePriority.MEDIUM, IssueSeverity.MAJOR),
    ("Accessibility: buttons missing aria-labels", IssueType.IMPROVEMENT, IssuePriority.LOW, IssueSeverity.MINOR),
    ("Push notifications arrive twice on iOS", IssueType.BUG, IssuePriority.HIGH, IssueSeverity.MINOR),
    ("Write onboarding guide for new developers", IssueType.DOCUMENTATION, IssuePriority.LOW, IssueSeverity.TRIVIAL),
    ("Search returns stale results after update", IssueType.BUG, IssuePriority.MEDIUM, IssueSeverity.MINOR),
    ("Reduce APK size below 30 MB", IssueType.IMPROVEMENT, IssuePriority.MEDIUM, IssueSeverity.MINOR),
    ("Chart tooltips overflow on small screens", IssueType.BUG, IssuePriority.LOW, IssueSeverity.TRIVIAL),
    ("Add rate limiting to login endpoint", IssueType.TASK, IssuePriority.HIGH, IssueSeverity.MAJOR),
    ("Profile picture upload rejects PNG files", IssueType.BUG, IssuePriority.MEDIUM, IssueSeverity.MINOR),
    ("Data warehouse schema design", IssueType.TASK, IssuePriority.HIGH, IssueSeverity.MINOR),
    ("Timezone wrong on scheduled reports", IssueType.BUG, IssuePriority.MEDIUM, IssueSeverity.MAJOR),
    ("Offline mode for statement viewer", IssueType.FEATURE, IssuePriority.LOW, IssueSeverity.MINOR),
    ("Checkout button hidden behind cookie banner", IssueType.BUG, IssuePriority.HIGH, IssueSeverity.MAJOR),
    ("Add audit log export", IssueType.FEATURE, IssuePriority.MEDIUM, IssueSeverity.MINOR),
]

STATUS_POOL = (
    [IssueStatus.OPEN] * 5
    + [IssueStatus.IN_PROGRESS] * 4
    + [IssueStatus.IN_REVIEW] * 3
    + [IssueStatus.RESOLVED] * 4
    + [IssueStatus.CLOSED] * 3
    + [IssueStatus.REOPENED]
)
COMMENTS = [
    "I can reproduce this on staging.",
    "Root cause identified, working on a fix.",
    "Fix is up for review.",
    "Verified on the latest build. Looks good.",
    "Can we get more logs for this?",
    "This also affects the mobile app.",
]


def _wipe(db) -> None:
    for table in reversed(Base.metadata.sorted_tables):
        db.execute(table.delete())
    db.commit()


def seed(reset: bool = False) -> None:
    if settings.is_production:
        sys.exit("Refusing to seed demo data in production.")
    rng = random.Random(42)
    now = datetime.now(UTC)
    db = SessionLocal()
    try:
        if reset:
            _wipe(db)
        if db.scalar(select(User.id).where(User.email == USERS[0][1])):
            print("Demo data already present. Use --reset to recreate it.")
            return

        hashed = hash_password(DEMO_PASSWORD)
        users = []
        for name, email, role, title in USERS:
            user = User(
                full_name=name,
                email=email,
                role=role,
                job_title=title,
                hashed_password=hashed,
                created_at=now - timedelta(days=60),
                updated_at=now - timedelta(days=60),
            )
            db.add(user)
            users.append(user)
        db.flush()
        admin, pm, *devs, qa = users

        projects = []
        for idx, (name, key, desc, status) in enumerate(PROJECTS):
            created = now - timedelta(days=55 - idx * 5)
            project = Project(
                name=name,
                project_key=key,
                description=desc,
                owner_id=pm.id,
                status=status,
                priority=[IssuePriority.HIGH, IssuePriority.CRITICAL, IssuePriority.MEDIUM][idx],
                start_date=(created.date()),
                due_date=date.today() + timedelta(days=30 + idx * 20),
                created_at=created,
                updated_at=created,
            )
            db.add(project)
            db.flush()
            projects.append(project)
            db.add(
                ActivityLog(
                    actor_id=pm.id,
                    action="project_created",
                    entity_type="project",
                    entity_id=project.id,
                    project_id=project.id,
                    new_value=name,
                    created_at=created,
                    description=f"Created project {name} ({key})",
                )
            )
            members = [
                (pm, ProjectMemberRole.MANAGER),
                (qa, ProjectMemberRole.MEMBER),
                (admin, ProjectMemberRole.MEMBER),
            ]
            members += [(d, ProjectMemberRole.MEMBER) for d in devs]
            for member, role in members:
                db.add(ProjectMember(project_id=project.id, user_id=member.id, member_role=role, joined_at=created))
                if member is not pm:
                    db.add(
                        ActivityLog(
                            actor_id=pm.id,
                            action="member_added",
                            entity_type="project",
                            entity_id=project.id,
                            project_id=project.id,
                            field="member",
                            new_value=member.full_name,
                            created_at=created,
                            description=f"Added {member.full_name} as {role.value}",
                        )
                    )

        for idx, (title, itype, priority, severity) in enumerate(ISSUES):
            project = projects[idx % 3] if idx % 7 else projects[0]
            project.issue_counter += 1
            created = now - timedelta(days=rng.randint(0, 44), hours=rng.randint(0, 20))
            status = rng.choice(STATUS_POOL)
            reporter = rng.choice([qa, qa, pm, *devs])
            assignee = None if status == IssueStatus.OPEN and rng.random() < 0.4 else rng.choice(devs)
            due = None
            if rng.random() < 0.75:
                due = (created + timedelta(days=rng.randint(5, 30))).date()
            resolved_at = None
            if status in (IssueStatus.RESOLVED, IssueStatus.CLOSED):
                resolved_at = min(now, created + timedelta(days=rng.randint(1, 10), hours=rng.randint(0, 12)))
            issue = Issue(
                project_id=project.id,
                number=project.issue_counter,
                issue_key=f"{project.project_key}-{project.issue_counter}",
                title=title,
                description=f"{title}. Reported during sprint testing; see steps below.",
                reporter_id=reporter.id,
                assignee_id=assignee.id if assignee else None,
                issue_type=itype,
                priority=priority,
                severity=severity,
                status=status,
                environment=rng.choice(
                    [
                        "Chrome 131 / Windows 11",
                        "Safari 18 / macOS",
                        "Android 14 / Pixel 8",
                        "iOS 18 / iPhone 15",
                        "Staging",
                    ]
                ),
                steps_to_reproduce="1. Sign in as a test user\n2. Navigate to the affected page\n3. Perform the action"
                if itype == IssueType.BUG
                else None,
                expected_result="The action completes successfully." if itype == IssueType.BUG else None,
                actual_result="An error is shown or nothing happens." if itype == IssueType.BUG else None,
                due_date=due,
                resolved_at=resolved_at,
                resolution="Fixed and verified on staging." if resolved_at else None,
                created_at=created,
                updated_at=resolved_at or created,
            )
            db.add(issue)
            db.flush()
            db.add(
                ActivityLog(
                    actor_id=reporter.id,
                    action="issue_created",
                    entity_type="issue",
                    entity_id=issue.id,
                    project_id=project.id,
                    new_value=title,
                    created_at=created,
                    description=f"Created {issue.issue_key}",
                )
            )
            if assignee:
                db.add(
                    ActivityLog(
                        actor_id=pm.id,
                        action="assignee_changed",
                        entity_type="issue",
                        entity_id=issue.id,
                        project_id=project.id,
                        field="assignee",
                        new_value=assignee.full_name,
                        created_at=created + timedelta(minutes=30),
                    )
                )
            if status != IssueStatus.OPEN:
                db.add(
                    ActivityLog(
                        actor_id=(assignee or pm).id,
                        action="status_changed",
                        entity_type="issue",
                        entity_id=issue.id,
                        project_id=project.id,
                        field="status",
                        old_value="open",
                        new_value=status.value,
                        created_at=resolved_at or created + timedelta(hours=5),
                    )
                )
            for c in range(rng.randint(0, 3)):
                author = rng.choice([reporter, assignee or pm, qa])
                when = created + timedelta(hours=2 + c * 6)
                db.add(
                    Comment(
                        issue_id=issue.id,
                        author_id=author.id,
                        body=rng.choice(COMMENTS),
                        created_at=when,
                        updated_at=when,
                    )
                )
                db.add(
                    ActivityLog(
                        actor_id=author.id,
                        action="comment_added",
                        entity_type="issue",
                        entity_id=issue.id,
                        project_id=project.id,
                        field="comment",
                        created_at=when,
                    )
                )
            if assignee and status not in (IssueStatus.RESOLVED, IssueStatus.CLOSED):
                db.add(
                    Notification(
                        user_id=assignee.id,
                        actor_id=pm.id,
                        type=NotificationType.ISSUE_ASSIGNED,
                        title=f"{issue.issue_key} assigned to you",
                        message=f'{pm.full_name} assigned you "{title}".',
                        link=f"/issues/{issue.id}",
                        entity_type="issue",
                        entity_id=issue.id,
                        created_at=created + timedelta(minutes=30),
                        is_read=rng.random() < 0.5,
                    )
                )
        db.commit()
        print(f"Seeded {len(users)} users, {len(projects)} projects and {len(ISSUES)} issues.")
        print("Demo accounts (password: SEED_DEMO_PASSWORD or the default from this file):")
        for name, email, role, _ in USERS:
            print(f"  {email:<22} {role.value:<16} {name}")
    finally:
        db.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Seed BugZap with demo data.")
    parser.add_argument("--reset", action="store_true", help="delete all existing data first")
    args = parser.parse_args()
    if not engine.dialect.has_table(engine.connect(), "users"):
        sys.exit("Database is not migrated. Run `alembic upgrade head` first.")
    seed(reset=args.reset)
