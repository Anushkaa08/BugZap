
#!/bin/sh
set -e

cd /app

echo "Running database migrations..."
alembic upgrade head

if [ "${SEED_DEMO_DATA:-false}" = "true" ]; then
    python -m app.db.seed
fi

echo "Generating Nginx configuration..."
envsubst '${PORT}' \
    < /etc/nginx/templates/default.conf.template \
    > /etc/nginx/conf.d/default.conf

echo "Starting FastAPI..."
uvicorn app.main:app \
    --host 127.0.0.1 \
    --port 8000 \
    --proxy-headers \
    --forwarded-allow-ips '*' &

echo "Starting Nginx..."
exec nginx -g "daemon off;"
