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
- **ISSUE-AUTH-01 (Resolved for App Code / Upstream Remaining)**: App-level Pydantic (`Field(..., ne=0)` -> `@field_validator`), Starlette (`HTTP_422_UNPROCESSABLE_ENTITY` -> `HTTP_422_UNPROCESSABLE_CONTENT`), and PyJWT (`InsecureKeyLengthWarning` in test key) warnings were resolved in `b7f4131`. Only the upstream `fastapi/testclient.py` `httpx2` warning remains.
- **ISSUE-BUNDLE-01 (Mitigated)**: Route-level `React.lazy` + `Suspense` and `manualChunks` in `07e302b` reduced the main `index-*.js` entry chunk from `2,636.54 kB` to `242.48 kB` (`78.49 kB` gzip). `vendor-maplibre` (`949.47 kB`), `vendor-three` (`505.80 kB`), and `CesiumGlobeViewer` (`4,254.52 kB`) load only on `/map`.

## 3. External Verification Required (EXTERNAL PENDING)

- **SMTP Inbox Delivery**: **EXTERNAL PENDING** (`SMTP_HOST`/`SMTP_USER`/`SMTP_PASSWORD`/`CONTACT_NOTIFY_TO` not configured on Render; mocked/simulated endpoint tests pass in `cef279c`).
- **Physical QR Camera Scan**: **EXTERNAL PENDING** (requires physical device camera on `https://sainik-os-frontend.vercel.app/field`).
- **Real Android GPS**: **EXTERNAL PENDING** (requires physical Android device with precise location on `https://sainik-os-frontend.vercel.app/map`).
