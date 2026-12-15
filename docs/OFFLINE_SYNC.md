# SAINIK OS — Offline-First Sync Design

1. **Atomic Local Writes**: `createFaultOfflineFirst()` writes `LocalFault` and `OutboxOperation` inside a single Dexie `rw` transaction.
2. **Idempotency**: Every outbox operation carries a `crypto.randomUUID()` `op_id`. `POST /sync/push` checks `ProcessedOperation.op_id` (unique constraint) and returns `"duplicate"` with the original `server_id` on retries or concurrent duplicates.
3. **Conflict Policy**:
   - Fault reports are append-only.
   - `Asset.version` is server-authoritative. Stale `base_version` returns `"conflict"` with `local_version`, `server_version`, `reason`, and `suggested_action`.
   - Users can **Retry with Server vX** or **Accept Server State** from `/field`.
4. **Retry & Backoff**: Exponential backoff with jitter `min(2000 * 2^retry_count, 60000) + random(0..500ms)`, max 6 retries before marking `FAILED` for manual retry.
5. **Cursor Safety**: `pull_cursor` in IndexedDB `syncMeta` advances only inside the same Dexie transaction that commits pulled changes.
6. **PWA Boundaries**: Static app shell is precached; authenticated API routes use `NetworkOnly` and are never cached in the service worker.
