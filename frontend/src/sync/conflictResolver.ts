import { db } from "../db/database";
import { resetOperationForManualRetry } from "../db/outboxRepository";
import type { OutboxOperation } from "../db/schema";

export async function retryWithLatestVersion(op: OutboxOperation): Promise<void> {
  const serverVersion = op.conflict_info?.server_version ?? null;
  await resetOperationForManualRetry(op.op_id, serverVersion);
}

export async function retryOperation(op: OutboxOperation): Promise<void> {
  await resetOperationForManualRetry(op.op_id);
}

export async function acceptServerState(op: OutboxOperation): Promise<void> {
  const now = new Date().toISOString();
  await db.transaction("rw", db.outbox, db.faults, async () => {
    await db.outbox.delete(op.op_id);
    if (op.entity_type === "fault") {
      await db.faults.delete(op.local_id);
    }
  });
  void now;
}
