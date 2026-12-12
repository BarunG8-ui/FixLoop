# FixLoop Deployment Guide

## Current deployment readiness

The repository does not yet provide Dockerfiles, a compose file, CI workflows, reverse-proxy configuration, or a complete environment-variable template. Treat deployment as **not production-ready** until these are added and tested.

## Existing runtime requirements

- Backend: Node.js runtime, Express API, MongoDB connection (`MONGODB_URI`), JWT signing secret (`JWT_SECRET`), frontend origin (`CLIENT_URL`), and optional SMTP configuration (`SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`).
- Frontend: Vite build, API base URL (`VITE_API_URL`).
- `TRUST_PROXY_HOPS` is unset by default. Set it to the exact number of trusted reverse-proxy hops only when the deployed edge sanitizes forwarding headers. Do not use `true` or trust arbitrary client-supplied `X-Forwarded-For` values.
- Auth rate limits are independent: `AUTH_LOGIN_LIMIT` (default 20/15 min, unsuccessful requests), `AUTH_REGISTER_LIMIT` (10/hour), `AUTH_VERIFY_LIMIT` (10/15 min), `AUTH_INVITATION_LIMIT` (10/15 min), `AUTH_RESET_REQUEST_LIMIT` (5/15 min), and `AUTH_RESET_LIMIT` (10/15 min). Matching `*_WINDOW_MS` variables can adjust each period. `API_RATE_LIMIT` remains 200/15 min for other API routes.
- Keep `.env` values in a deployment secret manager. Never copy local credentials into deployment artifacts.
- Configure HTTPS at the edge, restrict CORS to approved frontend origins, and use a MongoDB account scoped to the application database.

## Local build commands

```sh
cd backend && npm test
cd frontend && npm run build && npm run lint
```

## Required before production

1. Add an explicit environment schema and sanitized `.env.example` files.
2. Add reproducible frontend/backend deployment manifests and a health/readiness check.
3. Configure TLS, proxy trust, security headers, CORS origins, database backups, and tested restore procedures.
4. Enforce persisted settings at runtime, define session/token policy, and add monitoring/logging.
5. Run CI with unit tests, isolated MongoDB integration tests, frontend build/lint, dependency scanning, and migration checks.
6. Move the complaint SLA timer to a coordinated job runner before horizontal scaling.

See `docs/CLAUDE_FIXLOOP_AUDIT.md` for the full security and feature gap assessment.
