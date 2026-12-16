import { db } from "./database";

export interface CachedModulePayload<T> {
  data: T;
  cachedAt: string;
}

export async function setModuleCache<T>(key: string, data: T): Promise<string> {
  const cachedAt = new Date().toISOString();
  try {
    await db.syncMeta.put({
      key: `page_cache:${key}`,
      value: { data, cachedAt } satisfies CachedModulePayload<T>,
      updated_at: cachedAt,
    });
  } catch {
    // Ignore IndexedDB quota/availability errors
  }
  return cachedAt;
}

export async function getModuleCache<T>(
  key: string
): Promise<CachedModulePayload<T> | null> {
  try {
    const entry = await db.syncMeta.get(`page_cache:${key}`);
    if (!entry || !entry.value || typeof entry.value !== "object") return null;
    return entry.value as CachedModulePayload<T>;
  } catch {
    return null;
  }
}

export function isOfflineOrNetworkError(err: unknown): boolean {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return true;
  }
  if (err && typeof err === "object") {
    const maybeErr = err as { code?: string; message?: string; response?: unknown };
    if (!maybeErr.response && (maybeErr.code === "ERR_NETWORK" || /network error/i.test(maybeErr.message || ""))) {
      return true;
    }
  }
  return false;
}
