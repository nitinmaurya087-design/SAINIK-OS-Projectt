# SAINIK OS — System Architecture

> **Disclaimer**: SAINIK OS is a fictional educational prototype for offline-first asset, fault, inventory, and telemetry management. It is not intended or approved for real military or operational deployment.

## High-Level Components

1. **Client SPA + PWA (`frontend/`)**
   - React 18, TypeScript, Vite, Tailwind CSS, React Router, MapLibre GL JS, Recharts.
   - Local persistence via Dexie.js over IndexedDB (`sainik_os_offline_db`).
   - Service Worker (`vite-plugin-pwa` / Workbox) precaching the app shell while keeping authenticated API routes `NetworkOnly`.
2. **REST API (`backend/`)**
   - FastAPI + SQLAlchemy + SQLite (`sainik_os.db`).
   - JWT authentication (`HS256`, `Authorization: Bearer <token>`) with `commander` and `technician` roles.
   - Transactional inventory/maintenance engine and idempotent `/sync/push` + cursor-based `/sync/pull`.
3. **Telemetry Simulator (`backend/simulator.py`)**
   - Standalone Python script authenticating as `commander` and posting simulated GPS coordinates every 2.5s for operational mobile assets.
