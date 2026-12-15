import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { db } from "../db/database";
import { createFaultOfflineFirst, listLocalFaults } from "../db/faultRepository";
import {
  getOutboxStats,
  getPullCursor,
  getReadyPendingOperations,
  setPullCursor,
} from "../db/outboxRepository";
import {
  calculateBackoffDelayMs,
  flushOutbox,
  pullChanges,
} from "../sync/syncEngine";
import { retryWithLatestVersion } from "../sync/conflictResolver";
import { assetsApi, syncApi } from "../api/client";
import * as AuthContextModule from "../context/AuthContext";
import * as NotificationContextModule from "../context/NotificationContext";
import { FieldReportPage } from "../pages/FieldReportPage";
import type { Asset } from "../types";

const SAMPLE_ASSET: Asset = {
  id: 1,
  code: "SNK-01",
  name: "Vajra APC-01",
  asset_type: "Armored Carrier",
  status: "operational",
  unit_name: "Alpha Squadron",
  latitude: 26.9124,
  longitude: 70.9083,
  heading: 45,
  speed_kmh: 38,
  version: 1,
  last_updated: "2026-12-15T06:00:00Z",
  created_at: "2026-12-10T06:00:00Z",
};

describe("Offline-First Sync Engine & IndexedDB", () => {
  beforeEach(async () => {
    vi.restoreAllMocks();
    localStorage.clear();
    localStorage.setItem("sainik_os_token", "test-jwt-token");
    Object.defineProperty(navigator, "onLine", {
      configurable: true,
      value: true,
    });
    await db.faults.clear();
    await db.outbox.clear();
    await db.syncMeta.clear();
  });

  it("creates local fault and outbox operation atomically", async () => {
    const { fault, operation } = await createFaultOfflineFirst({
      asset_id: 1,
      asset_code: "SNK-01",
      title: "Battery Voltage Drop",
      description: "24V rail dropped to 19V",
      severity: "high",
    });

    expect(fault.local_id).toMatch(/^local-/);
    expect(fault.sync_status).toBe("PENDING");
    expect(operation.op_id.length).toBeGreaterThan(10);
    expect(operation.local_id).toBe(fault.local_id);

    const faults = await listLocalFaults();
    const ops = await getReadyPendingOperations();
    expect(faults).toHaveLength(1);
    expect(ops).toHaveLength(1);
  });

  it("rolls back both writes if atomic transaction fails", async () => {
    const addSpy = vi
      .spyOn(db.outbox, "add")
      .mockRejectedValueOnce(new Error("Simulated IndexedDB quota error"));

    await expect(
      createFaultOfflineFirst({
        asset_id: 1,
        title: "Should Rollback",
        description: "Must not leave orphan fault",
        severity: "low",
      })
    ).rejects.toThrow("Simulated IndexedDB quota error");

    addSpy.mockRestore();
    expect(await db.faults.count()).toBe(0);
    expect(await db.outbox.count()).toBe(0);
  });

  it("queues offline submission as PENDING without network calls", async () => {
    Object.defineProperty(navigator, "onLine", {
      configurable: true,
      value: false,
    });
    const pushSpy = vi.spyOn(syncApi, "push");

    await createFaultOfflineFirst({
      asset_id: 1,
      title: "Offline Fault",
      description: "Created while disconnected",
      severity: "medium",
    });

    const report = await flushOutbox();
    expect(report.skipped).toBe(true);
    expect(report.reason).toBe("offline");
    expect(pushSpy).not.toHaveBeenCalled();

    const stats = await getOutboxStats();
    expect(stats.pending).toBe(1);
  });

  it("processes outbox in FIFO order and marks accepted and duplicate as SYNCED", async () => {
    const first = await createFaultOfflineFirst({
      asset_id: 1,
      title: "First Fault",
      description: "First in queue",
      severity: "low",
    });
    await new Promise((r) => setTimeout(r, 5));
    const second = await createFaultOfflineFirst({
      asset_id: 1,
      title: "Second Fault",
      description: "Second in queue",
      severity: "high",
    });

    let sentOpIds: string[] = [];
    vi.spyOn(syncApi, "push").mockImplementation(async (ops) => {
      sentOpIds = ops.map((o) => o.op_id);
      return {
        results: [
          {
            op_id: first.operation.op_id,
            local_id: first.fault.local_id,
            status: "accepted",
            server_id: 101,
            server_version: 2,
            seq: 1,
            error: null,
            conflict: null,
            entity: null,
          },
          {
            op_id: second.operation.op_id,
            local_id: second.fault.local_id,
            status: "duplicate",
            server_id: 102,
            server_version: 2,
            seq: 2,
            error: null,
            conflict: null,
            entity: null,
          },
        ],
      };
    });
    vi.spyOn(syncApi, "pull").mockResolvedValue({
      changes: [],
      next_cursor: 2,
      has_more: false,
    });

    const report = await flushOutbox();
    expect(sentOpIds).toEqual([first.operation.op_id, second.operation.op_id]);
    expect(report.accepted).toBe(1);
    expect(report.duplicates).toBe(1);

    const saved = await listLocalFaults();
    expect(saved.every((f) => f.sync_status === "SYNCED")).toBe(true);
    expect(saved.find((f) => f.local_id === second.fault.local_id)?.server_id).toBe(
      102
    );
  });

  it("retries on network failure with exponential backoff", async () => {
    const { operation } = await createFaultOfflineFirst({
      asset_id: 1,
      title: "Network Drop Fault",
      description: "Should schedule retry",
      severity: "medium",
    });

    vi.spyOn(syncApi, "push").mockRejectedValue(new Error("Network Error"));
    const report = await flushOutbox();
    expect(report.retried).toBe(1);

    const updatedOp = await db.outbox.get(operation.op_id);
    expect(updatedOp?.status).toBe("PENDING");
    expect(updatedOp?.retry_count).toBe(1);
    expect(updatedOp?.next_retry_at).not.toBeNull();

    const d0 = calculateBackoffDelayMs(0, 2000, 60000, 0);
    const d1 = calculateBackoffDelayMs(1, 2000, 60000, 0);
    const d2 = calculateBackoffDelayMs(2, 2000, 60000, 0);
    expect(d0).toBe(2000);
    expect(d1).toBe(4000);
    expect(d2).toBe(8000);
  });

  it("stores conflict state and supports manual retry with server version", async () => {
    const { fault, operation } = await createFaultOfflineFirst({
      asset_id: 1,
      base_version: 1,
      title: "Version Conflict Fault",
      description: "Stale asset version",
      severity: "high",
    });

    vi.spyOn(syncApi, "push").mockResolvedValue({
      results: [
        {
          op_id: operation.op_id,
          local_id: fault.local_id,
          status: "conflict",
          server_id: 1,
          server_version: 3,
          seq: null,
          error: null,
          conflict: {
            local_version: 1,
            server_version: 3,
            reason: "Asset SNK-01 changed on server",
            suggested_action: "Retry with latest version",
            server_data: null,
          },
          entity: null,
        },
      ],
    });
    vi.spyOn(syncApi, "pull").mockResolvedValue({
      changes: [],
      next_cursor: 0,
      has_more: false,
    });

    const report = await flushOutbox();
    expect(report.conflicts).toBe(1);

    const conflicted = await db.outbox.get(operation.op_id);
    expect(conflicted?.status).toBe("CONFLICT");
    expect(conflicted?.conflict_info?.server_version).toBe(3);

    await retryWithLatestVersion(conflicted!);
    const retried = await db.outbox.get(operation.op_id);
    expect(retried?.status).toBe("PENDING");
    expect(retried?.base_version).toBe(3);
  });

  it("persists pull cursor only after local changes succeed", async () => {
    await setPullCursor(5);
    expect(await getPullCursor()).toBe(5);

    vi.spyOn(syncApi, "pull").mockResolvedValue({
      changes: [
        {
          seq: 6,
          entity_type: "fault",
          entity_id: 50,
          operation_type: "CREATE_FAULT",
          version: 1,
          timestamp: "2026-12-15T07:00:00Z",
          data: {
            id: 50,
            asset_id: 1,
            asset_code: "SNK-01",
            title: "Pulled Fault",
            description: "From server",
            severity: "low",
            status: "open",
            created_at: "2026-12-15T07:00:00Z",
            updated_at: "2026-12-15T07:00:00Z",
          },
        },
      ],
      next_cursor: 6,
      has_more: false,
    });

    // Simulate failure applying local fault -> cursor must remain 5
    const putSpy = vi
      .spyOn(db.faults, "put")
      .mockRejectedValueOnce(new Error("IndexedDB write failed"));
    await expect(pullChanges()).rejects.toThrow("IndexedDB write failed");
    expect(await getPullCursor()).toBe(5);

    putSpy.mockRestore();
    const applied = await pullChanges();
    expect(applied).toBe(1);
    expect(await getPullCursor()).toBe(6);
  });

  it("prevents concurrent flushOutbox executions", async () => {
    await createFaultOfflineFirst({
      asset_id: 1,
      title: "Single Flush Guard",
      description: "Must only push once",
      severity: "low",
    });

    const pushSpy = vi.spyOn(syncApi, "push").mockImplementation(async (ops) => {
      await new Promise((r) => setTimeout(r, 30));
      return {
        results: ops.map((o) => ({
          op_id: o.op_id,
          local_id: o.local_id,
          status: "accepted" as const,
          server_id: 200,
          server_version: 1,
          seq: 1,
          error: null,
          conflict: null,
          entity: null,
        })),
      };
    });
    vi.spyOn(syncApi, "pull").mockResolvedValue({
      changes: [],
      next_cursor: 1,
      has_more: false,
    });

    const [r1, r2] = await Promise.all([flushOutbox(), flushOutbox()]);
    expect(pushSpy).toHaveBeenCalledTimes(1);
    expect(r1).toEqual(r2);
  });

  it("displays OFFLINE badge and saves report as PENDING in FieldReportPage", async () => {
    Object.defineProperty(navigator, "onLine", {
      configurable: true,
      value: false,
    });
    vi.spyOn(AuthContextModule, "useAuth").mockReturnValue({
      user: {
        id: 2,
        username: "technician",
        email: "tech1@sainikos.local",
        full_name: "Sgt. Arjun Verma",
        role: "technician",
        is_active: true,
      },
      token: "tok",
      loading: false,
      login: vi.fn(),
      logout: vi.fn(),
    });
    vi.spyOn(NotificationContextModule, "useNotifications").mockReturnValue({
      toasts: [],
      unreadCount: 0,
      recentFaults: [],
      online: false,
      syncStats: {
        pending: 0,
        syncing: 0,
        synced: 0,
        failed: 0,
        conflict: 0,
        lastSuccessAt: null,
        pullCursor: 0,
      },
      isSyncing: false,
      pushToast: vi.fn(),
      dismissToast: vi.fn(),
      markAllRead: vi.fn(),
      markFaultSeen: vi.fn(),
      refreshFaultFeed: vi.fn(),
      refreshSyncStats: vi.fn().mockResolvedValue(undefined),
      triggerManualSync: vi.fn(),
    });

    await db.syncMeta.put({
      key: "cached_assets",
      value: [SAMPLE_ASSET],
      updated_at: "2026-12-15T06:00:00Z",
    });
    const listSpy = vi.spyOn(assetsApi, "list");

    render(
      <MemoryRouter>
        <FieldReportPage />
      </MemoryRouter>
    );

    expect(screen.getByText("OFFLINE")).toBeInTheDocument();
    await screen.findByRole("option", { name: /SNK-01/i });
    expect(listSpy).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/fault title/i), {
      target: { value: "Offline UI Fault" },
    });
    fireEvent.change(screen.getByLabelText(/diagnostic description/i), {
      target: { value: "Saved while offline in UI." },
    });
    fireEvent.click(
      screen.getByRole("button", { name: /save fault report offline/i })
    );

    expect(await screen.findByRole("status")).toHaveTextContent(
      /saved locally \(pending\)/i
    );
    await waitFor(async () => {
      expect(await db.faults.count()).toBe(1);
    });
    expect(screen.getByText("Offline UI Fault")).toBeInTheDocument();
    expect(screen.getByText("PENDING")).toBeInTheDocument();
  });
});
