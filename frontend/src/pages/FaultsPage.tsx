import React, { useCallback, useEffect, useState } from "react";
import { AlertOctagon, Search, Wrench, X } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { extractErrorMessage, faultsApi, POLL_INTERVAL_MS } from "../api/client";
import { StatusBadge } from "../components/StatusBadge";
import { useAuth } from "../context/AuthContext";
import { useNotifications } from "../context/NotificationContext";
import type { Fault, FaultStatus } from "../types";

export const FaultsPage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { pushToast, refreshFaultFeed } = useNotifications();
  const isCommander = user?.role === "commander";

  const [faults, setFaults] = useState<Fault[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [severityFilter, setSeverityFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  const [selectedFault, setSelectedFault] = useState<Fault | null>(null);
  const [updatingId, setUpdatingId] = useState<number | null>(null);

  const fetchFaults = useCallback(async () => {
    try {
      const data = await faultsApi.list({
        search: search.trim() || undefined,
        severity: severityFilter !== "all" ? severityFilter : undefined,
        status: statusFilter !== "all" ? statusFilter : undefined,
      });
      setFaults(data);
      setError(null);
      setSelectedFault((prev) =>
        prev ? data.find((f) => f.id === prev.id) ?? null : null
      );
    } catch (err) {
      setError(extractErrorMessage(err, "Failed to load fault queue"));
    } finally {
      setLoading(false);
    }
  }, [search, severityFilter, statusFilter]);

  useEffect(() => {
    const debounce = window.setTimeout(fetchFaults, 150);
    const timer = window.setInterval(fetchFaults, Math.max(POLL_INTERVAL_MS, 4000));
    return () => {
      window.clearTimeout(debounce);
      window.clearInterval(timer);
    };
  }, [fetchFaults]);

  const handleStatusChange = async (fault: Fault, nextStatus: FaultStatus) => {
    if (!isCommander || fault.status === nextStatus) return;
    setUpdatingId(fault.id);
    try {
      const updated = await faultsApi.updateStatus(fault.id, nextStatus);
      pushToast({
        title: `Fault #${updated.id} Updated`,
        message: `${updated.asset_code} marked as ${nextStatus.replace("_", " ")}.`,
        variant: nextStatus === "resolved" ? "success" : "info",
      });
      await Promise.all([fetchFaults(), refreshFaultFeed()]);
    } catch (err) {
      pushToast({
        title: "Status Update Failed",
        message: extractErrorMessage(err, "Unable to update fault status"),
        variant: "error",
      });
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-[#F5F2EB] sm:text-2xl">
            Fault Management
          </h1>
          <p className="mt-0.5 text-sm text-[#94A3B8]">
            Track reported defects, triage severity, and authorize resolution
          </p>
        </div>
        {!isCommander && (
          <span className="inline-flex items-center rounded-lg border border-white/10 bg-[#172235] px-3 py-1.5 text-xs text-[#94A3B8]">
            Status updates restricted to Commander role
          </span>
        )}
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-white/10 bg-[#172235] p-4 sm:grid-cols-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search fault, asset, or reporter..."
            aria-label="Search faults"
            className="w-full rounded-lg border border-white/10 bg-[#0B1220] py-2 pl-9 pr-3 text-sm text-[#F5F2EB] placeholder-[#94A3B8]/60 focus:border-[#C8A96B] focus:outline-none"
          />
        </div>

        <select
          value={severityFilter}
          onChange={(e) => setSeverityFilter(e.target.value)}
          aria-label="Filter by severity"
          className="rounded-lg border border-white/10 bg-[#0B1220] px-3 py-2 text-sm text-[#F5F2EB] focus:border-[#C8A96B] focus:outline-none"
        >
          <option value="all">All Severities</option>
          <option value="critical">Critical</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filter by fault status"
          className="rounded-lg border border-white/10 bg-[#0B1220] px-3 py-2 text-sm text-[#F5F2EB] focus:border-[#C8A96B] focus:outline-none"
        >
          <option value="all">All Statuses</option>
          <option value="open">Open</option>
          <option value="in_progress">In Progress</option>
          <option value="resolved">Resolved</option>
        </select>
      </div>

      {error && (
        <div className="rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/10 p-4 text-sm text-[#EF4444]">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div
          className={`overflow-hidden rounded-xl border border-white/10 bg-[#172235] ${
            selectedFault ? "xl:col-span-2" : "xl:col-span-3"
          }`}
        >
          {loading ? (
            <div className="flex h-48 items-center justify-center text-sm text-[#94A3B8]">
              Loading fault queue...
            </div>
          ) : faults.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <AlertOctagon className="mb-2 h-8 w-8 text-[#94A3B8]/50" />
              <p className="text-sm font-medium text-[#F5F2EB]">No faults found</p>
              <p className="mt-1 text-xs text-[#94A3B8]">
                No fault reports match your current filters.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[740px] text-left text-sm">
                <thead className="border-b border-white/10 bg-[#111A2C] text-xs uppercase tracking-wider text-[#94A3B8]">
                  <tr>
                    <th className="px-4 py-3 font-medium">ID</th>
                    <th className="px-4 py-3 font-medium">Asset</th>
                    <th className="px-4 py-3 font-medium">Title</th>
                    <th className="px-4 py-3 font-medium">Severity</th>
                    <th className="px-4 py-3 font-medium">Reported By</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium">Created</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {faults.map((fault) => {
                    const isSelected = selectedFault?.id === fault.id;
                    return (
                      <tr
                        key={fault.id}
                        onClick={() => setSelectedFault(fault)}
                        className={`cursor-pointer transition hover:bg-white/[0.03] ${
                          isSelected ? "bg-[#C8A96B]/10" : ""
                        }`}
                      >
                        <td className="px-4 py-3 font-mono text-xs text-[#94A3B8]">
                          #{fault.id}
                        </td>
                        <td className="px-4 py-3">
                          <span className="font-mono text-xs font-semibold text-[#C8A96B]">
                            {fault.asset_code}
                          </span>
                          <p className="text-xs text-[#94A3B8]">{fault.asset_name}</p>
                        </td>
                        <td className="px-4 py-3 font-medium text-[#F5F2EB]">
                          {fault.title}
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge value={fault.severity} />
                        </td>
                        <td className="px-4 py-3 text-xs text-[#94A3B8]">
                          {fault.reported_by_name}
                        </td>
                        <td
                          className="px-4 py-3"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {isCommander ? (
                            <select
                              aria-label={`Update status for fault ${fault.id}`}
                              disabled={updatingId === fault.id}
                              value={fault.status}
                              onChange={(e) =>
                                handleStatusChange(
                                  fault,
                                  e.target.value as FaultStatus
                                )
                              }
                              className="rounded-lg border border-white/10 bg-[#0B1220] px-2.5 py-1 text-xs text-[#F5F2EB] focus:border-[#C8A96B] focus:outline-none disabled:opacity-50"
                            >
                              <option value="open">Open</option>
                              <option value="in_progress">In Progress</option>
                              <option value="resolved">Resolved</option>
                            </select>
                          ) : (
                            <StatusBadge value={fault.status} />
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs text-[#94A3B8]">
                          {new Date(fault.created_at).toLocaleString()}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Fault Detail Panel */}
        {selectedFault && (
          <div className="rounded-xl border border-white/10 bg-[#172235] p-5">
            <div className="flex items-start justify-between gap-2 border-b border-white/10 pb-4">
              <div>
                <span className="font-mono text-xs font-semibold text-[#C8A96B]">
                  FAULT #{selectedFault.id} • {selectedFault.asset_code}
                </span>
                <h2 className="mt-1 text-lg font-semibold text-[#F5F2EB]">
                  {selectedFault.title}
                </h2>
                <p className="text-xs text-[#94A3B8]">
                  {selectedFault.asset_name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedFault(null)}
                className="rounded p-1 text-[#94A3B8] hover:bg-white/10 hover:text-[#F5F2EB]"
                aria-label="Close fault detail"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-4 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs text-[#94A3B8]">Severity</span>
                <StatusBadge value={selectedFault.severity} />
              </div>

              <div className="flex items-center justify-between">
                <span className="text-xs text-[#94A3B8]">Current Status</span>
                <StatusBadge value={selectedFault.status} />
              </div>

              <div className="rounded-lg bg-[#0B1220]/70 p-3.5">
                <p className="mb-1 text-xs font-medium uppercase tracking-wider text-[#94A3B8]">
                  Diagnostic Notes
                </p>
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-[#F5F2EB]">
                  {selectedFault.description}
                </p>
              </div>

              <div className="space-y-1 border-t border-white/10 pt-3 text-xs text-[#94A3B8]">
                <p>
                  Reported by:{" "}
                  <span className="text-[#F5F2EB]">
                    {selectedFault.reported_by_name}
                  </span>
                </p>
                <p>
                  Reported at:{" "}
                  <span className="text-[#F5F2EB]">
                    {new Date(selectedFault.created_at).toLocaleString()}
                  </span>
                </p>
                <p>
                  Last updated:{" "}
                  <span className="text-[#F5F2EB]">
                    {new Date(selectedFault.updated_at).toLocaleString()}
                  </span>
                </p>
              </div>

              {isCommander && (
                <div className="border-t border-white/10 pt-3">
                  <p className="mb-2 text-xs font-medium text-[#94A3B8]">
                    Update Resolution Status
                  </p>
                  <div className="grid grid-cols-3 gap-2">
                    {(["open", "in_progress", "resolved"] as FaultStatus[]).map(
                      (st) => (
                        <button
                          key={st}
                          type="button"
                          disabled={updatingId === selectedFault.id}
                          onClick={() => handleStatusChange(selectedFault, st)}
                          className={`rounded-lg border px-2 py-2 text-xs font-medium capitalize transition ${
                            selectedFault.status === st
                              ? "border-[#C8A96B] bg-[#C8A96B]/15 text-[#C8A96B]"
                              : "border-white/10 bg-[#0B1220] text-[#94A3B8] hover:text-[#F5F2EB]"
                          }`}
                        >
                          {st.replace("_", " ")}
                        </button>
                      )
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      navigate(
                        `/maintenance?asset_id=${selectedFault.asset_id}&fault_id=${selectedFault.id}`
                      )
                    }
                    className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#C8A96B]/40 bg-[#C8A96B]/10 px-3 py-2 text-xs font-semibold text-[#C8A96B] hover:bg-[#C8A96B]/20"
                  >
                    <Wrench className="h-3.5 w-3.5" />
                    Authorize Maintenance &amp; Issue Parts
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
