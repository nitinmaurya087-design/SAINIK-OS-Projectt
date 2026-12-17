# SAINIK OS — API and Deployment

## 1. Key API Endpoints

- `GET /health` — Service & DB connectivity check.
- `POST /auth/login`, `GET /auth/me` — JWT authentication.
- `GET/POST/PATCH/DELETE /assets` — Asset management (writes require Commander).
- `GET/POST/PATCH /faults` — Fault reporting and triage.
- `GET/POST/PATCH /maintenance` — Maintenance authorization and completion.
- `GET/POST/PATCH /inventory`, `POST /inventory/{id}/adjust|reserve|issue|return`, `GET /inventory/movements` — Inventory & stock movements (unit-scoped when `PRIVACY_STRICT_UNIT_SCOPE=true`).
- `GET /reports/summary`, `GET /reports/export/*.csv`, `GET /reports/export/readiness.pdf` — Reporting & exports.
- `GET /security/diagnostics`, `GET /security/overview`, `GET /audit/logs` — Commander-only security diagnostics.
- `POST /sync/push`, `GET /sync/pull` — Idempotent offline sync.
- `POST /public/contact` — Public evaluation request persistence & optional SMTP notification.

## 2. Environment Variables (Render Backend)

- `ENVIRONMENT=production` (**Required**: enables strict startup validation for `SECRET_KEY`).
- `SECRET_KEY` (**Required**: >= 32 characters, non-default random secret; do not rotate existing production secret without planning session invalidation).
- `DATABASE_URL` (**Required**: Neon PostgreSQL connection string).
- `CORS_ORIGINS` (e.g., `https://sainik-os-frontend.vercel.app`).
- `PRIVACY_STRICT_UNIT_SCOPE` (`true` to enforce unit-level isolation on assets, faults, inventory, and reports).
- Optional SMTP variables (if outbound email notification is enabled):
  - `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM`, `CONTACT_NOTIFY_TO`, `SMTP_USE_TLS`

## 3. Pending Deployment Requirements

- **Not yet deployed**: Local fixes are committed on `main` and require explicit approval before deploying.
- **Database Migration**: Run `alembic upgrade head` (via Render `startCommand`) to apply revision `6d9e3f1a2b4c` adding nullable `inventory_items.unit_name`. Existing rows remain `NULL` (no invented unit ownership).
- **Render Env Check**: Confirm `ENVIRONMENT=production` and an existing strong `SECRET_KEY` (>= 32 chars) are set before restarting the Render service.
