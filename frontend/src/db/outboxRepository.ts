import { db } from "./database";
import type { ConflictInfo, OutboxOperation } from "./schema";

export interface OutboxStats {
  pending: number;
  syncing: number;
  synced: number;
  failed: number;
  conflict: number;
  lastSuccessAt: string | null;
  pullCursor: number;
}

export async function getReadyPendingOperations(
  nowIso = new Date().toISOString()
): Promise<OutboxOperation[]> {
  const all = await db.outbox.orderBy("created_at").toArray();
  return all.filter(
    (op) =>
      op.status === "PENDING" &&
      (!op.next_retry_at || op.next_retry_at <= nowIso)
  );
}

export async function listAllOutboxOperations(): Promise<OutboxOperation[]> {
  return db.outbox.orderBy("created_at").reverse().toArray();
}

export async function markOperationSyncing(op_id: string): Promise<void> {
  const now = new Date().toISOString();
  await db.transaction("rw", db.outbox, db.faults, async () => {
    const op = await db.outbox.get(op_id);
    if (!op) return;
    await db.outbox.update(op_id, { status: "SYNCING", updated_at: now });
    if (op.entity_type === "fault") {
      await db.faults.update(op.local_id, {
        sync_status: "SYNCING",
        updated_at: now,
      });
    }
  });
}

export async function markOperationSynced(
  op_id: string,
  server_id: number | null
): Promise<void> {
  const now = new Date().toISOString();
  await db.transaction("rw", db.outbox, db.faults, async () => {
    const op = await db.outbox.get(op_id);
    if (!op) return;
    await db.outbox.update(op_id, {
      status: "SYNCED",
      last_error: null,
      conflict_info: null,
      next_retry_at: null,
      updated_at: now,
    });
    if (op.entity_type === "fault") {
      if (server_id !== null) {
        const shadowId = `server-${server_id}`;
        if (op.local_id !== shadowId) {
          await db.faults.delete(shadowId);
        }
      }
      await db.faults.update(op.local_id, {
        server_id,
        sync_status: "SYNCED",
        last_sync_error: null,
        updated_at: now,
      });
    }
  });
}

export async function markOperationConflict(
  op_id: string,
  conflict: ConflictInfo
): Promise<void> {
  const now = new Date().toISOString();
  await db.transaction("rw", db.outbox, db.faults, async () => {
    const op = await db.outbox.get(op_id);
    if (!op) return;
    await db.outbox.update(op_id, {
      status: "CONFLICT",
      last_error: conflict.reason,
      conflict_info: conflict,
      updated_at: now,
    });
    if (op.entity_type === "fault") {
      await db.faults.update(op.local_id, {
        sync_status: "CONFLICT",
        last_sync_error: conflict.reason,
        updated_at: now,
      });
    }
  });
}

export async function markOperationFailed(
  op_id: string,
  error: string
): Promise<void> {
  const now = new Date().toISOString();
  await db.transaction("rw", db.outbox, db.faults, async () => {
    const op = await db.outbox.get(op_id);
    if (!op) return;
    await db.outbox.update(op_id, {
      status: "FAILED",
      last_error: error,
      updated_at: now,
    });
    if (op.entity_type === "fault") {
      await db.faults.update(op.local_id, {
        sync_status: "FAILED",
        last_sync_error: error,
        updated_at: now,
      });
    }
  });
}

export async function scheduleOperationRetry(
  op_id: string,
  nextRetryAtIso: string,
  error: string
): Promise<void> {
  const now = new Date().toISOString();
  await db.transaction("rw", db.outbox, db.faults, async () => {
    const op = await db.outbox.get(op_id);
    if (!op) return;
    await db.outbox.update(op_id, {
      status: "PENDING",
      retry_count: op.retry_count + 1,
      next_retry_at: nextRetryAtIso,
      last_error: error,
      updated_at: now,
    });
    if (op.entity_type === "fault") {
      await db.faults.update(op.local_id, {
        sync_status: "PENDING",
        last_sync_error: error,
        updated_at: now,
      });
    }
  });
}

export async function resetOperationForManualRetry(
  op_id: string,
  updatedBaseVersion?: number | null
): Promise<void> {
  const now = new Date().toISOString();
  await db.transaction("rw", db.outbox, db.faults, async () => {
    const op = await db.outbox.get(op_id);
    if (!op) return;
    await db.outbox.update(op_id, {
      status: "PENDING",
      next_retry_at: null,
      last_error: null,
      conflict_info: null,
      ...(updatedBaseVersion !== undefined
        ? { base_version: updatedBaseVersion }
        : {}),
      updated_at: now,
    });
    if (op.entity_type === "fault") {
      await db.faults.update(op.local_id, {
        sync_status: "PENDING",
        last_sync_error: null,
        updated_at: now,
      });
    }
  });
}

export async function getPullCursor(): Promise<number> {
  const entry = await db.syncMeta.get("pull_cursor");
  return typeof entry?.value === "number" ? entry.value : 0;
}

export async function setPullCursor(cursor: number): Promise<void> {
  await db.syncMeta.put({
    key: "pull_cursor",
    value: cursor,
    updated_at: new Date().toISOString(),
  });
}

export async function setLastSuccessSync(iso: string): Promise<void> {
  await db.syncMeta.put({
    key: "last_success_sync",
    value: iso,
    updated_at: iso,
  });
}

export async function getOutboxStats(): Promise<OutboxStats> {
  const [ops, lastSync, cursor] = await Promise.all([
    db.outbox.toArray(),
    db.syncMeta.get("last_success_sync"),
    getPullCursor(),
  ]);

  let pending = 0;
  let syncing = 0;
  let synced = 0;
  let failed = 0;
  let conflict = 0;

  for (const op of ops) {
    if (op.status === "PENDING") pending += 1;
    else if (op.status === "SYNCING") syncing += 1;
    else if (op.status === "SYNCED") synced += 1;
    else if (op.status === "FAILED") failed += 1;
    else if (op.status === "CONFLICT") conflict += 1;
  }

  return {
    pending,
    syncing,
    synced,
    failed,
    conflict,
    lastSuccessAt: typeof lastSync?.value === "string" ? lastSync.value : null,
    pullCursor: cursor,
  };
}
