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
import { useAuth } from "../context/AuthContext";
import { useNotifications } from "../context/NotificationContext";
import type { Asset, Fault, MaintenanceRecord } from "../types";

export const MaintenancePage: React.FC = () => {
  const { user } = useAuth();
  const { pushToast } = useNotifications();
  const [searchParams] = useSearchParams();
  const isCommander = user?.role === "commander";

  const [records, setRecords] = useState<MaintenanceRecord[]>([]);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [openFaults, setOpenFaults] = useState<Fault[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [assetId, setAssetId] = useState<string>(searchParams.get("asset_id") || "");
  const [faultId, setFaultId] = useState<string>(searchParams.get("fault_id") || "");
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const fetchData = useCallback(async () => {
    try {
      const [recs, assetList, faults] = await Promise.all([
        maintenanceApi.list(),
        assetsApi.list(),
        faultsApi.list({ status: "open" }),
      ]);
      setRecords(recs);
      setAssets(assetList);
      setOpenFaults(faults);
      setError(null);
      if (!assetId && assetList.length > 0) {
        setAssetId(String(assetList[0].id));
      }
    } catch (err) {
      setError(extractErrorMessage(err, "Failed to load maintenance records"));
    } finally {
      setLoading(false);
    }
  }, [assetId]);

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
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-[#F5F2EB] sm:text-2xl">
            Maintenance Operations
          </h1>
          <p className="mt-0.5 text-sm text-[#94A3B8]">
            Commander-authorized depot repairs, fault resolution, and readiness restoration
          </p>
        </div>

        {isCommander && (
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-[#C8A96B] px-4 py-2 text-sm font-semibold text-[#0B1220] hover:bg-[#D6BA82]"
          >
            <Plus className="h-4 w-4" />
            Authorize Maintenance
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/10 p-4 text-sm text-[#EF4444]">
          {error}
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-white/10 bg-[#172235]">
        {loading ? (
          <div className="flex h-48 items-center justify-center text-sm text-[#94A3B8]">
            Loading maintenance queue...
          </div>
        ) : records.length === 0 ? (
          <div className="py-12 text-center text-sm text-[#94A3B8]">
            No maintenance records found.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-left text-sm">
              <thead className="border-b border-white/10 bg-[#111A2C] text-xs uppercase tracking-wider text-[#94A3B8]">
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
                    <td className="px-4 py-3 font-mono text-xs text-[#94A3B8]">
                      M-{rec.id}
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-mono text-xs font-semibold text-[#C8A96B]">
                        {rec.asset_code}
                      </span>
                      <p className="text-xs text-[#94A3B8]">{rec.asset_name}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-[#F5F2EB]">{rec.title}</p>
                      {rec.fault_id && (
                        <p className="text-xs text-[#94A3B8]">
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
                    <td className="px-4 py-3 text-xs text-[#94A3B8]">
                      {rec.authorized_by_name}
                    </td>
                    {isCommander && (
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex gap-2">
                          {rec.status === "authorized" && (
                            <button
                              type="button"
                              onClick={() => handleTransition(rec, "in_progress")}
                              className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#0B1220] px-2.5 py-1 text-xs text-[#F5F2EB] hover:border-[#C8A96B]/40"
                            >
                              <Wrench className="h-3.5 w-3.5 text-[#C8A96B]" />
                              Start
                            </button>
                          )}
                          {rec.status !== "completed" && (
                            <button
                              type="button"
                              onClick={() => handleTransition(rec, "completed")}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#22C55E]/40 bg-[#22C55E]/15 px-2.5 py-1 text-xs text-[#22C55E] hover:bg-[#22C55E]/25"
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
          <div className="w-full max-w-lg rounded-2xl border border-white/10 bg-[#172235] p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-3">
              <h2 className="text-lg font-semibold text-[#F5F2EB]">
                Authorize Asset Maintenance
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded p-1 text-[#94A3B8]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleAuthorize} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs text-[#94A3B8]">Asset</label>
                <select
                  value={assetId}
                  onChange={(e) => setAssetId(e.target.value)}
                  className="w-full rounded-lg border border-white/10 bg-[#0B1220] px-3 py-2 text-sm text-[#F5F2EB]"
                >
                  {assets.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.code} — {a.name} ({a.status})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs text-[#94A3B8]">
                  Linked Fault (Optional)
                </label>
                <select
                  value={faultId}
                  onChange={(e) => setFaultId(e.target.value)}
                  className="w-full rounded-lg border border-white/10 bg-[#0B1220] px-3 py-2 text-sm text-[#F5F2EB]"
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
                <label className="mb-1 block text-xs text-[#94A3B8]">
                  Work Order Title
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Replace Hydraulic Manifold Seal"
                  className="w-full rounded-lg border border-white/10 bg-[#0B1220] px-3 py-2 text-sm text-[#F5F2EB]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-[#94A3B8]">Notes</label>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Required spare parts or bay instructions..."
                  className="w-full rounded-lg border border-white/10 bg-[#0B1220] px-3 py-2 text-sm text-[#F5F2EB]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-white/10 px-4 py-2 text-xs text-[#94A3B8]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#C8A96B] px-4 py-2 text-xs font-semibold text-[#0B1220]"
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
