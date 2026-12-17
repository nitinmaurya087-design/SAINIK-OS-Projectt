# SAINIK OS — Bug Report & Known Issues

## 1. Confirmed & Fixed Issues (This Audit)

### BUG-01 (High): Missing Production JWT Secret Validation
- **Location**: `backend/app/config.py`, `backend/app/main.py`, `render.yaml`
- **Root Cause**: `SECRET_KEY` defaulted to a hardcoded dev string with no startup check in production.
- **Fix (`cafd3b8`)**: Added `ENVIRONMENT` setting and `validate_runtime_security()` in `Settings` and `lifespan` to fail safely if `ENVIRONMENT=production` has a missing, default, or < 32-char `SECRET_KEY`.
- **Regression Test**: `test_production_jwt_secret_validation_and_auth_regression` (**TESTED — PASS**).

### BUG-02 (High): Unscoped Inventory Queries & Report Aggregates
- **Location**: `backend/app/models.py`, `backend/app/routers_inventory.py`, `backend/app/routers_reports.py`, `backend/app/auth.py`
- **Root Cause**: `InventoryItem` lacked a `unit_name` column, and inventory endpoints, `/reports/summary`, and `/reports/export/inventory.csv` did not enforce `PRIVACY_STRICT_UNIT_SCOPE`.
- **Fix (`dc4b996`)**: Added nullable `unit_name` column (Alembic `6d9e3f1a2b4c`), shared `get_allowed_units()` helper, and enforced unit scoping across inventory listing/detail/movements, report summaries, and CSV exports.
- **Regression Test**: `test_inventory_unit_scope_privacy_and_report_totals` (**TESTED — PASS**).

### BUG-03 (Medium): E2E Coverage Gap Across Viewports & Routes
- **Location**: `frontend/e2e/full_qa.spec.ts`, `frontend/package.json`
- **Root Cause**: Existing E2E tests did not cover all routes across Desktop/Tablet/Mobile viewports, overflow checks, or `test:e2e` script.
- **Fix (`ba7494c`)**: Added `full_qa.spec.ts` covering 11 protected routes + `/contact` + `/login` across `1440×900`, `768×1024`, `390×844`, plus offline sync.
- **Regression Test**: `npx playwright test e2e/full_qa.spec.ts` (**TESTED — PASS**).

### BUG-04 (Medium): QR Payload Validation & Camera Stream Cleanup Edge Cases
- **Location**: `frontend/src/pages/FieldReportPage.tsx`
- **Root Cause**: QR JSON parser did not validate `v`/`sig`/`id` fields when present, and `startCameraScanner` catch block did not clean up partial streams or distinguish `NotFoundError`.
- **Fix (`decae62`)**: Added `v`/`sig`/`id` checks, `NotFoundError` message, and stream track cleanup on error/unmount.
- **Regression Test**: `frontend/src/test/field_devices.test.tsx` (**TESTED (SIMULATED) — PASS**).

### BUG-05 (Medium): Missing Coordinate Bounds Guard & Simulated Tests for GPS
- **Location**: `frontend/src/pages/ForceViewMapPage.tsx`
- **Root Cause**: `handleLocateMe` lacked `Number.isFinite` / lat-lon range validation and had no automated unit tests.
- **Fix (`ef5e25a`)**: Added finite/bounds guard and `[SIMULATED]` geolocation tests in `gis_3d.test.tsx`.
- **Regression Test**: `frontend/src/test/gis_3d.test.tsx` (**TESTED (SIMULATED) — PASS**).

## 2. Known Issues & Design Limitations

- **ISSUE-PWA-01 (Low / Design Limitation)**: CesiumJS (`cesium/**`, `CesiumGlobeViewer-*`, ~11.5 MB) is intentionally excluded from Workbox precaching, and 2D/3D map imagery tiles require internet connectivity. Three.js 3D Mesh (`ThreeTacticalViewer-*`) is precached for offline use (`129338b`).
- **ISSUE-AUTH-01 (Low)**: `backend/app/schemas.py` and `backend/app/config.py` emit Pydantic/Starlette deprecation warnings in `pytest` output; non-blocking.
- **ISSUE-BUNDLE-01 (Low)**: `vite build` warns on large JS chunks (`index-*.js` 2.6 MB, `CesiumGlobeViewer-*.js` 4.25 MB); lazy-loading is already used for 3D viewers.

## 3. External Verification Required

- **SMTP Inbox Delivery**: **NOT VERIFIED - external** (mocked SMTP tested in `cef279c`; live inbox delivery requires configured Render SMTP credentials).
- **Physical QR Camera Scan**: **NOT VERIFIED - external** (requires physical device camera).
- **Real Android GPS**: **NOT VERIFIED - external** (requires physical Android device with precise location enabled).
