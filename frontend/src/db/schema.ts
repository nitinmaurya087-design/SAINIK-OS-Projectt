import type { FaultSeverity, FaultStatus } from "../types";

export type LocalSyncStatus =
  | "PENDING"
  | "SYNCING"
  | "SYNCED"
  | "FAILED"
  | "CONFLICT";

export type OutboxOperationType =
  | "CREATE_FAULT"
  | "UPDATE_FAULT_STATUS"
  | "UPDATE_ASSET_STATUS";

export interface ConflictInfo {
  local_version: number | null;
  server_version: number;
  reason: string;
  suggested_action: string;
  server_data?: Record<string, unknown> | null;
}

export interface LocalFault {
  local_id: string;
  server_id: number | null;
  asset_id: number;
  asset_code?: string;
  asset_name?: string;
  title: string;
  description: string;
  severity: FaultSeverity;
  status: FaultStatus;
  created_at: string;
  updated_at: string;
  sync_status: LocalSyncStatus;
  last_sync_error: string | null;
}

export interface OutboxOperation {
  op_id: string;
  operation_type: OutboxOperationType;
  entity_type: "fault" | "asset";
  local_id: string;
  asset_id: number | null;
  payload: Record<string, unknown>;
  base_version: number | null;
  status: LocalSyncStatus;
  retry_count: number;
  next_retry_at: string | null;
  created_at: string;
  updated_at: string;
  last_error: string | null;
  conflict_info?: ConflictInfo | null;
}

export interface SyncMetaEntry {
  key: string;
  value: unknown;
  updated_at: string;
}

export interface QueuedPhoto {
  photo_id: string;
  fault_local_id: string;
  fault_server_id: number | null;
  filename: string;
  content_type: string;
  data_url: string;
  size_bytes: number;
  status: LocalSyncStatus;
  last_error: string | null;
  created_at: string;
}
