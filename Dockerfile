
# Build React frontend
FROM node:22-alpine AS frontend-build
WORKDIR /frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# Run FastAPI + Nginx in one container
FROM python:3.12-slim
WORKDIR /app

RUN apt-get update \
    && apt-get install -y --no-install-recommends nginx gettext-base \
    && rm -rf /var/lib/apt/lists/*

COPY backend/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

COPY backend/alembic.ini backend/pyproject.toml ./
COPY backend/migrations ./migrations
COPY backend/app ./app
COPY backend/docker-entrypoint.sh ./

COPY --from=frontend-build /frontend/dist /usr/share/nginx/html

COPY render-nginx.conf /etc/nginx/templates/default.conf.template
COPY render-entrypoint.sh /app/render-entrypoint.sh

RUN chmod +x /app/render-entrypoint.sh /app/docker-entrypoint.sh

ENV PORT=10000
EXPOSE 10000

CMD ["/app/render-entrypoint.sh"]

