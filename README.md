# SAINIK OS — Tactical Asset & Command Management Platform

SAINIK OS is an offline-first tactical command, fleet telemetry, and field fault-reporting platform built for real-time operational visibility across 20 fictional tactical assets.

## Architecture

- **Backend (`backend/`)**: FastAPI + SQLAlchemy + Alembic, SQLite (`sainik_os.db`, local default) & Neon PostgreSQL (`postgresql+psycopg://`, production), JWT authentication, Pydantic v2 schemas, idempotent demo seeding, `ProcessedOperation` deduplication, `SyncChangeLog` sequence tracking, and pure-Python CSV/PDF reporting.
- **Telemetry Simulator (`backend/simulator.py`)**: Python GPS simulator that authenticates against `/auth/login` and streams position/heading/speed updates for operational mobile assets every 2.5 seconds.
- **Frontend (`frontend/`)**: React 18 + TypeScript + Vite + Tailwind CSS (Military C2 `#101713` / `#19231D` / `#526B45` tactical theme) + React Router + MapLibre GL JS + TerraDraw + CesiumJS 3D Globe + Three.js 3D Tactical Mesh + Recharts + Dexie.js (IndexedDB) + Vite PWA (`vite-plugin-pwa`).

## Production Deployment

- **Live Frontend (Vercel)**: https://sainik-os-frontend.vercel.app
- **Live Backend (Render)**: https://sainik-os-api.onrender.com (`/health` -> `200 OK`)
- **Database (Neon PostgreSQL)**: Managed PostgreSQL 16 (`DATABASE_URL` configured on Render; Alembic migration `1e5afc21636b` applied)
- **GitHub Repository**: https://github.com/nitinmaurya087-design/SAINIK-OS-Projectt
- **Render Blueprint (`render.yaml`)**:
  - Deploys `sainik-os-api` FastAPI service on the free tier (`alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port $PORT`).
  - Set `DATABASE_URL` (Neon/PostgreSQL connection string) and `CORS_ORIGINS=https://sainik-os-frontend.vercel.app` on Render.
  - Set `VITE_API_BASE_URL=https://sainik-os-api.onrender.com` in Vercel Project Settings -> Environment Variables and redeploy.

## Documentation Index

- [Architecture Overview](docs/ARCHITECTURE.md)
- [API Documentation](docs/API_DOCUMENTATION.md)
- [Database Schema](docs/DATABASE_SCHEMA.md)
- [Offline-First Sync Design](docs/OFFLINE_SYNC.md)
- [Docker Setup](docs/DOCKER_SETUP.md)
- [Testing Guide](docs/TESTING_GUIDE.md)
- [Demonstration Guide](docs/DEMO_GUIDE.md)
- [Security Model](docs/SECURITY.md)
- [Map Data Sources & Offline Tiles](docs/MAP_DATA_SOURCES.md)
- [Privacy & Unit Visibility Model](docs/PRIVACY_MODEL.md)
- [PostgreSQL / PostGIS Setup](docs/POSTGRESQL_SETUP.md)
- [GIS & GeoTwin 2D/3D Integration](docs/GIS_GEOTWIN_INTEGRATION.md)

## Features

- **Commander Dashboard (`/`)**: Server-confirmed KPIs, demo readiness percentage (`(operational_assets / total_assets) * 100`), open critical faults, low/out-of-stock parts, maintenance backlog, and offline sync telemetry.
- **ForceView Live Map (`/map`)**: MapLibre GL JS (Street OSM, Satellite, Hybrid, Terrain), TerraDraw polygon/rectangle AOI drawing & analysis, CesiumJS 3D Globe, Three.js 3D Tactical Mesh, layer controls, coordinate/asset search, and live GPS polling.
- **Asset Management (`/assets`)**: Search, filtering, detail panel, and commander-only CRUD.
- **Inventory & Spare Parts (`/inventory`)**: Catalogue search, category & stock-level filters, low/out-of-stock warnings, commander stock adjustments, spare-part reserve/issue/return, and stock movement audit log.
- **Maintenance Operations (`/maintenance`)**: Commander-authorized maintenance work orders linked to faults/assets, automatically restoring asset readiness on completion.
- **Reports, Exports & Audit (`/reports`)**: Live PostgreSQL-computed fleet readiness summary, date-range filters, CSV exports (Assets, Faults, Inventory, Maintenance, Commander-only Audit), PDF Readiness Report (`/reports/export/readiness.pdf`), and SHA-256 tamper-evident audit log viewer.
- **Field Reporting (`/field`)**: Offline-first fault reporting with atomic IndexedDB outbox, exponential backoff, conflict resolution, photo queue, QR fallback, voice transcription fallback, and PWA support.

## Security & Educational Disclaimer

- SAINIK OS is a **fictional educational prototype** and is not intended or approved for real military or operational deployment.
- Demo credentials (`commander` / `Commander@123`, `technician` / `Tech@123`) are for local demonstration only; do not use default `SECRET_KEY` or demo passwords in production.

## Offline-First Architecture (Days 11–14)

### IndexedDB Schema (`frontend/src/db/database.ts`)

Dexie database `sainik_os_offline_db` with three stores:

1. **`faults`**: `local_id, server_id, asset_id, status, sync_status, created_at`
   - Stores local and server-pulled fault records with `sync_status` (`PENDING | SYNCING | SYNCED | FAILED | CONFLICT`) and `last_sync_error`.
2. **`outbox`**: `op_id, local_id, status, next_retry_at, created_at`
   - Stores queued mutations with `op_id` (UUID via `crypto.randomUUID()`), `operation_type`, `base_version`, `retry_count`, `next_retry_at`, and `conflict_info`.
