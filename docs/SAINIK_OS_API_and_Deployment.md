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

## 3. Production Deployment & Rollback Status

- **Backend (Render `sainik-os-api`)**: **PRODUCTION-VERIFIED** — Deployment `dep-dchqgfrl550s73fnn77g` (`Live`, `2026-12-17 14:47:40 IST`, commit `5cb233b`), `ENVIRONMENT=production` & `SECRET_KEY` active, Alembic revision `6d9e3f1a2b4c` applied.
- **Frontend (Vercel `sainik-os-frontend`)**: **PRODUCTION-VERIFIED** — Deployment `dpl_4sKrWEhWgC1N7eWSRczGoaVQEURr` (`Ready`, `2026-12-17 14:45:44 IST`, `https://sainik-os-frontend.vercel.app`).
- **Database (Neon `sainik-os`)**: **PRODUCTION-VERIFIED** — Backup branch `backup-pre-6d9e3f1a2b4c` (`br-silent-bonus-beyqzqhm`, parent `production` `br-old-recipe-be4htp2e`, `2026-12-17 14:44:15`); `alembic_version = 6d9e3f1a2b4c`; existing rows preserved (`users=3`, `assets=20`, `faults=23`, `inventory_items=8`).
- **Rollback References**:
  - **Vercel**: Redeploy/promote previous production deployment `dpl_CyNWrAA1zFCa4RjCAPbHsKRDvboQ`.
  - **Render**: Redeploy previous commit `5782161` in Render Dashboard.
  - **Neon**: Restore from backup branch `backup-pre-6d9e3f1a2b4c` (`br-silent-bonus-beyqzqhm`) if ever needed (`6d9e3f1a2b4c` is additive/nullable).
