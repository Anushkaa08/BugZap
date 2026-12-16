# BugZap Database Schema

The schema is defined by SQLAlchemy models in `backend/app/models/` and created **only** through Alembic migrations in `backend/migrations/versions/`. The same migration runs on SQLite (development/tests) and PostgreSQL (production). Both are covered by the automated tests, and `alembic check` reports no drift.

## Entity relationship diagram

```mermaid
erDiagram
    USERS ||--o{ PROJECTS : owns
    USERS ||--o{ PROJECT_MEMBERS : "is member"
    PROJECTS ||--o{ PROJECT_MEMBERS : has
    PROJECTS ||--o{ ISSUES : contains
    USERS ||--o{ ISSUES : reports
    USERS |o--o{ ISSUES : "is assigned"
    ISSUES ||--o{ COMMENTS : has
    USERS ||--o{ COMMENTS : writes
    ISSUES ||--o{ ATTACHMENTS : has
    USERS |o--o{ ATTACHMENTS : uploads
    USERS ||--o{ NOTIFICATIONS : receives
    USERS |o--o{ ACTIVITY_LOGS : performs
    PROJECTS |o--o{ ACTIVITY_LOGS : scopes
    USERS ||--o{ REFRESH_TOKENS : holds

    USERS {
        int id PK
        string full_name
        string email UK
        string hashed_password
        string role "admin|project_manager|developer|qa_tester"
        string profile_image
        string job_title
        bool is_active
        string theme "light|dark|system"
        bool notify_assignments
        bool notify_comments
        bool notify_status_changes
        bool notify_due_dates
        bool notify_projects
        datetime last_login_at
        datetime created_at
        datetime updated_at
    }
    PROJECTS {
        int id PK
        string name
        string project_key UK
        text description
        int owner_id FK
        string status "planning|active|on_hold|completed|archived"
        string priority
        date start_date
        date due_date
        int issue_counter
        datetime created_at
        datetime updated_at
    }
    PROJECT_MEMBERS {
        int id PK
        int project_id FK
        int user_id FK
        string member_role "manager|member"
        datetime joined_at
    }
    ISSUES {
        int id PK
        int project_id FK
        int number
        string issue_key UK
        string title
        text description
        int reporter_id FK
        int assignee_id FK
        string issue_type
        string priority
        string severity
        string status
        string environment
        text steps_to_reproduce
        text expected_result
        text actual_result
        date due_date
        text resolution
        datetime resolved_at
        datetime created_at
        datetime updated_at
    }
    COMMENTS {
        int id PK
        int issue_id FK
        int author_id FK
        text body
        bool is_edited
        datetime edited_at
        datetime created_at
        datetime updated_at
    }
    ATTACHMENTS {
        int id PK
        int issue_id FK
        int uploaded_by_id FK
        string original_filename
        string stored_filename UK
        string content_type
        int size_bytes
        datetime created_at
    }
    NOTIFICATIONS {
        int id PK
        int user_id FK
        int actor_id FK
        string type
        string title
        string message
        string link
        string entity_type
        int entity_id
        bool is_read
        datetime created_at
    }
    ACTIVITY_LOGS {
        int id PK
        int actor_id FK
        string action
        string entity_type
        int entity_id
        int project_id FK
        string field
        text old_value
        text new_value
        string description
        datetime created_at
    }
    REFRESH_TOKENS {
        int id PK
        int user_id FK
        string jti UK
        datetime expires_at
        bool revoked
        datetime created_at
    }
```

## Tables

### users
Accounts and per-user settings. Users are **soft-deleted** (`is_active = false`) because they are referenced by issues, comments and audit rows.

### projects
`project_key` is unique (2–10 chars, starts with a letter), auto-generated from the name when not supplied. `issue_counter` produces per-project issue numbers. **CHECK** `due_date >= start_date`. `owner_id` uses `ON DELETE RESTRICT`.

### project_members
Join table for users and projects with a `member_role`. **UNIQUE** (`project_id`, `user_id`). The creator is added as `manager`.

### issues
`issue_key` = `<PROJECT_KEY>-<number>`, **UNIQUE**; also **UNIQUE** (`project_id`, `number`). Enum columns have CHECK constraints. `resolved_at` is set when an issue is resolved or closed and cleared on reopen.

### comments
`is_edited` / `edited_at` mark edited comments; the previous text is kept in `activity_logs` (`comment_edited`, `old_value`).

### attachments
Metadata only. Files live in `UPLOAD_DIR` under random names (`stored_filename`, **UNIQUE**). Rows cascade with their issue, and files are removed from disk after the transaction commits.

### notifications
In-app notifications. `link` is the frontend route to open (e.g. `/issues/12#comment-4`). `(entity_type, entity_id)` make due-soon reminders idempotent.

### activity_logs
Append-only audit trail. There is **no API to update or delete rows**. `old_value` / `new_value` hold enum values or short text; long text fields are logged as "updated" without duplicating content.

### refresh_tokens
Server-side record of issued refresh tokens (`jti`) for rotation and revocation.

## Foreign keys and cascading rules

| Child → Parent | On delete | Why |
|---|---|---|
| projects.owner_id → users | RESTRICT | Users are deactivated, never hard-deleted |
| project_members → projects / users | CASCADE | Membership disappears with either side |
| issues.project_id → projects | CASCADE | Deleting a (twice-confirmed) project removes its issues |
| issues.reporter_id → users | RESTRICT | Reporter history must remain |
| issues.assignee_id → users | SET NULL | Issue becomes unassigned |
| comments.issue_id → issues | CASCADE | |
| comments.author_id → users | CASCADE | (users are soft-deleted in practice) |
| attachments.issue_id → issues | CASCADE | |
| attachments.uploaded_by_id → users | SET NULL | |
| notifications.user_id → users | CASCADE | |
| notifications.actor_id → users | SET NULL | |
| activity_logs.actor_id → users | SET NULL | Keep the audit row |
| activity_logs.project_id → projects | CASCADE | Project deletion removes its feed (the deletion itself is logged without a project id) |
| refresh_tokens.user_id → users | CASCADE | |

SQLite foreign-key enforcement is enabled with `PRAGMA foreign_keys=ON` on every connection.

## Indexes

| Table | Index | Supports |
|---|---|---|
| users | `email` (unique), `role`, `created_at` | login, role filter |
| projects | `project_key` (unique), `name`, `owner_id`, `status`, `created_at` | lookup, search, visibility |
| project_members | `project_id`, `user_id`, unique pair | membership checks (every permission check) |
| issues | `issue_key` (unique), `(project_id, status)`, `(assignee_id, status)`, `status`, `priority`, `severity`, `issue_type`, `reporter_id`, `due_date`, `resolved_at`, `created_at` | issue search filters, board, dashboard aggregations, overdue queries, trend charts |
| comments | `issue_id`, `author_id`, `created_at` | comment threads |
| attachments | `issue_id`, `uploaded_by_id`, `stored_filename` (unique) | |
| notifications | `(user_id, is_read)`, `created_at` | unread count, list |
| activity_logs | `(entity_type, entity_id)`, `project_id`, `actor_id`, `action`, `created_at` | issue history, project/dashboard feeds, profile activity |
| refresh_tokens | `jti` (unique), `(user_id, revoked)` | refresh / logout |

Constraint names follow a deterministic naming convention (`app/db/base.py`), so future migrations can alter them reliably on both databases.

## Migration commands

```bash
alembic upgrade head          # create / update the schema
alembic downgrade base        # drop everything (development only)
alembic revision --autogenerate -m "describe change"
alembic check                 # fails if models and migrations differ
```
