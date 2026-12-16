import React, { useCallback, useEffect, useState } from "react";
import {
  Download,
  FileSpreadsheet,
  FileText,
  Lock,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import {
  enterpriseApi,
  extractErrorMessage,
  reportsApi,
  type AuditLogEntry,
  type ReportSummaryResponse,
} from "../api/client";
import { OfflineBanner } from "../components/OfflineBanner";
import { useAuth } from "../context/AuthContext";
import { useNotifications } from "../context/NotificationContext";
import { getModuleCache, isOfflineOrNetworkError, setModuleCache } from "../db/pageCache";

export const ReportsPage: React.FC = () => {
  const { user } = useAuth();
  const { online = true, pushToast } = useNotifications();
  const isCommander = user?.role === "commander";

  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [summary, setSummary] = useState<ReportSummaryResponse | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cachedAt, setCachedAt] = useState<string | null>(null);

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError(null);
    if (!online) {
      const cached = await getModuleCache<{ summary: ReportSummaryResponse; auditLogs: AuditLogEntry[] }>("reports");
      if (cached) {
        setSummary(cached.data.summary);
        setAuditLogs(cached.data.auditLogs);
        setCachedAt(cached.cachedAt);
      }
      setLoading(false);
      return;
    }
    try {
      const params: { date_from?: string; date_to?: string } = {};
      if (dateFrom) params.date_from = dateFrom;
      if (dateTo) params.date_to = dateTo;
      const data = await reportsApi.getSummary(params);
      setSummary(data);

      let logs: AuditLogEntry[] = [];
      if (isCommander) {
        logs = await enterpriseApi.listAuditLogs(25, 0);
        setAuditLogs(logs);
      } else {
        setAuditLogs([]);
      }
      setCachedAt(null);
      if (!dateFrom && !dateTo) {
        void setModuleCache("reports", { summary: data, auditLogs: logs });
      }
    } catch (err) {
      if (isOfflineOrNetworkError(err)) {
        const cached = await getModuleCache<{ summary: ReportSummaryResponse; auditLogs: AuditLogEntry[] }>("reports");
        if (cached) {
          setSummary(cached.data.summary);
          setAuditLogs(cached.data.auditLogs);
          setCachedAt(cached.cachedAt);
        }
        setError(null);
      } else {
        setError(extractErrorMessage(err, "Failed to load reports"));
      }
    } finally {
      setLoading(false);
    }
  }, [online, dateFrom, dateTo, isCommander]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const handleExport = async (
    key: string,
    endpoint:
      | "/reports/export/assets.csv"
      | "/reports/export/faults.csv"
      | "/reports/export/inventory.csv"
      | "/reports/export/maintenance.csv"
      | "/reports/export/audit.csv"
      | "/reports/export/readiness.pdf",
    filename: string
  ) => {
    setDownloading(key);
    try {
      const params: Record<string, string | undefined> = {};
      if (dateFrom) params.date_from = dateFrom;
      if (dateTo) params.date_to = dateTo;
      await reportsApi.downloadExport(endpoint, filename, params);
      pushToast({
        title: "Export Ready",
        message: `Downloaded ${filename}`,
        variant: "success",
      });
    } catch (err) {
      pushToast({
        title: "Export Failed",
        message: extractErrorMessage(err, `Failed to export ${filename}`),
        variant: "error",
      });
    } finally {
      setDownloading(null);
    }
  };

  return (
    <div className="space-y-6">
      <OfflineBanner
        online={online}
        cachedAt={cachedAt}
        hasCachedData={Boolean(summary)}
        moduleName="Reports & Exports"
      />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-[#E7EBDD]">
            Reports, Exports & Audit Trail
          </h1>
          <p className="text-sm text-[#A7B09F]">
            Live PostgreSQL-computed fleet readiness reports, CSV/PDF exports, and SHA-256 audit verification.
          </p>
        </div>
        <button
          type="button"
          onClick={loadReports}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-lg border border-[#344238] bg-[#202C24] px-3.5 py-2 text-sm text-[#E7EBDD] hover:bg-white/10 disabled:opacity-60"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {/* Date Range Filters */}
      <div className="flex flex-wrap items-end gap-3 rounded-lg border border-[#344238] bg-[#202C24] p-4">
        <div>
          <label
            htmlFor="report-date-from"
            className="mb-1 block text-xs uppercase tracking-wider text-[#A7B09F]"
          >
            From Date
          </label>
          <input
            id="report-date-from"
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="rounded-lg border border-[#344238] bg-[#101713] px-3 py-1.5 text-sm text-[#E7EBDD]"
          />
        </div>
        <div>
          <label
            htmlFor="report-date-to"
            className="mb-1 block text-xs uppercase tracking-wider text-[#A7B09F]"
          >
            To Date
          </label>
          <input
            id="report-date-to"
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="rounded-lg border border-[#344238] bg-[#101713] px-3 py-1.5 text-sm text-[#E7EBDD]"
          />
        </div>
        {(dateFrom || dateTo) && (
          <button
            type="button"
            onClick={() => {
              setDateFrom("");
              setDateTo("");
            }}
            className="rounded-lg border border-[#344238] px-3 py-1.5 text-xs text-[#A7B09F] hover:text-[#E7EBDD]"
          >
            Clear Dates
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-lg border border-[#C65B50]/40 bg-[#C65B50]/10 p-4 text-sm text-[#C65B50]">
          {error}
        </div>
      )}

      {/* Summary KPIs */}
      {summary && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-lg border border-[#344238] bg-[#202C24] p-4">
            <p className="text-xs uppercase tracking-wider text-[#A7B09F]">
              Readiness Score
            </p>
            <p className="mt-1 text-2xl font-bold text-[#E7EBDD]">
              {summary.readiness.readiness_score}/100{" "}
              <span className="text-sm font-semibold text-[#79845A]">
                {summary.readiness.readiness_status}
              </span>
            </p>
            <p className="mt-1 text-xs text-[#A7B09F]">
              {summary.assets.operational} / {summary.assets.total} operational
            </p>
          </div>
          <div className="rounded-lg border border-[#344238] bg-[#202C24] p-4">
            <p className="text-xs uppercase tracking-wider text-[#A7B09F]">
              Faults (Filtered)
            </p>
            <p className="mt-1 text-2xl font-bold text-[#E7EBDD]">
              {summary.faults.total}
            </p>
            <p className="mt-1 text-xs text-[#A7B09F]">
              Open: {summary.faults.open} · Critical: {summary.faults.by_severity.critical}
            </p>
          </div>
          <div className="rounded-lg border border-[#344238] bg-[#202C24] p-4">
            <p className="text-xs uppercase tracking-wider text-[#A7B09F]">
              Maintenance Ops
            </p>
            <p className="mt-1 text-2xl font-bold text-[#E7EBDD]">
              {summary.maintenance.total}
            </p>
            <p className="mt-1 text-xs text-[#A7B09F]">
              In Progress: {summary.maintenance.in_progress} · Done: {summary.maintenance.completed}
            </p>
          </div>
          <div className="rounded-lg border border-[#344238] bg-[#202C24] p-4">
            <p className="text-xs uppercase tracking-wider text-[#A7B09F]">
              Inventory Alerts
            </p>
            <p className="mt-1 text-2xl font-bold text-[#E7EBDD]">
              {summary.inventory.low_stock_count + summary.inventory.out_of_stock_count}
            </p>
            <p className="mt-1 text-xs text-[#A7B09F]">
              Low: {summary.inventory.low_stock_count} · Out: {summary.inventory.out_of_stock_count}
            </p>
          </div>
        </div>
      )}

      {/* Exports Grid */}
      <div className="rounded-lg border border-[#344238] bg-[#202C24] p-5">
        <h2 className="mb-3 text-base font-semibold text-[#E7EBDD]">
          Export Operational Reports
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <button
            type="button"
            disabled={downloading !== null}
            onClick={() =>
              handleExport("pdf", "/reports/export/readiness.pdf", "sainik-readiness-report.pdf")
            }
            className="flex items-center justify-between rounded-lg border border-[#79845A]/40 bg-[#79845A]/10 px-4 py-3 text-left text-sm font-medium text-[#79845A] hover:bg-[#79845A]/20 disabled:opacity-50"
          >
            <span className="flex items-center gap-2">
              <FileText className="h-4 w-4" />
              Readiness Summary (PDF)
            </span>
            <Download className="h-4 w-4" />
          </button>

          <button
            type="button"
            disabled={downloading !== null}
            onClick={() =>
              handleExport("assets", "/reports/export/assets.csv", "sainik-assets-report.csv")
            }
            className="flex items-center justify-between rounded-lg border border-[#344238] bg-[#101713] px-4 py-3 text-left text-sm text-[#E7EBDD] hover:bg-white/5 disabled:opacity-50"
          >
            <span className="flex items-center gap-2">
              <FileSpreadsheet className="h-4 w-4 text-[#526B45]" />
              Fleet Assets (CSV)
            </span>
            <Download className="h-4 w-4 text-[#A7B09F]" />
          </button>

          <button
            type="button"
            disabled={downloading !== null}
            onClick={() =>
              handleExport("faults", "/reports/export/faults.csv", "sainik-faults-report.csv")
            }
            className="flex items-center justify-between rounded-lg border border-[#344238] bg-[#101713] px-4 py-3 text-left text-sm text-[#E7EBDD] hover:bg-white/5 disabled:opacity-50"
          >
            <span className="flex items-center gap-2">
              <FileSpreadsheet className="h-4 w-4 text-[#D5A441]" />
              Fault Reports (CSV)
            </span>
            <Download className="h-4 w-4 text-[#A7B09F]" />
          </button>

          <button
            type="button"
            disabled={downloading !== null}
            onClick={() =>
              handleExport("inventory", "/reports/export/inventory.csv", "sainik-inventory-report.csv")
            }
            className="flex items-center justify-between rounded-lg border border-[#344238] bg-[#101713] px-4 py-3 text-left text-sm text-[#E7EBDD] hover:bg-white/5 disabled:opacity-50"
          >
            <span className="flex items-center gap-2">
              <FileSpreadsheet className="h-4 w-4 text-[#79845A]" />
              Spare Parts Inventory (CSV)
            </span>
            <Download className="h-4 w-4 text-[#A7B09F]" />
          </button>

          <button
            type="button"
            disabled={downloading !== null}
            onClick={() =>
              handleExport(
                "maintenance",
                "/reports/export/maintenance.csv",
                "sainik-maintenance-report.csv"
              )
            }
            className="flex items-center justify-between rounded-lg border border-[#344238] bg-[#101713] px-4 py-3 text-left text-sm text-[#E7EBDD] hover:bg-white/5 disabled:opacity-50"
          >
            <span className="flex items-center gap-2">
              <FileSpreadsheet className="h-4 w-4 text-sky-400" />
              Maintenance Ops (CSV)
            </span>
            <Download className="h-4 w-4 text-[#A7B09F]" />
          </button>

          {isCommander && (
            <button
              type="button"
              disabled={downloading !== null}
              onClick={() =>
                handleExport("audit", "/reports/export/audit.csv", "sainik-audit-logs.csv")
              }
              className="flex items-center justify-between rounded-lg border border-[#344238] bg-[#101713] px-4 py-3 text-left text-sm text-[#E7EBDD] hover:bg-white/5 disabled:opacity-50"
            >
              <span className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-[#526B45]" />
                Audit Hash Chain (CSV)
              </span>
              <Download className="h-4 w-4 text-[#A7B09F]" />
            </button>
          )}
        </div>
      </div>

      {/* Audit Trail */}
      <div className="rounded-lg border border-[#344238] bg-[#202C24] p-5">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-[#526B45]" />
            <h2 className="text-base font-semibold text-[#E7EBDD]">
              Tamper-Evident Audit Chain
            </h2>
          </div>
          {summary?.audit && !summary.audit.restricted && (
            <span className="rounded-full border border-[#526B45]/40 bg-[#526B45]/15 px-2.5 py-0.5 text-xs font-medium text-[#526B45]">
              {summary.audit.valid ? "VERIFIED" : "BROKEN"} · {summary.audit.total_entries ?? 0} entries
            </span>
          )}
        </div>

        {!isCommander ? (
          <div className="flex items-center gap-2 rounded-lg border border-[#344238] bg-[#101713] p-4 text-sm text-[#A7B09F]">
            <Lock className="h-4 w-4 text-[#79845A]" />
            Detailed audit logs are restricted to Commander role.
          </div>
        ) : auditLogs.length === 0 ? (
          <p className="text-sm text-[#A7B09F]">No audit entries recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#344238] text-[#A7B09F]">
                  <th className="py-2 pr-3">ID</th>
                  <th className="py-2 pr-3">Action</th>
                  <th className="py-2 pr-3">Entity</th>
                  <th className="py-2 pr-3">Actor</th>
                  <th className="py-2 pr-3">Entry Hash</th>
                  <th className="py-2">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {auditLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="py-2 pr-3 font-mono text-[#A7B09F]">#{log.id}</td>
                    <td className="py-2 pr-3 font-medium text-[#E7EBDD]">{log.action}</td>
                    <td className="py-2 pr-3 text-[#A7B09F]">
                      {log.entity_type} #{log.entity_id}
                    </td>
                    <td className="py-2 pr-3 text-[#E7EBDD]">{log.actor_name}</td>
                    <td className="py-2 pr-3 font-mono text-[#A7B09F]">
                      {log.entry_hash.slice(0, 12)}…
                    </td>
                    <td className="py-2 text-[#A7B09F]">
                      {log.created_at ? new Date(log.created_at).toLocaleString() : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
