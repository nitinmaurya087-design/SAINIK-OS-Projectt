# SAINIK OS — Testing and QA Report

All test evidence is saved under `docs/qa-evidence/`.

## 1. Backend Test Suite (`pytest`)

- **Command**: `cd backend && .venv/bin/pytest -v`
- **Result**: **TESTED — PASS** (`49 passed, 1 warning in 13.84s` — only upstream `fastapi/testclient.py` `httpx2` warning)
- **Evidence**: `docs/qa-evidence/backend_pytest.txt`
- **Coverage Highlights**:
  - `test_production_jwt_secret_validation_and_auth_regression`: Production missing/weak/default `SECRET_KEY` rejection, dev default behaviour, valid JWT auth, invalid JWT rejection.
  - `test_inventory_unit_scope_privacy_and_report_totals`: Cross-unit inventory isolation (`Alpha Squadron` vs `Bravo Battery`), `403` cross-unit detail rejection, movement scoping, `/reports/summary` aggregate totals, and `/reports/export/inventory.csv` filtering.
  - `test_public_contact_smtp_configured_and_failure_endpoint_regression`: Unconfigured, configured-success (**SIMULATED**), and failing SMTP (**SIMULATED**) with persistence and zero secret/PII log leaks.

## 2. Frontend Unit & Build Suite (`vitest`, `tsc -b`, `vite build`)

- **Command**: `cd frontend && npx vitest run && npm run build`
- **Result**: **TESTED — PASS** (7 test files, 32 tests passed; `tsc -b` & `vite build` exited 0; `index-*.js` `242.48 kB`; PWA precache 47 entries, `2680.09 KiB`)
- **Evidence**: `docs/qa-evidence/frontend_vitest_and_build.txt`
- **Coverage Highlights**:
  - `field_devices.test.tsx` (6 tests, **SIMULATED** camera/QR): Valid/invalid/malformed QR JSON, missing `sig`, missing asset, `NotAllowedError`, `NotFoundError`, stream track cleanup on close/unmount.
  - `gis_3d.test.tsx` (2 tests, **SIMULATED** geolocation): AOI analysis, 2D/3D mode switching, mocked geolocation success, permission denied, and timeout without fake coordinates.

## 3. Playwright Browser E2E Suite

- **Command**: `cd frontend && npx playwright test e2e/full_qa.spec.ts --reporter=list`
- **Result**: **TESTED — PASS** (`4 passed in 10.4s`)
- **Evidence**: `docs/qa-evidence/playwright_full_qa.txt`
- **Viewports Verified**:
  - **Desktop (`1440×900`)**: PASS — Unauthorized redirect, invalid login `401`, Commander login, all 11 protected routes, zero horizontal overflow, zero page/5xx/unexpected console errors, public contact validation, logout.
  - **Tablet (`768×1024`)**: PASS — Same full-route & overflow checks + responsive menu toggle for sign-out.
  - **Mobile (`390×844`)**: PASS — Same full-route & overflow checks + responsive menu toggle for sign-out.
  - **Offline Sync Workflow (`390×844`)**: PASS — Online login to `/field`, SW ready, offline fault creation (`Pending: 1`), offline reload persistence, reconnect auto-sync (`Pending: 0`, `SYNCED`), and server verification of exactly 1 created fault.

## 4. API Verification

- **Local API Verification**: **TESTED — PASS** (`ALL API CHECKS PASSED`, `docs/qa-evidence/api_verification.txt`).
- **Live Production API Verification**: **PRODUCTION-VERIFIED — PASS** (`LIVE PRODUCTION API QA: ALL CHECKS PASSED`, `docs/qa-evidence/live_production_api_qa.txt`) — `/health`, `/auth/login`, `401` unauth/invalid JWT, `403` technician RBAC, `/security/diagnostics`, `/security/overview`, `/inventory`, `/reports/summary`, CSV/PDF exports, `/assistant/query`.
- **Live Production Playwright E2E (3 Viewports)**: **PRODUCTION-VERIFIED — PASS** (`3 passed in 51.7s`, `docs/qa-evidence/live_production_playwright.txt`) across Desktop (`1440×900`), Tablet (`768×1024`), and Mobile (`390×844`) on `https://sainik-os-frontend.vercel.app`.

## 5. External Verification Status

| Check | Status |
| :--- | :--- |
| SMTP Inbox Delivery | **NOT VERIFIED - external** |
| Physical QR Camera Scan | **NOT VERIFIED - external** |
| Real Android GPS | **NOT VERIFIED - external** |
