# BugZap Architecture

## System overview

```mermaid
flowchart TB
    subgraph Client["Browser"]
        SPA["React SPA (Vite build)<br/>React Router · Context providers · Axios"]
    end
    subgraph Edge["nginx (Docker) / Vite dev proxy"]
        STATIC["Static files"]
        PROXY["/api reverse proxy<br/>REST + WebSocket upgrade"]
    end
    subgraph API["FastAPI application"]
        R["Routers<br/>api/routes/*"]
        D["Dependencies<br/>get_db · get_current_user · require_roles"]
        S["Services<br/>project · issue · comment · attachment<br/>notification · activity · dashboard · auth · user"]
        P["core/permissions.py<br/>RBAC + issue lifecycle"]
        RT["services/realtime.py<br/>WebSocket hub"]
        M["SQLAlchemy models"]
    end
    DB[("PostgreSQL 16<br/>(SQLite in dev/tests)")]
    FS[("Uploads volume")]

    SPA --> STATIC
    SPA --> PROXY --> R
    R --> D --> S
    S --> P
    S --> M --> DB
    S --> FS
    S -. after commit .-> RT -. push .-> SPA
```

## Backend layers

| Layer | Location | Responsibility |
|---|---|---|
| Routers | `app/api/routes/` | HTTP concerns only: parse/validate input (Pydantic), call a service, shape the response. No business rules. |
| Dependencies | `app/api/deps.py` | DB session per request, JWT → `User`, role guards (`AdminUser`). |
| Services | `app/services/` | All business logic, permission checks, activity logging and notifications. Each command commits its own transaction. |
| Permissions | `app/core/permissions.py` | Single source of truth for who can do what, and the issue status transition graph. |
| Models | `app/models/` | SQLAlchemy 2 typed models; enums stored as `VARCHAR + CHECK` for portability. |
| Schemas | `app/schemas/` | Request/response contracts; validation such as password strength and date order. |
| Migrations | `migrations/` | Alembic. The application **never** calls `create_all()`. |

Because the rules live in services, the same rule applies whether a status change comes from the issue page, the Kanban board or a raw API call.

### Error handling

`app/core/exceptions.py` defines domain errors (`NotFoundError`, `PermissionDeniedError`, `ConflictError`, `ValidationFailedError`, …) and converts them into a consistent JSON shape: `{"detail", "code"}`. Integrity errors become `409`, and unexpected errors become a generic `500` without leaking stack traces. Resources in projects the user cannot see return **404, not 403**, so private ids cannot be probed.

## Authentication flow

```mermaid
sequenceDiagram
    participant B as Browser
    participant A as FastAPI
    participant D as Database
    B->>A: POST /api/auth/login {email, password}
    A->>D: find user, bcrypt.checkpw
    A->>D: store refresh token jti (refresh_tokens)
    A-->>B: access_token (30 min) + refresh_token (7 days)
    B->>A: GET /api/issues (Authorization: Bearer access)
    A-->>B: 200
    Note over B,A: …access token expires…
    B->>A: GET /api/issues
    A-->>B: 401 token_expired
    B->>A: POST /api/auth/refresh {refresh_token}
    A->>D: verify jti not revoked → revoke it, store new jti
    A-->>B: new access + refresh tokens
    B->>A: retry GET /api/issues
    A-->>B: 200
    B->>A: POST /api/auth/logout {refresh_token}
    A->>D: revoke jti
```

- Passwords: bcrypt (cost 12). The policy is at least 8 characters, with a letter and a digit, and at most 72 bytes.
- Tokens: HS256 JWTs that carry a `type` claim, so a refresh token cannot be used as an access token.
- Refresh tokens rotate: each one is single use, and changing your password or being deactivated revokes them all.
- The frontend Axios interceptor queues concurrent requests behind a single refresh. If the refresh fails, it fires `bugzap:session-expired`; the user is logged out and told why.
- Login, register and refresh are rate limited per IP (an in-memory sliding window; swap in Redis when scaling out).

**Trade-off:** tokens are stored in `localStorage` for simplicity. A hardened deployment could move the refresh token to an `HttpOnly` cookie. Short-lived access tokens and server-side revocation limit the damage if a token is stolen.

## Authorisation model

Two levels of roles:

- **Global role** (`users.role`): `admin`, `project_manager` (may create projects), `developer`, `qa_tester`.
- **Project role** (derived): `owner` (`projects.owner_id`), `manager` / `member` (`project_members.member_role`).

