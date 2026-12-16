#!/bin/sh
# Apply database migrations before starting the API.
set -e
echo "Running database migrations..."
alembic upgrade head
if [ "${SEED_DEMO_DATA:-false}" = "true" ]; then
  python -m app.db.seed
fi
exec "$@"