3. **`syncMeta`**: `key`
   - Stores persistent `pull_cursor`, `last_success_sync`, and `cached_assets` (never stores JWT tokens or passwords).

### Outbox Operation Lifecycle

1. **Atomic Local Write**: Submitting a fault on `/field` writes both the `LocalFault` and `OutboxOperation` inside a single `db.transaction("rw", db.faults, db.outbox, ...)` call. If either write fails, both roll back.
2. **Offline Queuing**: When `navigator.onLine` is `false`, the report stays `PENDING` in IndexedDB and the UI shows an `OFFLINE` badge without false server-success messages.
3. **Sync Triggers**: `startSyncScheduler()` triggers `flushOutbox()` on `window` `online` event, app startup, login completion, `visibilitychange` (`visible`), active 10s retry checks, and the manual **Sync Now** button.
4. **Concurrency Guard**: `flushOutbox()` shares a single in-flight promise so duplicate concurrent flushes cannot occur.

### Push & Pull APIs

- **`POST /sync/push`** (JWT required, max 50 operations/batch):
  - Accepts `operations[]` with `op_id`, `operation_type` (`CREATE_FAULT`, `UPDATE_FAULT_STATUS`, `UPDATE_ASSET_STATUS`), `entity_type`, `local_id`, `asset_id`, `base_version`, `payload`, `client_ts`.
  - Checks `ProcessedOperation.op_id` (unique constraint) first. Repeated `op_id` returns `status: "duplicate"` with the original `server_id` without creating duplicate faults.
  - Creates the fault, updates `Asset.version`, records `SyncChangeLog`, and inserts `ProcessedOperation` inside the same database transaction.
  - Returns per-operation status: `accepted`, `duplicate`, `conflict`, `rejected`, or `retryable_error`.
- **`GET /sync/pull?since=<seq>&limit=50`** (JWT required):
  - Returns `SyncChangeLog` entries with `seq > since` in ascending `seq` order, `next_cursor`, and `has_more`.
  - Frontend advances `pull_cursor` in `syncMeta` only after local IndexedDB writes commit.

### Conflict Resolution & Retry Strategy

- **Idempotency**: Append-only fault creation deduplicated by `op_id` (and `IntegrityError` handling for concurrent duplicates).
- **Version Checking**: `Asset.version` increments on server updates. If `base_version` differs from `Asset.version`, the server returns `conflict` with `local_version`, `server_version`, `reason`, `suggested_action`, and `server_data`. The UI displays conflict details and provides a **Retry with Server vX** action.
- **Exponential Backoff with Jitter**: Temporary network/5xx errors schedule `next_retry_at = now + min(2000 * 2^retry_count, 60000) + jitter(0..500ms)` up to 6 retries, after which the operation is marked `FAILED` for manual retry.

### PWA Support & Limitations

- Configured via `vite-plugin-pwa` (`manifest.webmanifest`, Workbox `sw.js`, `offline.html`).
- App shell and static assets are precached; authenticated API routes (`/auth`, `/sync`, `/assets`, `/faults`, `/dashboard`) use `NetworkOnly` and are never cached by the service worker.
- **Limitations**:
  - Service worker offline reload requires visiting the app at least once while online in a production build (`npm run build && npm run preview`).
  - Background Sync API is not relied upon for correctness; foreground `online`/visibility events and retry timers handle synchronization across all browsers (including Safari/iOS).
  - OpenStreetMap raster tiles require internet connectivity.
  - Photo attachments are not included in this phase (text-based fault reports only).

## Installation & Running (macOS M2 / Apple Silicon)

### 1. Backend API (port 8000)

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
.venv/bin/uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

### 2. Frontend (port 5173)

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

For PWA/Service Worker offline reload testing, run the production preview:

```bash
cd frontend
npm run build
npm run preview
```

### 3. GPS Telemetry Simulator

```bash
cd backend
.venv/bin/python simulator.py --interval 2.5
```

## Demo Credentials

| Role | Username | Email | Password |
| --- | --- | --- | --- |
| Commander | `commander` | `commander@sainikos.local` | `Commander@123` |
| Technician | `technician` | `tech1@sainikos.local` | `Tech@123` |

## Testing

### Backend Tests (API + Offline Sync)

```bash
cd backend
.venv/bin/python -m pytest -q
```

### Frontend Unit & Offline Sync Tests (Vitest + fake-indexeddb)

```bash
cd frontend
npm test
npm run build
```

### Manual Browser Offline Test Steps (DevTools)

1. Open `http://127.0.0.1:4173` (from `npm run preview`) and log in as `technician` (`Tech@123`).
2. Navigate to `/field` so the asset list caches in IndexedDB.
3. Open Chrome DevTools -> **Network** -> set throttling to **Offline**.
4. Submit 3 fault reports; verify `OFFLINE` badge, `Pending: 3`, and `PENDING` status in Local Report History.
5. Refresh the page while offline and confirm all 3 reports persist.
6. Switch DevTools back to **No throttling** (Online) and verify automatic sync clears `Pending: 0` and assigns `Server #ID`s.

## Troubleshooting

- **`no such column: assets.version`**: Restart the backend; `ensure_schema_upgrades()` automatically adds `assets.version` on SQLite startup without deleting existing data.
- **PWA service worker serving stale build**: Clear site data in DevTools -> Application -> Storage -> Clear site data, then reload.
- **401 during sync**: Sync pauses automatically when JWT expires; sign in again and queued operations flush immediately upon login.
