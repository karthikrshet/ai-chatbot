# Deployment

## Docker (recommended)

```bash
cp .env.example .env    # edit it: provider, key, ALLOWED_ORIGINS, secrets
docker compose up -d --build
curl localhost:8787/health
```

The container runs as a non-root user with a read-only filesystem, dropped
capabilities and a health check. `./content` is mounted so you can edit content
and call `/api/admin/reload` without rebuilding.

## Node directly

```bash
npm ci --omit=dev
NODE_ENV=production node src/server.js
```

Use a process manager such as systemd or pm2.

## Behind a reverse proxy (HTTPS)

Nginx example — note `proxy_buffering off` for streaming:

```nginx
server {
  server_name chat.your-domain.com;
  location / {
    proxy_pass http://127.0.0.1:8787;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_buffering off;
  }
}
```

Set `TRUST_PROXY=1` so rate limiting sees real visitor IPs.

## Platforms
Any host that runs Node 20+ or Docker works: Render, Railway, Fly.io,
DigitalOcean App Platform, a VPS, etc. Set the environment variables from
`.env.example` in the platform's dashboard.

## Production checklist
See [SECURITY.md](../SECURITY.md#hardening-checklist-for-production).
