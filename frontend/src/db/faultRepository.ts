import { db } from "./database";
import type { LocalFault, LocalSyncStatus, OutboxOperation } from "./schema";
import type { Asset, FaultSeverity } from "../types";

export interface CreateLocalFaultInput {
  asset_id: number;
  asset_code?: string;
  asset_name?: string;
  base_version?: number | null;
  title: string;
  description: string;
  severity: FaultSeverity;
}

function generateUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/**
 * Atomically saves a new LocalFault and its matching CREATE_FAULT outbox
 * operation inside a single IndexedDB read-write transaction.
 */
export async function createFaultOfflineFirst(
  input: CreateLocalFaultInput
): Promise<{ fault: LocalFault; operation: OutboxOperation }> {
  const now = new Date().toISOString();
  const local_id = `local-${generateUuid()}`;
  const op_id = generateUuid();

  const fault: LocalFault = {
    local_id,
    server_id: null,
    asset_id: input.asset_id,
    asset_code: input.asset_code,
    asset_name: input.asset_name,
    title: input.title.trim(),
    description: input.description.trim(),
    severity: input.severity,
    status: "open",
    created_at: now,
    updated_at: now,
    sync_status: "PENDING",
    last_sync_error: null,
  };

  const operation: OutboxOperation = {
    op_id,
    operation_type: "CREATE_FAULT",
    entity_type: "fault",
    local_id,
    asset_id: input.asset_id,
    payload: {
      title: fault.title,
      description: fault.description,
      severity: fault.severity,
    },
    base_version: input.base_version ?? null,
    status: "PENDING",
    retry_count: 0,
    next_retry_at: null,
    created_at: now,
    updated_at: now,
    last_error: null,
    conflict_info: null,
  };

  await db.transaction("rw", db.faults, db.outbox, async () => {
    await db.faults.add(fault);
    await db.outbox.add(operation);
  });

  return { fault, operation };
}

export async function listLocalFaults(): Promise<LocalFault[]> {
  return db.faults.orderBy("created_at").reverse().toArray();
}

export async function updateLocalFaultOffline(
  local_id: string,
  updates: {
    title: string;
    description: string;
    severity: FaultSeverity;
  }
): Promise<boolean> {
  const now = new Date().toISOString();
  let updated = false;
  await db.transaction("rw", db.faults, db.outbox, async () => {
    const fault = await db.faults.get(local_id);
    if (!fault || (fault.sync_status !== "PENDING" && fault.sync_status !== "FAILED")) {
      return;
    }
    const trimmedTitle = updates.title.trim();
    const trimmedDesc = updates.description.trim();
    await db.faults.update(local_id, {
      title: trimmedTitle,
      description: trimmedDesc,
      severity: updates.severity,
      updated_at: now,
    });
    const op = await db.outbox.where("local_id").equals(local_id).first();
    if (op && (op.status === "PENDING" || op.status === "FAILED")) {
      await db.outbox.update(op.op_id, {
        payload: {
          ...op.payload,
          title: trimmedTitle,
          description: trimmedDesc,
          severity: updates.severity,
        },
        updated_at: now,
      });
    }
    updated = true;
  });
  return updated;
}

export async function updateLocalFaultSyncState(
  local_id: string,
  updates: {
    sync_status: LocalSyncStatus;
    server_id?: number | null;
    last_sync_error?: string | null;
    updated_at?: string;
  }
): Promise<void> {
  await db.faults.update(local_id, {
    ...updates,
    updated_at: updates.updated_at || new Date().toISOString(),
  });
}

export async function upsertPulledFault(data: {
  id: number;
  asset_id: number;
  asset_code?: string;
  asset_name?: string;
  title: string;
  description: string;
  severity: FaultSeverity;
  status: "open" | "in_progress" | "resolved";
  created_at: string;
  updated_at: string;
}): Promise<void> {
  const existing = await db.faults.where("server_id").equals(data.id).first();
  if (existing) {
    await db.faults.update(existing.local_id, {
      asset_id: data.asset_id,
      asset_code: data.asset_code,
      asset_name: data.asset_name,
      title: data.title,
      description: data.description,
      severity: data.severity,
      status: data.status,
      updated_at: data.updated_at,
      sync_status: "SYNCED",
      last_sync_error: null,
    });
    return;
  }

  await db.faults.put({
    local_id: `server-${data.id}`,
    server_id: data.id,
    asset_id: data.asset_id,
    asset_code: data.asset_code,
    asset_name: data.asset_name,
    title: data.title,
    description: data.description,
    severity: data.severity,
    status: data.status,
    created_at: data.created_at,
    updated_at: data.updated_at,
    sync_status: "SYNCED",
    last_sync_error: null,
  });
}

export async function cacheAssetsLocally(assets: Asset[]): Promise<void> {
  await db.syncMeta.put({
    key: "cached_assets",
    value: assets,
    updated_at: new Date().toISOString(),
  });
}

export async function getCachedAssets(): Promise<Asset[]> {
  const entry = await db.syncMeta.get("cached_assets");
  if (!entry || !Array.isArray(entry.value)) return [];
  return entry.value as Asset[];
}
