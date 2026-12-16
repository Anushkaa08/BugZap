# Publishing BugZap to GitHub

Do these steps yourself. Nothing in this project contacts GitHub.

## 1. Check that no secrets will be committed

```powershell
cd BugZap
Get-ChildItem -Recurse -Force -Filter .env | Select-Object FullName   # these must NOT be committed
```

`.gitignore` already excludes `.env`, `*.db`, `backend/uploads/*`, `node_modules`, `venv` and build output. Only the `.env.example` files should be committed.

## 2. Create the local repository and first commit

```powershell
git init -b main
git add .
git status            # review: no .env, no bugzap.db, no node_modules, no venv
git commit -m "feat: BugZap bug tracking and project management system"
```

You may prefer smaller, milestone-style commits for a nicer history, for example:

```powershell
git add backend/app/models backend/migrations backend/alembic.ini
git commit -m "feat(db): SQLAlchemy models and initial Alembic migration"
# …then auth, projects, issues, frontend, tests, docker, docs…
```

## 3. Create the GitHub repository

1. Go to https://github.com/new
2. Name it `BugZap` and add a description, e.g. *Jira-style bug tracker: FastAPI, React, PostgreSQL*.
3. **Do not** tick "Add a README", ".gitignore" or "license" (the project already has them).
4. Click **Create repository**.

## 4. Push

```powershell
git remote add origin https://github.com/<your-username>/BugZap.git
git push -u origin main
```

GitHub may ask you to sign in in the browser, or for a personal access token instead of a password.

## 5. After pushing

- **Actions** tab: the `CI` workflow runs backend tests (SQLite and PostgreSQL), lint, frontend tests and build, and builds both Docker images. Fix anything it reports.
- Add a CI status badge to the top of `README.md`:
  `![CI](https://github.com/<your-username>/BugZap/actions/workflows/ci.yml/badge.svg)`
- Repository **About** section: add topics such as `fastapi`, `react`, `bug-tracker`, `jira-clone`, `postgresql`, `tailwindcss`.
- Optional: enable Dependabot alerts and branch protection on `main` (require CI to pass).
