import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { faultsApi, POLL_INTERVAL_MS } from "../api/client";
import { getOutboxStats, type OutboxStats } from "../db/outboxRepository";
import { flushOutbox } from "../sync/syncEngine";
import { startSyncScheduler } from "../sync/syncScheduler";
import type { SyncFlushReport } from "../sync/syncTypes";
import type { Fault } from "../types";
import { useAuth } from "./AuthContext";

export interface ToastNotification {
  id: string;
  title: string;
  message: string;
  variant: "info" | "success" | "warning" | "error";
  createdAt: string;
}

const DEFAULT_SYNC_STATS: OutboxStats = {
  pending: 0,
  syncing: 0,
  synced: 0,
  failed: 0,
  conflict: 0,
  lastSuccessAt: null,
  pullCursor: 0,
};

interface NotificationContextValue {
  toasts: ToastNotification[];
  unreadCount: number;
  recentFaults: Fault[];
  online: boolean;
  syncStats: OutboxStats;
  isSyncing: boolean;
  pushToast: (toast: Omit<ToastNotification, "id" | "createdAt">) => void;
  dismissToast: (id: string) => void;
  markAllRead: () => void;
  markFaultSeen: (faultId: number) => void;
  refreshFaultFeed: () => Promise<void>;
  refreshSyncStats: () => Promise<void>;
  triggerManualSync: () => Promise<SyncFlushReport>;
}

const NotificationContext = createContext<NotificationContextValue | undefined>(
  undefined
);

export const NotificationProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { token } = useAuth();
  const [toasts, setToasts] = useState<ToastNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [recentFaults, setRecentFaults] = useState<Fault[]>([]);
  const [online, setOnline] = useState<boolean>(() =>
    typeof navigator !== "undefined" ? navigator.onLine !== false : true
  );
  const [syncStats, setSyncStats] = useState<OutboxStats>(DEFAULT_SYNC_STATS);
  const [isSyncing, setIsSyncing] = useState(false);

  const seenFaultIdsRef = useRef<Set<number>>(new Set());
  const initializedRef = useRef(false);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (toast: Omit<ToastNotification, "id" | "createdAt">) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const entry: ToastNotification = {
        ...toast,
        id,
        createdAt: new Date().toISOString(),
      };
      setToasts((prev) => [entry, ...prev].slice(0, 5));
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 6000);
    },
    []
  );

  const markAllRead = useCallback(() => {
    setUnreadCount(0);
  }, []);

  const markFaultSeen = useCallback((faultId: number) => {
    seenFaultIdsRef.current.add(faultId);
  }, []);

  const refreshSyncStats = useCallback(async () => {
    try {
      const stats = await getOutboxStats();
      setSyncStats(stats);
    } catch {
      // Ignore IndexedDB errors in non-browser environments
    }
  }, []);

  const refreshFaultFeed = useCallback(async () => {
    if (!token || (typeof navigator !== "undefined" && !navigator.onLine)) return;
    try {
      const faults = await faultsApi.list();
      setRecentFaults(faults.slice(0, 10));

      if (!initializedRef.current) {
        faults.forEach((f) => seenFaultIdsRef.current.add(f.id));
        initializedRef.current = true;
        return;
      }

      const newlyArrived = faults.filter(
        (f) => !seenFaultIdsRef.current.has(f.id)
      );
      if (newlyArrived.length > 0) {
        newlyArrived.forEach((f) => {
          seenFaultIdsRef.current.add(f.id);
          pushToast({
            title: `New Fault: ${f.asset_code}`,
            message: `${f.title} (${f.severity.toUpperCase()}) reported by ${f.reported_by_name}`,
            variant:
              f.severity === "critical" || f.severity === "high"
                ? "error"
                : "warning",
          });
        });
        setUnreadCount((c) => c + newlyArrived.length);
      }
    } catch {
      // Polling errors are handled gracefully by individual views
    }
  }, [token, pushToast]);

  const triggerManualSync = useCallback(async (): Promise<SyncFlushReport> => {
    setIsSyncing(true);
    try {
      const report = await flushOutbox();
      report.syncedServerIds.forEach((id) => seenFaultIdsRef.current.add(id));
      await refreshSyncStats();
      if (report.accepted > 0 || report.duplicates > 0) {
        await refreshFaultFeed();
      }
      return report;
    } finally {
      setIsSyncing(false);
    }
  }, [refreshFaultFeed, refreshSyncStats]);

  useEffect(() => {
    const handleOnline = () => setOnline(true);
    const handleOffline = () => setOnline(false);
    const handleSyncUpdated = () => {
      void refreshSyncStats();
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    window.addEventListener("sainik:sync-updated", handleSyncUpdated);
    void refreshSyncStats();

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("sainik:sync-updated", handleSyncUpdated);
    };
  }, [refreshSyncStats]);

  useEffect(() => {
    if (!token) {
      initializedRef.current = false;
      seenFaultIdsRef.current.clear();
      setRecentFaults([]);
      setUnreadCount(0);
      return;
    }

    const stopScheduler = startSyncScheduler();
    void refreshFaultFeed();
    const timer = window.setInterval(
      refreshFaultFeed,
      Math.max(POLL_INTERVAL_MS, 3000)
    );
    return () => {
      stopScheduler();
      window.clearInterval(timer);
    };
  }, [token, refreshFaultFeed]);

  return (
    <NotificationContext.Provider
      value={{
        toasts,
        unreadCount,
        recentFaults,
        online,
        syncStats,
        isSyncing,
        pushToast,
        dismissToast,
        markAllRead,
        markFaultSeen,
        refreshFaultFeed,
        refreshSyncStats,
        triggerManualSync,
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
};

export function useNotifications(): NotificationContextValue {
  const ctx = useContext(NotificationContext);
  if (!ctx) {
    throw new Error("useNotifications must be used inside NotificationProvider");
  }
  return ctx;
}
