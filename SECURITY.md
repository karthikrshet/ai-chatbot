# Security Policy

## Reporting a vulnerability

Please **do not** open a public issue. Report privately via
[GitHub Security Advisories](https://github.com/karthikrshet/ai-chatbot/security/advisories/new).
You'll get a reply within 72 hours. Please include steps to reproduce and the impact.

Prompt-injection bypasses are welcome reports too — include the exact message
and the provider/model you used.

## Supported versions

Only the latest release on `main` receives security fixes.

## Hardening checklist for production

- [ ] `NODE_ENV=production`
- [ ] `ALLOWED_ORIGINS` lists only your own site(s)
- [ ] `HISTORY_SECRET` set (`openssl rand -hex 32`)
- [ ] `ADMIN_TOKEN` set, or left empty to disable admin endpoints
- [ ] Served over HTTPS behind a reverse proxy, with `TRUST_PROXY` set correctly
- [ ] LLM API key has a monthly spend limit at your provider
- [ ] `LOG_MESSAGES=false` unless you have a privacy policy covering chat logs

See [docs/security.md](docs/security.md) for how each protection works.
