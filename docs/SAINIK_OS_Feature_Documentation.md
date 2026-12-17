# SAINIK OS — Feature Documentation

## 1. Core Portal Features

- **Commander Dashboard (`/dashboard`)** — **IMPLEMENTED / TESTED**: Displays fleet readiness score, status breakdown, recent faults, recent asset positions, and audit chain status.
- **Assets Management (`/assets`)** — **IMPLEMENTED / TESTED**: Unit-scoped listing, search/filter, and Commander-only create/update/delete.
- **Fault Management (`/faults`)** — **IMPLEMENTED / TESTED**: Severity/status filtering and Commander fault resolution (which updates asset operational status when no open faults remain).
- **Maintenance Operations (`/maintenance`)** — **IMPLEMENTED / TESTED**: Commander-authorized maintenance records linked to assets and faults.
- **Inventory & Spares (`/inventory`)** — **IMPLEMENTED / TESTED**: Stock levels, movements (`adjustment`, `reserve`, `issue`, `return`), and unit-scoped privacy when `PRIVACY_STRICT_UNIT_SCOPE` is enabled.
- **Reports & Exports (`/reports`)** — **IMPLEMENTED / TESTED**: Summary KPIs, CSV exports (`assets.csv`, `faults.csv`, `inventory.csv`, `maintenance.csv`, `audit.csv`), and PDF readiness export (`readiness.pdf`) with unit-scoped inventory filtering.
- **Security Diagnostics (`/security`)** — **IMPLEMENTED / TESTED**: Commander-only process metrics, database health, email delivery configuration status, login event log, and audit hash chain verification.
- **Intelligence & Readiness Planner (`/assistant`, `/planner`)** — **IMPLEMENTED / TESTED**: Local RAG maintenance assistant, read-only what-if readiness simulator, and advisory resource planner.

## 2. Offline & Field Capabilities

- **Offline Application Shell** — **IMPLEMENTED / TESTED**: App shell, lazy-loaded route chunks, and `ThreeTacticalViewer` precached by Workbox (`47 entries, 2680.09 KiB`).
- **Offline Field Operations (`/field`)** — **IMPLEMENTED / TESTED**: Offline fault creation, IndexedDB persistence across reloads, automatic FIFO reconnect sync, and duplicate prevention via `op_id`.
- **Offline Map Functionality (`/map`)** — **IMPLEMENTED / TESTED**: Locally cached assets and AOIs remain visible offline; Three.js 3D Mesh remains available offline; online OSM/Satellite/Terrain tiles require network connectivity.
- **Offline Cesium 3D Functionality** — **DESIGN LIMITATION (NOT OFFLINE)**: CesiumJS static assets and external imagery providers (`openstreetmap.org`, `arcgisonline.com`, `opentopomap.org`) require internet access and are excluded from PWA precache.

## 3. Device & External Integrations

- **QR Asset Scanner (`/field`)** — **IMPLEMENTED / TESTED (SIMULATED)** / Physical scan **NOT VERIFIED - external**: Supports `BarcodeDetector` and `jsQR` fallback, validates JSON `v`/`sig`/`id`/`code`, handles denied/missing camera errors, and stops media tracks on close/unmount.
- **Device GPS (`/map`)** — **IMPLEMENTED / TESTED (SIMULATED)** / Real Android GPS **NOT VERIFIED - external**: Uses `navigator.geolocation.getCurrentPosition`, validates finite lat/lon bounds, never substitutes fake coordinates, and displays clear error messages on permission denial, unavailability, or timeout.
- **Public Contact & SMTP (`/contact`, `POST /public/contact`)** — **IMPLEMENTED / TESTED (SIMULATED SMTP)** / Inbox delivery **NOT VERIFIED - external**: Persists requests to database even when SMTP is unconfigured or fails; logs only `reference_id` and exception type without exposing secrets or PII.
