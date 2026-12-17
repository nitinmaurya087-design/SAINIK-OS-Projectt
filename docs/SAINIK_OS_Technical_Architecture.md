# SAINIK OS — Technical Architecture

## 1. System Overview

- **Frontend**: React 18, TypeScript, Vite 5, Tailwind CSS, Dexie (IndexedDB), Workbox (`vite-plugin-pwa`), MapLibre GL, TerraDraw, Three.js, CesiumJS. Hosted on Vercel (`https://sainik-os-frontend.vercel.app`).
- **Backend**: FastAPI, SQLAlchemy, Alembic, PyJWT, bcrypt. Hosted on Render (`https://sainik-os-api.onrender.com`).
- **Database**: PostgreSQL (Neon) in production; SQLite for local development and isolated testing.

## 2. Security Architecture

- **JWT Authentication (`backend/app/auth.py`, `backend/app/config.py`)**:
  - **IMPLEMENTED / TESTED**: `validate_runtime_security()` enforces that production (`ENVIRONMENT=production`) fails safely at startup if `SECRET_KEY` is empty, uses a known default/example value, or is shorter than 32 characters. Secret values are never logged or included in exceptions.
  - Development and test environments retain an isolated default secret.
- **RBAC & Unit-Scoped Privacy (`backend/app/auth.py`, `backend/app/routers_inventory.py`, `backend/app/routers_reports.py`)**:
  - **IMPLEMENTED / TESTED**: `get_allowed_units(db, user)` centralizes unit-scoping when `PRIVACY_STRICT_UNIT_SCOPE=True` for non-commander users, honoring active `VisibilityGrant` records.
  - `InventoryItem` includes a nullable `unit_name` column (Alembic revision `6d9e3f1a2b4c`) so existing records are preserved without invented ownership.

## 3. Offline-First & PWA Architecture

- **Application Shell (`frontend/vite.config.ts`)**:
  - **IMPLEMENTED / TESTED**: Workbox precaches the app shell (`index.html`, JS/CSS bundles, `icon.svg`, `offline.html`, and `ThreeTacticalViewer-*.js`).
  - `cesium/**` (7.4 MB) and `assets/CesiumGlobeViewer-*` (4.25 MB) are intentionally excluded from precache to prevent excessive bundle bloat.
  - Authenticated API routes (`/auth`, `/sync`, `/faults`, `/dashboard`, `/inventory`, `/maintenance`, `/gis`, `/audit`, `/privacy`, `/telemetry`, `/readiness`, `/assistant`, `/security`, `/reports`, `/public`) use `NetworkOnly` to avoid caching sensitive responses.
- **Offline Field Operations (`frontend/src/db/`, `frontend/src/sync/`)**:
  - **IMPLEMENTED / TESTED**: Dexie IndexedDB stores `assets`, `faults`, `outbox`, `photoQueue`, and `pageCache`. Offline fault submissions write atomically to `faults` + `outbox` with a unique `op_id`, persist across reloads, and sync automatically in FIFO order on reconnect with server-side idempotency (`ProcessedOperation`).
- **Map & 3D Modes (`frontend/src/pages/ForceViewMapPage.tsx`, `frontend/src/components/CesiumGlobeViewer.tsx`)**:
  - **2D MapLibre & 3D CesiumJS**: Require internet connectivity for external imagery tiles (`tile.openstreetmap.org`, `server.arcgisonline.com`, `tile.opentopomap.org`).
  - **3D Three.js Mesh**: Precached and available offline using locally cached assets.
