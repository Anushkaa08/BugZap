# Contributing to BugZap

## Workflow

1. Create a branch from `main`: `git checkout -b feature/short-description`
2. Make focused commits using [Conventional Commits](https://www.conventionalcommits.org/): `feat:`, `fix:`, `docs:`, `test:`, `refactor:`, `chore:`
3. Run the checks below, then open a pull request. CI runs the same checks.

## Checks

```bash
# backend
cd backend
ruff check app tests && ruff format --check app tests
pytest --cov=app

# frontend
cd frontend
npm run lint && npm run format:check
npm test
npm run build
```

## Backend conventions

- Routers stay thin; put business rules in `app/services/` and permission rules in `app/core/permissions.py`.
- Raise domain errors from `app/core/exceptions.py` instead of `HTTPException`.
- Every state change that matters should call `activity_service.log(...)`, and `notification_service.notify(...)` if someone should hear about it.
- **Schema changes need a migration:** edit the model, run `alembic revision --autogenerate -m "..."`, review the generated file, and make sure `alembic check` passes. Never rely on `create_all()`.
- Add tests for new endpoints, including permission failures (403/404) and validation (422).

## Frontend conventions

- API calls go through `src/services/endpoints.js`; don't call `axios` directly in components.
- Reuse the components in `src/components/common` (Button, Input, Modal, ConfirmDialog, badges, empty/error states).
- Every async view handles loading, error (with retry) and empty states.
- Destructive actions use `ConfirmDialog`.
- Keep interactive elements keyboard-accessible and labelled.

## Never commit

`.env` files, secrets, `*.db` files, `backend/uploads/*`, `node_modules`, `dist`.
