import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Plus, Wrench, X } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import {
  assetsApi,
  extractErrorMessage,
  faultsApi,
  maintenanceApi,
} from "../api/client";
import { StatusBadge } from "../components/StatusBadge";
import { OfflineBanner } from "../components/OfflineBanner";
import { useAuth } from "../context/AuthContext";
import { useNotifications } from "../context/NotificationContext";
import { getModuleCache, isOfflineOrNetworkError, setModuleCache } from "../db/pageCache";
import type { Asset, Fault, MaintenanceRecord } from "../types";

export const MaintenancePage: React.FC = () => {
  const { user } = useAuth();
  const { online = true, pushToast } = useNotifications();
  const [searchParams] = useSearchParams();
  const isCommander = user?.role === "commander";

  const [records, setRecords] = useState<MaintenanceRecord[]>([]);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [openFaults, setOpenFaults] = useState<Fault[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cachedAt, setCachedAt] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [assetId, setAssetId] = useState<string>(searchParams.get("asset_id") || "");
  const [faultId, setFaultId] = useState<string>(searchParams.get("fault_id") || "");
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const fetchData = useCallback(async () => {
    if (!online) {
      const cached = await getModuleCache<{ records: MaintenanceRecord[]; assets: Asset[]; openFaults: Fault[] }>("maintenance");
      if (cached) {
        setRecords(cached.data.records);
        setAssets(cached.data.assets);
        setOpenFaults(cached.data.openFaults);
        setCachedAt(cached.cachedAt);
      }
      setError(null);
      setLoading(false);
      return;
    }
    try {
      const [recs, assetList, faults] = await Promise.all([
        maintenanceApi.list(),
        assetsApi.list(),
        faultsApi.list({ status: "open" }),
      ]);
      setRecords(recs);
      setAssets(assetList);
      setOpenFaults(faults);
      setCachedAt(null);
      setError(null);
      void setModuleCache("maintenance", { records: recs, assets: assetList, openFaults: faults });
      if (!assetId && assetList.length > 0) {
        setAssetId(String(assetList[0].id));
      }
    } catch (err) {
      if (isOfflineOrNetworkError(err)) {
        const cached = await getModuleCache<{ records: MaintenanceRecord[]; assets: Asset[]; openFaults: Fault[] }>("maintenance");
        if (cached) {
          setRecords(cached.data.records);
          setAssets(cached.data.assets);
          setOpenFaults(cached.data.openFaults);
          setCachedAt(cached.cachedAt);
        }
        setError(null);
      } else {
        setError(extractErrorMessage(err, "Failed to load maintenance records"));
      }
    } finally {
      setLoading(false);
    }
  }, [online, assetId]);

  useEffect(() => {
    void fetchData();
    if (searchParams.get("asset_id") && isCommander) {
      setModalOpen(true);
    }
  }, [fetchData, searchParams, isCommander]);

  const handleAuthorize = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assetId) return;
    setSaving(true);
    try {
      const created = await maintenanceApi.create({
        asset_id: Number(assetId),
        fault_id: faultId ? Number(faultId) : null,
        title: title.trim(),
        notes: notes.trim(),
      });
      pushToast({
        title: "Maintenance Authorized",
        message: `${created.asset_code} placed into maintenance bay.`,
        variant: "success",
      });
      setModalOpen(false);
      setTitle("");
      setNotes("");
      await fetchData();
    } catch (err) {
      pushToast({
        title: "Authorization Failed",
        message: extractErrorMessage(err, "Could not authorize maintenance"),
        variant: "error",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleTransition = async (
    rec: MaintenanceRecord,
    nextStatus: "in_progress" | "completed"
  ) => {
    try {
      await maintenanceApi.update(rec.id, { status: nextStatus });
      pushToast({
        title:
          nextStatus === "completed"
            ? "Maintenance Completed"
            : "Maintenance Started",
        message: `${rec.asset_code} updated to ${nextStatus.replace("_", " ")}.`,
        variant: "success",
      });
      await fetchData();
    } catch (err) {
      pushToast({
        title: "Update Failed",
        message: extractErrorMessage(err, "Unable to update maintenance"),
        variant: "error",
      });
    }
  };

  return (
    <div className="space-y-6">
      <OfflineBanner
        online={online}
        cachedAt={cachedAt}
        hasCachedData={records.length > 0}
        moduleName="Maintenance Ops"
      />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-[#E7EBDD] sm:text-2xl">
            Maintenance Operations
          </h1>
          <p className="mt-0.5 text-sm text-[#A7B09F]">
            Commander-authorized depot repairs, fault resolution, and readiness restoration
          </p>
        </div>

        {isCommander && (
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-[#79845A] px-4 py-2 text-sm font-semibold text-[#101713] hover:bg-[#D6BA82]"
          >
            <Plus className="h-4 w-4" />
            Authorize Maintenance
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-lg border border-[#C65B50]/40 bg-[#C65B50]/10 p-4 text-sm text-[#C65B50]">
          {error}
        </div>
      )}

      <div className="overflow-hidden rounded-lg border border-[#344238] bg-[#202C24]">
        {loading ? (
          <div className="flex h-48 items-center justify-center text-sm text-[#A7B09F]">
            Loading maintenance queue...
          </div>
        ) : records.length === 0 ? (
          <div className="py-12 text-center text-sm text-[#A7B09F]">
            No maintenance records found.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-left text-sm">
              <thead className="border-b border-[#344238] bg-[#19231D] text-xs uppercase tracking-wider text-[#A7B09F]">
                <tr>
                  <th className="px-4 py-3 font-medium">ID</th>
                  <th className="px-4 py-3 font-medium">Asset</th>
                  <th className="px-4 py-3 font-medium">Work Order</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Authorized By</th>
                  {isCommander && (
                    <th className="px-4 py-3 text-right font-medium">Actions</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {records.map((rec) => (
                  <tr key={rec.id}>
                    <td className="px-4 py-3 font-mono text-xs text-[#A7B09F]">
                      M-{rec.id}
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-mono text-xs font-semibold text-[#79845A]">
                        {rec.asset_code}
                      </span>
                      <p className="text-xs text-[#A7B09F]">{rec.asset_name}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-[#E7EBDD]">{rec.title}</p>
                      {rec.fault_id && (
                        <p className="text-xs text-[#A7B09F]">
                          Linked Fault #{rec.fault_id}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge
                        value={
                          rec.status === "completed"
                            ? "resolved"
                            : rec.status === "in_progress"
                            ? "in_progress"
                            : "maintenance"
                        }
                      />
                    </td>
                    <td className="px-4 py-3 text-xs text-[#A7B09F]">
                      {rec.authorized_by_name}
                    </td>
                    {isCommander && (
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex gap-2">
                          {rec.status === "authorized" && (
                            <button
                              type="button"
                              onClick={() => handleTransition(rec, "in_progress")}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#344238] bg-[#101713] px-2.5 py-1 text-xs text-[#E7EBDD] hover:border-[#79845A]/40"
                            >
                              <Wrench className="h-3.5 w-3.5 text-[#79845A]" />
                              Start
                            </button>
                          )}
                          {rec.status !== "completed" && (
                            <button
                              type="button"
                              onClick={() => handleTransition(rec, "completed")}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#526B45]/40 bg-[#526B45]/15 px-2.5 py-1 text-xs text-[#526B45] hover:bg-[#526B45]/25"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Complete
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-lg rounded-lg border border-[#344238] bg-[#202C24] p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-[#344238] pb-3">
              <h2 className="text-lg font-semibold text-[#E7EBDD]">
                Authorize Asset Maintenance
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded p-1 text-[#A7B09F]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleAuthorize} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs text-[#A7B09F]">Asset</label>
                <select
                  value={assetId}
                  onChange={(e) => setAssetId(e.target.value)}
                  className="w-full rounded-lg border border-[#344238] bg-[#101713] px-3 py-2 text-sm text-[#E7EBDD]"
                >
                  {assets.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.code} — {a.name} ({a.status})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs text-[#A7B09F]">
                  Linked Fault (Optional)
                </label>
                <select
                  value={faultId}
                  onChange={(e) => setFaultId(e.target.value)}
                  className="w-full rounded-lg border border-[#344238] bg-[#101713] px-3 py-2 text-sm text-[#E7EBDD]"
                >
                  <option value="">None (Scheduled Maintenance)</option>
                  {openFaults.map((f) => (
                    <option key={f.id} value={f.id}>
                      #{f.id} {f.asset_code} — {f.title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs text-[#A7B09F]">
                  Work Order Title
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Replace Hydraulic Manifold Seal"
                  className="w-full rounded-lg border border-[#344238] bg-[#101713] px-3 py-2 text-sm text-[#E7EBDD]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-[#A7B09F]">Notes</label>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Required spare parts or bay instructions..."
                  className="w-full rounded-lg border border-[#344238] bg-[#101713] px-3 py-2 text-sm text-[#E7EBDD]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-[#344238] px-4 py-2 text-xs text-[#A7B09F]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#79845A] px-4 py-2 text-xs font-semibold text-[#101713]"
                >
                  {saving ? "Authorizing..." : "Authorize Maintenance"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
