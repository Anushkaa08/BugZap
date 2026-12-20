# ⚡ BugZap

**Intelligent Bug Tracking and Project Management System**: a full-stack, Jira-style issue tracker built with **FastAPI, SQLAlchemy, Alembic, PostgreSQL/SQLite, React, Vite and Tailwind CSS**.

[![Live Demo](https://img.shields.io/badge/Live%20Demo-bugzap--frontend.vercel.app-brightgreen?style=for-the-badge&logo=vercel&logoColor=white)](https://bugzap-frontend.vercel.app)

![Dashboard](docs/screenshots/dashboard.png)

---

## Contents

- [Live Demo](#live-demo)
- [Problem statement](#problem-statement)
- [Features](#features)
- [Tech stack](#tech-stack)
- [Architecture](#architecture)
- [Quick start on Windows (PowerShell)](#quick-start-on-windows-powershell)
- [Quick start on macOS / Linux](#quick-start-on-macos--linux)
- [Demo accounts](#demo-accounts)
- [Running the tests](#running-the-tests)
- [Docker](#docker)
- [Environment variables](#environment-variables)
- [Project structure](#project-structure)
- [Screenshots](#screenshots)
- [Documentation](#documentation)
- [Future improvements](#future-improvements)

## Live Demo

🚀 **Live Application:** [https://bugzap-frontend.vercel.app](https://bugzap-frontend.vercel.app)

Try BugZap directly in your browser without installing anything.

## Problem statement

Software teams lose time when bugs live in chat threads, spreadsheets and inboxes. Nobody knows who owns what, which fixes were verified, or whether quality is getting better or worse.

BugZap gives developers, QA engineers, project managers and administrators one place to **report, prioritise, assign, track and resolve** defects. Every change is recorded in an audit trail, and every number on the dashboard is computed from the database.

## Features

| Area | What you get |
|---|---|
| **Authentication** | Registration, login, logout, bcrypt password hashing, JWT access tokens plus rotating single-use refresh tokens, automatic session refresh, password change (signs out other sessions), rate-limited auth endpoints |
| **Roles and permissions** | Admin, Project Manager, Developer and QA Tester, plus per-project roles (owner / manager / member). Enforced on the **backend**; the UI only reflects them |
| **Users** | Team directory with search, role and status filters; admins create users, change roles and deactivate or reactivate accounts (soft delete keeps history intact); profile pages with workload stats |
| **Projects** | Create / edit / archive / restore; delete only after archiving **and** typing the project key; unique auto-generated keys (`CP`, `MBA`, …); members and managers; progress tracking; search, filter and sort |
| **Issues** | Bug / feature / task / improvement / documentation; priority, severity, environment, reproduction steps, expected vs actual result, due date, resolution. Per-project keys (`CP-12`). Enforced lifecycle rules |
| **Kanban board** | Drag and drop between Open, In Progress, In Review, Resolved and Closed. Each move is validated, saved through the API and rolled back if the server refuses. Filter by project, priority, assignee and type |
| **Comments** | Add, edit own (marked "edited", previous text kept in the history), delete own; managers can moderate |
| **Attachments** | Upload, download and delete. Extension allow-list, file-signature checks, 5 MB limit, randomised storage names, authenticated downloads |
| **Notifications** | Stored in the database: assignment, comment, status change, project invitation and due-soon/overdue reminders. Unread badge, mark one or all as read, per-user preferences. **Real-time via WebSocket**, with polling as a fallback |
| **Activity log** | Append-only audit trail (actor, action, entity, field, old → new value, timestamp) for issues, comments, projects, members and users |
| **Dashboard** | 7 live KPIs and 6 Recharts charts (status, priority, created vs resolved over time, project progress, workload by assignee), recent activity, empty states |
| **Search** | Global debounced search bar, plus full filtering by project, status, priority, severity, type, assignee, reporter, date range and overdue. Sorting, pagination, shareable URLs, indexed columns |
| **UX** | Responsive (desktop / tablet / mobile), light / dark / system theme, loading skeletons, error states with retry, empty states, confirmation dialogs, toasts, keyboard-accessible menus and drag and drop |

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 18, Vite, JavaScript, Tailwind CSS, React Router, Axios, Recharts, Lucide React, React Hook Form, dnd-kit |
| Backend | Python 3.11+, FastAPI, SQLAlchemy 2, Pydantic v2, Alembic, PyJWT, bcrypt |
| Database | SQLite for local development and tests, PostgreSQL 16 for production (both are tested) |
| Testing | Pytest, FastAPI TestClient, pytest-cov, Vitest, React Testing Library |
| DevOps | Docker, Docker Compose, nginx, GitHub Actions |

## Architecture

```mermaid
flowchart LR
    U[Browser<br/>React SPA] -- "REST /api + JWT" --> API
    U -- "WebSocket /api/ws/notifications" --> API
    subgraph Backend [FastAPI]
      API[Routers] --> SVC[Services<br/>business rules]
      SVC --> PERM[Permissions<br/>RBAC + lifecycle]
      SVC --> ORM[SQLAlchemy models]
    end
    ORM --> DB[(PostgreSQL / SQLite)]
    SVC --> FS[(Uploads folder)]
```

More detail, including the ER diagram, auth flow and issue lifecycle, is in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and [docs/DATABASE_SCHEMA.md](docs/DATABASE_SCHEMA.md).

---

## Quick start on Windows (PowerShell)

**Prerequisites:** [Python 3.11 – 3.13](https://www.python.org/downloads/) (tick *Add python.exe to PATH*), [Node.js 20+](https://nodejs.org/) and Git. Open the `BugZap` folder in VS Code and use two terminals (**Terminal → New Terminal**).

### Terminal 1: backend (http://localhost:8000)

```powershell
cd backend
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements-dev.txt
Copy-Item .env.example .env
alembic upgrade head
python -m app.db.seed          # optional demo data (see "Demo accounts")
uvicorn app.main:app --reload
```

**"running scripts is disabled on this system"?** PowerShell blocks the activation script by default. Pick one:

- Allow it for this terminal only: `Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass`, then run `.\venv\Scripts\Activate.ps1` again.
- Allow local scripts for your user permanently: `Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned`
- Or skip activation and call the venv's Python directly:

  ```powershell
  .\venv\Scripts\python.exe -m pip install -r requirements-dev.txt
  .\venv\Scripts\python.exe -m alembic upgrade head
  .\venv\Scripts\python.exe -m app.db.seed
  .\venv\Scripts\python.exe -m uvicorn app.main:app --reload
  ```

- Or use Command Prompt instead: `venv\Scripts\activate.bat`

### Terminal 2: frontend (http://localhost:5173)

```powershell
cd frontend
npm install
npm run dev
```

### Open the app

| What | URL |
|---|---|
| Web app | http://localhost:5173 |
| API | http://localhost:8000 |
| Swagger / OpenAPI docs | http://localhost:8000/docs |
| Health check | http://localhost:8000/api/health |

In development the Vite server proxies `/api` (including the WebSocket) to port 8000, so you don't need any CORS setup.

## Quick start on macOS / Linux

```bash
# backend
cd backend
python3 -m venv venv && source venv/bin/activate
pip install -r requirements-dev.txt
cp .env.example .env
alembic upgrade head
python -m app.db.seed            # optional
uvicorn app.main:app --reload

# frontend (new terminal)
cd frontend && npm install && npm run dev
```

## Database setup

- **Default:** SQLite file `backend/bugzap.db`, created by `alembic upgrade head`. Nothing to install.
- **PostgreSQL:** create a database and user, then set `DATABASE_URL` in `backend/.env`:

  ```
  DATABASE_URL=postgresql+psycopg2://bugzap:your-password@localhost:5432/bugzap
  ```

  and run `alembic upgrade head`.
- **Migrations:** the schema is managed only by Alembic (`backend/migrations/versions`). The app never auto-creates tables.

  ```powershell
  alembic upgrade head                            # apply all migrations
  alembic downgrade -1                            # roll back one migration
  alembic revision --autogenerate -m "add field"  # after changing a model
  alembic check                                   # verify models and migrations match
  ```

- **Reset demo data:** `python -m app.db.seed --reset` (deletes **all** data first).

## Demo accounts

`python -m app.db.seed` creates 6 users, 3 projects and 28 issues with realistic history, so the dashboard and charts have data. All demo accounts use the password in `SEED_DEMO_PASSWORD` (default **`BugZap@123`**):

| Email | Role |
|---|---|
| `admin@bugzap.dev` | Admin |
| `pm@bugzap.dev` | Project Manager |
| `dev@bugzap.dev` | Developer |
| `sneha@bugzap.dev`, `kabir@bugzap.dev` | Developer |
| `qa@bugzap.dev` | QA Tester |

> ⚠️ Demo credentials are for local development only. The seed script refuses to run when `ENVIRONMENT=production`, and the API refuses to start in production with the default `SECRET_KEY`.

Without seeding, the **first account you register becomes the admin**.

## Running the tests

```powershell
# Backend: 67 tests (unit, API, permissions, migrations, WebSocket, full workflow)
cd backend
pytest
pytest --cov=app --cov-report=term-missing      # coverage report
ruff check app tests                            # lint

# Optional: run the same suite against PostgreSQL (use an EMPTY database)
$env:TEST_DATABASE_URL="postgresql+psycopg2://bugzap:bugzap@localhost:5432/bugzap_test"; pytest

# Frontend: 31 tests
cd frontend
npm test
npm run test:coverage
npm run lint
npm run build
```

See [docs/TESTING_REPORT.md](docs/TESTING_REPORT.md) for the latest verified results.

## Docker

```powershell
Copy-Item .env.example .env    # then set POSTGRES_PASSWORD and a long random SECRET_KEY
docker compose up --build
```

| Service | URL |
|---|---|
| Web app (nginx) | http://localhost:8080 |
| API + Swagger | http://localhost:8000/docs |
| PostgreSQL | internal only (`db:5432`) |

The backend container runs `alembic upgrade head` on start. Uploads and database data are stored in named volumes. To load demo data in a **non-production** stack, set `ENVIRONMENT=development`, `SEED_DEMO_DATA=true` and a `SEED_DEMO_PASSWORD` in `.env`.

## Environment variables

Backend (`backend/.env`, template in `backend/.env.example`):

| Variable | Default | Purpose |
|---|---|---|
| `ENVIRONMENT` | `development` | `production` enables the strict secret check and blocks demo seeding |
| `DATABASE_URL` | `sqlite:///backend/bugzap.db` | SQLAlchemy URL (SQLite or `postgresql+psycopg2://…`) |
| `SECRET_KEY` | dev placeholder | JWT signing key. **Required** in production |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `30` | Access token lifetime |
| `REFRESH_TOKEN_EXPIRE_DAYS` | `7` | Refresh token lifetime |
| `CORS_ORIGINS` | `http://localhost:5173,…` | Allowed browser origins |
| `UPLOAD_DIR` | `backend/uploads` | Attachment storage folder |
| `MAX_UPLOAD_SIZE_MB` | `5` | Attachment size limit |
| `RATE_LIMIT_ENABLED` / `AUTH_RATE_LIMIT_PER_MINUTE` | `true` / `10` | Login / register / refresh throttling per IP |
| `SEED_DEMO_PASSWORD` | `BugZap@123` | Password for demo accounts |

Frontend (`frontend/.env`, optional): `VITE_API_URL` (only when the API is on another origin) and `VITE_PROXY_TARGET` (dev proxy target).

## Project structure

```
BugZap/
├── backend/
│   ├── app/
│   │   ├── api/            # deps.py (auth, roles), router.py, routes/ (auth, users, projects, issues, dashboard, notifications)
│   │   ├── core/           # config, security (bcrypt + JWT), permissions (RBAC + lifecycle), exceptions
│   │   ├── db/             # engine/session, declarative base, seed.py
│   │   ├── middleware/     # rate limiter
│   │   ├── models/         # SQLAlchemy models + enums
│   │   ├── schemas/        # Pydantic request/response models
│   │   ├── services/       # business logic (one module per domain) + realtime WebSocket hub
│   │   ├── utils/          # pagination
│   │   └── main.py         # app factory, CORS, security headers, health
│   ├── migrations/         # Alembic env + versions
│   ├── scripts/            # generate_api_docs.py
│   ├── tests/              # pytest suite
│   ├── Dockerfile, docker-entrypoint.sh, alembic.ini, pyproject.toml
│   └── requirements.txt / requirements-dev.txt / .env.example
├── frontend/
│   ├── src/
│   │   ├── components/     # common/ layout/ dashboard/ issues/ projects/ charts/
│   │   ├── context/        # Auth, Theme, Toast, Notification providers
│   │   ├── hooks/          # useAsync, useDebounce, useLookups, …
│   │   ├── pages/          # one file per route (14 pages)
│   │   ├── routes/         # ProtectedRoute / PublicOnlyRoute
│   │   ├── services/       # axios client (token refresh) + typed endpoint helpers
│   │   ├── utils/          # constants, formatting, kanban rules, validation
│   │   └── test/           # Vitest + React Testing Library
│   ├── Dockerfile, nginx.conf, vite.config.js, tailwind.config.js, eslint.config.js
├── docs/                   # ARCHITECTURE, DATABASE_SCHEMA, API_DOCUMENTATION, USER_GUIDE, TESTING_REPORT, GITHUB_PUBLISHING, screenshots/
├── .github/workflows/ci.yml
├── docker-compose.yml, .env.example, .gitignore, LICENSE, CONTRIBUTING.md
└── README.md
```

## Screenshots

| | |
|---|---|
| ![Kanban](docs/screenshots/kanban.png) | ![Issue details](docs/screenshots/issue-details.png) |
| ![Issues](docs/screenshots/issues.png) | ![Project](docs/screenshots/project-details.png) |
| ![Dark dashboard](docs/screenshots/dashboard-dark.png) | ![Dark kanban](docs/screenshots/kanban-dark.png) |

## Documentation

- [Architecture](docs/ARCHITECTURE.md): layers, request flow, auth flow, real-time notifications, design decisions
- [Database schema](docs/DATABASE_SCHEMA.md): ER diagram, tables, constraints, indexes
- [API documentation](docs/API_DOCUMENTATION.md): conventions, permissions matrix, all endpoints
- [User guide](docs/USER_GUIDE.md): how to use BugZap by role
- [Testing report](docs/TESTING_REPORT.md): verified results
- [Publishing to GitHub](docs/GITHUB_PUBLISHING.md)
- [Contributing](CONTRIBUTING.md)

## Future improvements

- Redis-backed rate limiting and WebSocket fan-out, for running several API instances
- Email notifications and daily digests
- Sprints / milestones, story points and burndown charts
- Saved filters, labels and custom fields
- Full-text search (PostgreSQL `tsvector`) and @mentions in comments
- Object storage (S3) for attachments with virus scanning
- Playwright end-to-end tests in CI

## License

[MIT](LICENSE)