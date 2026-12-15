import { getReadyPendingOperations } from "../db/outboxRepository";
import { emitSyncStateChanged, flushOutbox } from "./syncEngine";

let schedulerStarted = false;
let retryTimer: number | null = null;

async function triggerSyncIfReady(): Promise<void> {
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    emitSyncStateChanged();
    return;
  }
  await flushOutbox();
}

export function startSyncScheduler(): () => void {
  if (schedulerStarted || typeof window === "undefined") {
    return () => {};
  }
  schedulerStarted = true;

  const handleOnline = () => {
    emitSyncStateChanged();
    void triggerSyncIfReady();
  };

  const handleOffline = () => {
    emitSyncStateChanged();
  };

  const handleVisibility = () => {
    if (document.visibilityState === "visible") {
      void triggerSyncIfReady();
    }
  };

  window.addEventListener("online", handleOnline);
  window.addEventListener("offline", handleOffline);
  document.addEventListener("visibilitychange", handleVisibility);

  // Foreground retry check every 10s while app is active and online
  retryTimer = window.setInterval(async () => {
    if (!navigator.onLine) return;
    const ready = await getReadyPendingOperations();
    if (ready.length > 0) {
      await flushOutbox();
    }
  }, 10000);

  // Initial sync on startup
  void triggerSyncIfReady();

  return () => {
    schedulerStarted = false;
    window.removeEventListener("online", handleOnline);
    window.removeEventListener("offline", handleOffline);
    document.removeEventListener("visibilitychange", handleVisibility);
    if (retryTimer !== null) {
      window.clearInterval(retryTimer);
      retryTimer = null;
    }
  };
}
