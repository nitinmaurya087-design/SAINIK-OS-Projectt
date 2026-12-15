# SAINIK OS — Database Schema

## Backend SQLite Tables (`backend/app/models.py`)

- `users`: `id`, `username` (unique), `email` (unique), `full_name`, `role` (`commander | technician`), `hashed_password`, `is_active`, `created_at`
- `assets`: `id`, `code` (unique), `name`, `asset_type`, `status` (`operational | faulty | maintenance`), `unit_name`, `latitude`, `longitude`, `heading`, `speed_kmh`, `version` (default `1`), `last_updated`, `created_at`
- `faults`: `id`, `asset_id` (FK -> `assets.id`), `title`, `description`, `severity`, `status`, `reported_by_id`, `reported_by_name`, `created_at`, `updated_at`
- `processed_operations`: `id`, `op_id` (unique), `user_id` (FK -> `users.id`), `result_json`, `processed_at`
- `sync_change_logs`: `seq` (PK autoincrement), `entity_type`, `entity_id`, `operation_type`, `version`, `payload_json`, `created_at`
- `inventory_items`: `id`, `item_code` (unique), `name`, `category`, `is_spare_part`, `compatible_asset_types`, `description`, `unit`, `quantity_available`, `minimum_stock_level`, `reserved_quantity`, `location`, `condition`, `created_at`, `updated_at`
- `stock_movements`: `id`, `item_id` (FK -> `inventory_items.id`), `movement_type`, `quantity_delta`, `reference_type`, `reference_id`, `notes`, `performed_by_id`, `performed_by_name`, `created_at`
- `maintenance_records`: `id`, `asset_id` (FK -> `assets.id`), `fault_id` (FK -> `faults.id`), `title`, `notes`, `status`, `authorized_by_id`, `authorized_by_name`, `created_at`, `updated_at`, `completed_at`

## Backward-Compatible Upgrades

`ensure_schema_upgrades()` in `backend/app/database.py` runs `Base.metadata.create_all(bind=engine)` and checks `PRAGMA table_info(assets)` to safely add `assets.version` on existing SQLite databases without resetting or deleting data.

## Frontend IndexedDB (`sainik_os_offline_db`)

- `faults`: `local_id`, `server_id`, `asset_id`, `status`, `sync_status`, `created_at`
- `outbox`: `op_id`, `local_id`, `status`, `next_retry_at`, `created_at`
- `syncMeta`: `key` (`pull_cursor`, `last_success_sync`, `cached_assets`)
