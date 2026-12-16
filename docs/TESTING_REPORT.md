# BugZap Testing Report

All results below were produced by actually running the commands on 15 Dec 2026 (Linux, Python 3.13, Node 22). Nothing is estimated.

## Summary

| Check | Command | Result |
|---|---|---|
| Backend tests (SQLite) | `pytest` | **68 passed**, 0 failed |
| Backend tests (PostgreSQL 16) | `TEST_DATABASE_URL=… pytest` | **68 passed**, 0 failed |
| Backend coverage | `pytest --cov=app` | **97%** of `app/` (2,083 statements, 55 missed); every service module ≥ 92% |
| Backend lint / format | `ruff check` / `ruff format --check` | clean |
| Migrations vs models | `alembic check` (SQLite and PostgreSQL) | no drift |
| Migration up/down | `alembic upgrade head` → `downgrade base` → `upgrade head` | passed on SQLite and PostgreSQL |
| Frontend tests | `npm test` | **31 passed**, 0 failed |
| Frontend coverage | `npm run test:coverage` | 42% lines (tests target critical flows; see notes) |
| Frontend lint / format | `npm run lint` / `npm run format:check` | clean |
| Production build | `npm run build` | succeeded (route-level code splitting; main bundle ≈ 281 kB / 94 kB gzip) |
| Clean-room setup | fresh copy → README steps | succeeded (see below) |
| Browser end-to-end | Playwright + Chrome against the running app | all scenarios passed |
| Docker | `docker compose config` | configuration valid; **images not built** (no Docker daemon available) |

## Backend test suite (68 tests)

| File | Covers |
|---|---|
| `test_auth.py` (10) | bcrypt hashing; first user becomes admin; admin can't be self-assigned; weak passwords / bad emails / duplicate emails rejected; login success and identical failure messages (no account enumeration); expired, forged and wrong-type tokens rejected; refresh rotation and reuse detection; logout revocation; password change revokes sessions; deactivated users blocked; profile update and image-URL validation |
| `test_users.py` (8) | Admin-only user creation; list / search / role filter / pagination; non-admins only see active users; profile stats; users can't edit others or escalate their own role; unique emails; deactivation rules (no self-deactivation, last admin protected); settings round-trip |
| `test_projects.py` (12) | Only admin/PM can create; unique key generation and validation; creator is manager; date validation; visibility limited to members (404 for others); edit permissions; search and sort; member add / duplicate / promote / remove; removing a member unassigns their open issues; archive → read-only → delete safeguards (must be archived + typed key, owner/admin only); activity feed; ownership transfer |
| `test_issues.py` (13 + 4 parametrised) | Sequential keys and creation logging; validation; assignee must be a project member; outsiders get 404 everywhere; per-field change tracking; edit permissions; assignment and notification; **full lifecycle**; developers can't resolve; invalid transitions (4 cases); reporter can reopen; status notifications (never to the actor); delete permissions; search, every filter, sort by priority/title, pagination limits, invalid sort field rejected; detail flags |
| `test_collaboration.py` (10) | Comment CRUD, chronological order, edit history, own-only edit, manager moderation; comment notifications; notification preferences; read / unread / read-all and ownership; project-invitation notification; due-soon reminders generated once; attachment upload/download/delete with permissions; rejects executables, fake PNGs, empty files, oversized files; path-traversal names neutralised; audit log has no write API; dashboard feed scoped |
| `test_dashboard.py` (3) | Empty dashboard; every KPI and chart series checked against known data; results scoped to visible projects |
| `test_integration_workflow.py` (1) | Register → login → create project → add members → QA reports bug → PM assigns → developer works → QA sends back → developer resubmits → QA resolves → dashboard updates → activity log records all 9 steps in order → notifications reach the right people |
| `test_platform.py` (8) | Migrations create all tables, match the models and downgrade cleanly; health check; OpenAPI paths; consistent error format; login rate limiting (429); CORS allows only configured origins; WebSocket rejects bad tokens and pushes on new notifications; `.env` comma-separated lists |

The test fixtures build the schema by running the **real Alembic migrations**, so every test run also verifies the migrations.

## Frontend test suite (31 tests)

| File | Covers |
|---|---|
| `utils.test.js` (10) | Kanban drop rules (valid moves, invalid moves, reopen on Open), grouping; date parsing / due labels / relative time; API error messages; query-param serialisation; activity sentences |
| `auth.test.jsx` (10) | Login validation, success redirect, API error display; registration validation (password rules, confirmation), role selection, no admin option; protected route redirect, session restore, invalid-token cleanup, role-restricted route |
| `pages.test.jsx` (11) | Dashboard renders API figures and empty-chart states; error state with retry; projects list and progress; project creation; developers can't create projects; issue creation (validation and exact payload); server error display; status change on the issue page; permission error surfaced; issue table rendering, sorting and empty state |

**Coverage note:** 42% line coverage reflects that tests focus on behaviour with real risk (auth, routing guards, forms, workflow rules, error handling) rather than rendering every presentational component. The browser run below covers the remaining screens.

## Browser end-to-end verification (Playwright + Chrome)

The real backend (seeded SQLite) and the Vite dev server were run together and driven through a real browser:

| Scenario | Result |
|---|---|
| Visiting a protected page while signed out redirects to login, then back after sign-in | ✅ |
| Wrong password shows "Incorrect email or password." | ✅ |
| Dashboard KPIs match the database (3 projects, 28 issues, 21 open, 7 resolved, 3 critical, 12 overdue) | ✅ |
| All 14 pages render (light, dark, 390 px mobile) with **no JavaScript errors** | ✅ |
| Create issue through the form (project, priority, assignee, environment, steps) | ✅ |
| Comment, edit comment ("edited" marker), upload attachment; all appear in History | ✅ |
| Kanban drag Open → In Progress is **saved in the database** (verified with a separate API call) | ✅ |
| Invalid drag In Progress → Closed is refused with a message and the card reverts | ✅ |
| Real-time: another user assigns an issue and the notification appears without a page reload | ✅ |
| WebSocket token is not written to the server access log | ✅ |
| Sign out | ✅ |

## Clean-room setup verification

A fresh copy of the project (no `node_modules`, virtualenv or database) was set up by following the README exactly: `venv` → `pip install -r requirements-dev.txt` → copy `.env.example` → `alembic upgrade head` → `python -m app.db.seed` → `uvicorn`, then `npm ci` → lint → test → build → `npm run dev`, then signing in through the browser.

This run **found a real bug**: the comma-separated `CORS_ORIGINS` in `.env.example` crashed settings loading (pydantic-settings expected JSON). It was fixed (`NoDecode` plus a validator that accepts both formats), a regression test was added, and the clean-room run then passed end to end.

## Production-mode checks (PostgreSQL, without Docker)

| Check | Result |
|---|---|
| API refuses to start with `ENVIRONMENT=production` and the default `SECRET_KEY` | ✅ `RuntimeError` |
| `docker-entrypoint.sh` runs migrations, then starts uvicorn | ✅ |
| Seed script refuses to run in production | ✅ |
| Health endpoint reports the database as `ok` | ✅ |

## Not verified here

- **Docker images:** no Docker daemon was available in the build environment. The Dockerfiles and `docker-compose.yml` are written and `docker compose config` validates them, but `docker compose up --build` was **not** run. The CI workflow builds both images on GitHub.
- **Windows:** the commands were run on Linux. The PowerShell instructions use the standard equivalents (`.\venv\Scripts\Activate.ps1`, `Copy-Item`), and every dependency publishes Windows wheels, but they were not executed on Windows.
- **GitHub Actions:** the workflow was written locally and has not been run on GitHub.
