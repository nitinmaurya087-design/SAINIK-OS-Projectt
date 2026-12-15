import type { ConflictInfo } from "../db/schema";

export type SyncResultStatus =
  | "accepted"
  | "duplicate"
  | "conflict"
  | "rejected"
  | "retryable_error";

export interface SyncOperationPushPayload {
  op_id: string;
  operation_type: string;
  entity_type: "fault" | "asset";
  local_id: string;
  asset_id: number | null;
  base_version: number | null;
  payload: Record<string, unknown>;
  client_ts: string;
}

export interface SyncOperationResult {
  op_id: string;
  local_id: string;
  status: SyncResultStatus;
  server_id: number | null;
  server_version: number | null;
  seq: number | null;
  error: string | null;
  conflict: ConflictInfo | null;
  entity: Record<string, unknown> | null;
}

export interface SyncPushResponse {
  results: SyncOperationResult[];
}

export interface SyncChangeItem {
  seq: number;
  entity_type: string;
  entity_id: number;
  operation_type: string;
  version: number;
  timestamp: string;
  data: Record<string, unknown>;
}

export interface SyncPullResponse {
  changes: SyncChangeItem[];
  next_cursor: number;
  has_more: boolean;
}

export interface SyncFlushReport {
  skipped: boolean;
  reason?: string;
  accepted: number;
  duplicates: number;
  conflicts: number;
  failed: number;
  retried: number;
  pulled: number;
  syncedServerIds: number[];
}
