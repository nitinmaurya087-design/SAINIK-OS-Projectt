import Dexie, { type Table } from "dexie";
import type {
  LocalFault,
  OutboxOperation,
  QueuedPhoto,
  SyncMetaEntry,
} from "./schema";

export class SainikDatabase extends Dexie {
  faults!: Table<LocalFault, string>;
  outbox!: Table<OutboxOperation, string>;
  syncMeta!: Table<SyncMetaEntry, string>;
  photoQueue!: Table<QueuedPhoto, string>;

  constructor(name = "sainik_os_offline_db") {
    super(name);
    this.version(1).stores({
      faults: "local_id, server_id, asset_id, status, sync_status, created_at",
      outbox: "op_id, local_id, status, next_retry_at, created_at",
      syncMeta: "key",
    });
    this.version(2).stores({
      faults: "local_id, server_id, asset_id, status, sync_status, created_at",
      outbox: "op_id, local_id, status, next_retry_at, created_at",
      syncMeta: "key",
      photoQueue: "photo_id, fault_local_id, fault_server_id, status, created_at",
    });
  }
}

export const db = new SainikDatabase();
