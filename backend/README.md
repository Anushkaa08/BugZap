# BugZap Backend

FastAPI + SQLAlchemy 2 + Alembic API for BugZap. See the root README for full setup.

```powershell
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements-dev.txt
Copy-Item .env.example .env
alembic upgrade head
python -m app.db.seed           # optional demo data
uvicorn app.main:app --reload   # http://localhost:8000/docs
pytest --cov=app
```

Useful commands:

| Command | Purpose |
|---|---|
| `alembic revision --autogenerate -m "msg"` | New migration after a model change |
| `alembic check` | Verify models and migrations match |
| `python -m app.db.seed --reset` | Wipe and recreate demo data |
| `python scripts/generate_api_docs.py` | Refresh the endpoint table in `docs/API_DOCUMENTATION.md` |
| `ruff check app tests` / `ruff format app tests` | Lint / format |
