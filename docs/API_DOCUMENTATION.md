# SAINIK OS — API Documentation

Base URL: `http://127.0.0.1:8000` (or `/api` via Nginx in Docker).
All endpoints except `/health` and `/auth/login` require `Authorization: Bearer <token>`.

## Authentication
- `POST /auth/login` — `{ username, password }` -> `{ access_token, token_type, user }`
- `GET /auth/me` — Returns current authenticated `UserOut`

## Assets & Telemetry
- `GET /assets?search=&asset_type=&status=` — List assets (All authenticated)
- `GET /assets/{id}` — Asset details (All authenticated)
- `POST /assets` — Create asset (Commander only)
- `PATCH /assets/{id}` / `PUT /assets/{id}` — Update asset & increment `version` (Commander only)
- `POST /assets/{id}/position` — Update GPS coordinates (All authenticated)
- `DELETE /assets/{id}` — Delete asset (Commander only)

## Faults
- `GET /faults?search=&severity=&status=&asset_id=` — List faults (All authenticated)
- `POST /faults` — Create fault online (All authenticated)
- `PATCH /faults/{id}` — Update fault status; resolves asset if no open faults remain (Commander only)

## Offline Synchronization
- `POST /sync/push` — Batch up to 50 operations (`CREATE_FAULT`, `UPDATE_ASSET_STATUS`, `UPDATE_FAULT_STATUS`). Deduplicates by `op_id` and checks `base_version`.
- `GET /sync/pull?since=0&limit=50` — Returns `{ changes, next_cursor, has_more }` ordered by ascending `seq`.

## Inventory, Spare Parts & Maintenance
- `GET /inventory?search=&category=&stock_level=&spare_parts_only=` — List inventory/spare parts
- `GET /inventory/movements?item_id=` — Stock movement audit log
- `POST /inventory` / `PATCH /inventory/{id}` — Create/edit item (Commander only)
- `POST /inventory/{id}/adjust` — `{ quantity_delta, notes }` (Commander only, prevents `< 0`)
- `POST /inventory/{id}/reserve|issue|return` — `{ quantity, maintenance_id, notes }` (Commander only)
- `GET /maintenance?status=&asset_id=` — List maintenance work orders
- `POST /maintenance` — Authorize maintenance & move asset to `maintenance` (Commander only)
- `PATCH /maintenance/{id}` — Transition to `in_progress` or `completed` (Commander only)

## Dashboard & Health
- `GET /dashboard/summary` — Server-confirmed KPIs, `open_critical_faults`, `low_stock_parts`, `out_of_stock_parts`, `maintenance_backlog`, `readiness_percentage`, `readiness_formula`.
- `GET /health` — `{ status: "ok", service: "sainik-os-api" }`