```mermaid
flowchart LR
    U[User] -->|admin| ALL[Everything]
    U -->|owner / manager of project| MANAGE[Edit project · members · delete issues · moderate comments]
    U -->|member| WORK[View · create issues · comment · attach]
    WORK -->|reporter / assignee / QA| EDIT[Edit issue · change assignee · move status]
    EDIT -->|QA, manager or admin| VERIFY[Resolve · Close · Reopen]
```

## Issue lifecycle

```mermaid
stateDiagram-v2
    [*] --> Open
    Open --> InProgress: start work
    Open --> Closed: won't fix / duplicate
    InProgress --> Open: stop work
    InProgress --> InReview: send for review
    InReview --> InProgress: changes requested
    InReview --> Resolved: QA verifies ✔
    Resolved --> Closed: QA / manager
    Resolved --> Reopened: still broken
    Closed --> Reopened
    Reopened --> InProgress
    Reopened --> Closed
```

Moving to **Resolved / Closed / Reopened** requires a QA tester, a project manager or an admin; the reporter may also reopen their own issue. The Kanban board mirrors these rules (`src/utils/kanban.js`) for instant feedback, but the backend is authoritative. Dropping a resolved or closed card on **Open** means *Reopened*.

## Main workflow

```mermaid
sequenceDiagram
    actor PM as Project Manager
    actor QA as QA Tester
    actor Dev as Developer
    participant BZ as BugZap
    PM->>BZ: create project, add Dev + QA
    BZ-->>Dev: 🔔 added to project
    QA->>BZ: report bug (steps, expected vs actual)
    PM->>BZ: assign to Dev
    BZ-->>Dev: 🔔 assigned
    Dev->>BZ: In Progress → In Review (+ comment)
    BZ-->>QA: 🔔 status changed / comment
    QA->>BZ: Resolve with resolution note
    BZ-->>Dev: 🔔 resolved
    Note over BZ: activity_logs records every step,<br/>dashboard counts update immediately
```

## Real-time notifications

1. A service calls `notification_service.notify(...)`. This writes a `Notification` row (respecting user preferences, and never notifying the actor) and queues the recipient's id on the SQLAlchemy session.
2. A SQLAlchemy `after_commit` listener (`services/realtime.py`) sends `{"type": "notification"}` to that user's open WebSockets, using `asyncio.run_coroutine_threadsafe` because route handlers run in a threadpool. A rollback drops the queue, so clients are never told about data that wasn't saved.
3. The client re-fetches the unread count / list over REST. If the socket can't connect, the frontend polls every 60 seconds.
4. Due-date reminders are created lazily and idempotently when a user's notifications are fetched, so no scheduler process is needed.

The connection hub is in-process. For several API replicas, swap it for Redis pub/sub without changing the services.

## Frontend architecture

| Concern | Implementation |
|---|---|
| Routing | `App.jsx`, with route-level code splitting (`React.lazy`) and `ProtectedRoute` / `PublicOnlyRoute` guards |
| Server state | `useAsync` hook (loading / error / data / reload, stale-response protection) |
| Global state | Contexts: `AuthContext`, `ThemeContext`, `ToastContext`, `NotificationContext` |
| API | `services/api.js` (Axios instance, token refresh, error messages) + `services/endpoints.js` |
| Forms | React Hook Form with client validation that mirrors server rules; server errors shown inline |
| URL state | Issue filters, search, sort and page live in the query string (shareable, survive refresh) |
| Drag and drop | dnd-kit (pointer + keyboard sensors) with an optimistic update and rollback |
| Styling | Tailwind CSS, class-based dark mode applied before first paint (no flash) |

## Key design decisions

| Decision | Reason |
|---|---|
| Sync SQLAlchemy + FastAPI threadpool | Simpler and well-supported; plenty for this workload |
| Enums as `VARCHAR + CHECK` | The same migration runs on SQLite and PostgreSQL; new values need no `ALTER TYPE` |
| Soft-delete users | Users own issues, comments and audit rows; history must stay intact |
| Archive before delete + typed key | Two deliberate steps prevent accidental loss of a whole project |
| Per-project issue numbers with a row lock | Readable keys (`CP-12`) without gaps or races (`SELECT … FOR UPDATE`) |
| `project_id` denormalised on `activity_logs` | Project / dashboard activity feeds are one indexed query |
| Tests run real Alembic migrations | Every test run proves the migrations and the models agree |
