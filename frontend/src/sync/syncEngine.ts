import axios from "axios";
import { extractErrorMessage, getStoredToken, syncApi } from "../api/client";
import { db } from "../db/database";
import { upsertPulledFault } from "../db/faultRepository";
import {
  getPullCursor,
  getReadyPendingOperations,
  markOperationConflict,
  markOperationFailed,
  markOperationSynced,
  markOperationSyncing,
  scheduleOperationRetry,
  setLastSuccessSync,
  setPullCursor,
} from "../db/outboxRepository";
import type { OutboxOperation } from "../db/schema";
import type { FaultSeverity, FaultStatus } from "../types";
import type { SyncFlushReport, SyncOperationPushPayload } from "./syncTypes";

const BATCH_SIZE = 10;
const BASE_DELAY_MS = 2000;
const MAX_DELAY_MS = 60000;
const MAX_RETRIES = 6;

let activeFlushPromise: Promise<SyncFlushReport> | null = null;

export function calculateBackoffDelayMs(
  retryCount: number,
  baseDelayMs = BASE_DELAY_MS,
  maxDelayMs = MAX_DELAY_MS,
  jitterMs = Math.floor(Math.random() * 500)
): number {
  const exp = Math.min(baseDelayMs * Math.pow(2, retryCount), maxDelayMs);
  return exp + jitterMs;
}

export function emitSyncStateChanged(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("sainik:sync-updated"));
  }
}

function toPushPayload(op: OutboxOperation): SyncOperationPushPayload {
  return {
    op_id: op.op_id,
    operation_type: op.operation_type,
    entity_type: op.entity_type,
    local_id: op.local_id,
    asset_id: op.asset_id,
    base_version: op.base_version,
    payload: op.payload,
    client_ts: op.created_at,
  };
}

function isOnline(): boolean {
  if (typeof navigator === "undefined") return true;
  return navigator.onLine !== false;
}

async function handleRetryOrFail(op: OutboxOperation, reason: string): Promise<"retried" | "failed"> {
  if (op.retry_count + 1 >= MAX_RETRIES) {
    await markOperationFailed(op.op_id, `${reason} (max retries exceeded)`);
    return "failed";
  }
  const delay = calculateBackoffDelayMs(op.retry_count);
  const nextAt = new Date(Date.now() + delay).toISOString();
  await scheduleOperationRetry(op.op_id, nextAt, reason);
  return "retried";
}

export async function pullChanges(): Promise<number> {
  if (!isOnline() || !getStoredToken()) return 0;

  let cursor = await getPullCursor();
  let totalApplied = 0;
  let pages = 0;
  let hasMore = true;

  while (hasMore && pages < 10) {
    pages += 1;
    const res = await syncApi.pull(cursor, 50);

    await db.transaction("rw", db.faults, db.syncMeta, async () => {
      for (const change of res.changes) {
        if (change.entity_type === "fault") {
          const d = change.data;
          await upsertPulledFault({
            id: Number(d.id),
            asset_id: Number(d.asset_id),
            asset_code: typeof d.asset_code === "string" ? d.asset_code : undefined,
            asset_name: typeof d.asset_name === "string" ? d.asset_name : undefined,
            title: String(d.title || ""),
            description: String(d.description || ""),
            severity: (d.severity as FaultSeverity) || "medium",
            status: (d.status as FaultStatus) || "open",
            created_at: String(d.created_at || change.timestamp),
            updated_at: String(d.updated_at || change.timestamp),
          });
          totalApplied += 1;
        }
      }
      await setPullCursor(res.next_cursor);
    });

    cursor = res.next_cursor;
    hasMore = res.has_more;
  }

  return totalApplied;
}

async function runFlushInternal(): Promise<SyncFlushReport> {
  const report: SyncFlushReport = {
    skipped: false,
    accepted: 0,
    duplicates: 0,
    conflicts: 0,
    failed: 0,
    retried: 0,
    pulled: 0,
    syncedServerIds: [],
  };

  if (!isOnline()) {
    return { ...report, skipped: true, reason: "offline" };
  }
  if (!getStoredToken()) {
    return { ...report, skipped: true, reason: "unauthenticated" };
  }

  // Recover any operations left in SYNCING from an interrupted session/crash
  const staleSyncing = await db.outbox.where("status").equals("SYNCING").toArray();
  for (const op of staleSyncing) {
    await db.outbox.update(op.op_id, { status: "PENDING" });
  }

  let authExpired = false;

  while (!authExpired) {
    const pending = await getReadyPendingOperations();
    if (pending.length === 0) break;

    const batch = pending.slice(0, BATCH_SIZE);
    for (const op of batch) {
      await markOperationSyncing(op.op_id);
    }
    emitSyncStateChanged();

    try {
      const response = await syncApi.push(batch.map(toPushPayload));
      const resultByOpId = new Map(response.results.map((r) => [r.op_id, r]));

      for (const op of batch) {
        const res = resultByOpId.get(op.op_id);
        if (!res) {
          const outcome = await handleRetryOrFail(op, "Missing server response for operation");
          if (outcome === "failed") report.failed += 1;
          else report.retried += 1;
          continue;
        }

        if (res.status === "accepted" || res.status === "duplicate") {
          await markOperationSynced(op.op_id, res.server_id);
          if (res.server_id != null) {
            report.syncedServerIds.push(res.server_id);
          }
          if (res.status === "accepted") report.accepted += 1;
          else report.duplicates += 1;
        } else if (res.status === "conflict" && res.conflict) {
          await markOperationConflict(op.op_id, res.conflict);
          report.conflicts += 1;
        } else if (res.status === "rejected") {
          await markOperationFailed(op.op_id, res.error || "Operation rejected by server");
          report.failed += 1;
        } else {
          const outcome = await handleRetryOrFail(
            op,
            res.error || "Temporary server error"
          );
          if (outcome === "failed") report.failed += 1;
          else report.retried += 1;
        }
      }
    } catch (err) {
      if (axios.isAxiosError(err) && err.response?.status === 401) {
        for (const op of batch) {
          await db.outbox.update(op.op_id, { status: "PENDING" });
        }
        authExpired = true;
        report.reason = "unauthorized";
        break;
      }

      const msg = extractErrorMessage(err, "Network error during sync");
      for (const op of batch) {
        const outcome = await handleRetryOrFail(op, msg);
        if (outcome === "failed") report.failed += 1;
        else report.retried += 1;
      }
      break;
    }
  }

  if (!authExpired && isOnline() && getStoredToken()) {
    try {
      report.pulled = await pullChanges();
      await setLastSuccessSync(new Date().toISOString());
    } catch {
      // Pull errors do not erase push progress
    }
  }

  emitSyncStateChanged();
  return report;
}

export async function flushOutbox(): Promise<SyncFlushReport> {
  if (activeFlushPromise) {
    return activeFlushPromise;
  }
  activeFlushPromise = runFlushInternal().finally(() => {
    activeFlushPromise = null;
  });
  return activeFlushPromise;
}
