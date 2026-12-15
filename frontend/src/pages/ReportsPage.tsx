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
import { useAuth } from "../context/AuthContext";
import { useNotifications } from "../context/NotificationContext";

export const ReportsPage: React.FC = () => {
  const { user } = useAuth();
  const { pushToast } = useNotifications();
  const isCommander = user?.role === "commander";

  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [summary, setSummary] = useState<ReportSummaryResponse | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params: { date_from?: string; date_to?: string } = {};
      if (dateFrom) params.date_from = dateFrom;
      if (dateTo) params.date_to = dateTo;
      const data = await reportsApi.getSummary(params);
      setSummary(data);

      if (isCommander) {
        const logs = await enterpriseApi.listAuditLogs(25, 0);
        setAuditLogs(logs);
      } else {
        setAuditLogs([]);
      }
    } catch (err) {
      setError(extractErrorMessage(err, "Failed to load reports"));
    } finally {
      setLoading(false);
    }
  }, [dateFrom, dateTo, isCommander]);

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
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-[#F5F2EB]">
            Reports, Exports & Audit Trail
          </h1>
          <p className="text-sm text-[#94A3B8]">
            Live PostgreSQL-computed fleet readiness reports, CSV/PDF exports, and SHA-256 audit verification.
          </p>
        </div>
        <button
          type="button"
          onClick={loadReports}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-[#172235] px-3.5 py-2 text-sm text-[#F5F2EB] hover:bg-white/10 disabled:opacity-60"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {/* Date Range Filters */}
      <div className="flex flex-wrap items-end gap-3 rounded-xl border border-white/10 bg-[#172235] p-4">
        <div>
          <label
            htmlFor="report-date-from"
            className="mb-1 block text-xs uppercase tracking-wider text-[#94A3B8]"
          >
            From Date
          </label>
          <input
            id="report-date-from"
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="rounded-lg border border-white/15 bg-[#0B1220] px-3 py-1.5 text-sm text-[#F5F2EB]"
          />
        </div>
        <div>
          <label
            htmlFor="report-date-to"
            className="mb-1 block text-xs uppercase tracking-wider text-[#94A3B8]"
          >
            To Date
          </label>
          <input
            id="report-date-to"
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="rounded-lg border border-white/15 bg-[#0B1220] px-3 py-1.5 text-sm text-[#F5F2EB]"
          />
        </div>
        {(dateFrom || dateTo) && (
          <button
            type="button"
            onClick={() => {
              setDateFrom("");
              setDateTo("");
            }}
            className="rounded-lg border border-white/10 px-3 py-1.5 text-xs text-[#94A3B8] hover:text-[#F5F2EB]"
          >
            Clear Dates
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/10 p-4 text-sm text-[#EF4444]">
          {error}
        </div>
      )}

      {/* Summary KPIs */}
      {summary && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-white/10 bg-[#172235] p-4">
            <p className="text-xs uppercase tracking-wider text-[#94A3B8]">
              Readiness Score
            </p>
            <p className="mt-1 text-2xl font-bold text-[#F5F2EB]">
              {summary.readiness.readiness_score}/100{" "}
              <span className="text-sm font-semibold text-[#C8A96B]">
                {summary.readiness.readiness_status}
              </span>
            </p>
            <p className="mt-1 text-xs text-[#94A3B8]">
              {summary.assets.operational} / {summary.assets.total} operational
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#172235] p-4">
            <p className="text-xs uppercase tracking-wider text-[#94A3B8]">
              Faults (Filtered)
            </p>
            <p className="mt-1 text-2xl font-bold text-[#F5F2EB]">
              {summary.faults.total}
            </p>
            <p className="mt-1 text-xs text-[#94A3B8]">
              Open: {summary.faults.open} · Critical: {summary.faults.by_severity.critical}
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#172235] p-4">
            <p className="text-xs uppercase tracking-wider text-[#94A3B8]">
              Maintenance Ops
            </p>
            <p className="mt-1 text-2xl font-bold text-[#F5F2EB]">
              {summary.maintenance.total}
            </p>
            <p className="mt-1 text-xs text-[#94A3B8]">
              In Progress: {summary.maintenance.in_progress} · Done: {summary.maintenance.completed}
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#172235] p-4">
            <p className="text-xs uppercase tracking-wider text-[#94A3B8]">
              Inventory Alerts
            </p>
            <p className="mt-1 text-2xl font-bold text-[#F5F2EB]">
              {summary.inventory.low_stock_count + summary.inventory.out_of_stock_count}
            </p>
            <p className="mt-1 text-xs text-[#94A3B8]">
              Low: {summary.inventory.low_stock_count} · Out: {summary.inventory.out_of_stock_count}
            </p>
          </div>
        </div>
      )}

      {/* Exports Grid */}
      <div className="rounded-xl border border-white/10 bg-[#172235] p-5">
        <h2 className="mb-3 text-base font-semibold text-[#F5F2EB]">
          Export Operational Reports
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <button
            type="button"
            disabled={downloading !== null}
            onClick={() =>
              handleExport("pdf", "/reports/export/readiness.pdf", "sainik-readiness-report.pdf")
            }
            className="flex items-center justify-between rounded-lg border border-[#C8A96B]/40 bg-[#C8A96B]/10 px-4 py-3 text-left text-sm font-medium text-[#C8A96B] hover:bg-[#C8A96B]/20 disabled:opacity-50"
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
            className="flex items-center justify-between rounded-lg border border-white/10 bg-[#0B1220] px-4 py-3 text-left text-sm text-[#F5F2EB] hover:bg-white/5 disabled:opacity-50"
          >
            <span className="flex items-center gap-2">
              <FileSpreadsheet className="h-4 w-4 text-[#22C55E]" />
              Fleet Assets (CSV)
            </span>
            <Download className="h-4 w-4 text-[#94A3B8]" />
          </button>

          <button
            type="button"
            disabled={downloading !== null}
            onClick={() =>
              handleExport("faults", "/reports/export/faults.csv", "sainik-faults-report.csv")
            }
            className="flex items-center justify-between rounded-lg border border-white/10 bg-[#0B1220] px-4 py-3 text-left text-sm text-[#F5F2EB] hover:bg-white/5 disabled:opacity-50"
          >
            <span className="flex items-center gap-2">
              <FileSpreadsheet className="h-4 w-4 text-[#F59E0B]" />
              Fault Reports (CSV)
            </span>
            <Download className="h-4 w-4 text-[#94A3B8]" />
          </button>

          <button
            type="button"
            disabled={downloading !== null}
            onClick={() =>
              handleExport("inventory", "/reports/export/inventory.csv", "sainik-inventory-report.csv")
            }
            className="flex items-center justify-between rounded-lg border border-white/10 bg-[#0B1220] px-4 py-3 text-left text-sm text-[#F5F2EB] hover:bg-white/5 disabled:opacity-50"
          >
            <span className="flex items-center gap-2">
              <FileSpreadsheet className="h-4 w-4 text-[#C8A96B]" />
              Spare Parts Inventory (CSV)
            </span>
            <Download className="h-4 w-4 text-[#94A3B8]" />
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
            className="flex items-center justify-between rounded-lg border border-white/10 bg-[#0B1220] px-4 py-3 text-left text-sm text-[#F5F2EB] hover:bg-white/5 disabled:opacity-50"
          >
            <span className="flex items-center gap-2">
              <FileSpreadsheet className="h-4 w-4 text-sky-400" />
              Maintenance Ops (CSV)
            </span>
            <Download className="h-4 w-4 text-[#94A3B8]" />
          </button>

          {isCommander && (
            <button
              type="button"
              disabled={downloading !== null}
              onClick={() =>
                handleExport("audit", "/reports/export/audit.csv", "sainik-audit-logs.csv")
              }
              className="flex items-center justify-between rounded-lg border border-white/10 bg-[#0B1220] px-4 py-3 text-left text-sm text-[#F5F2EB] hover:bg-white/5 disabled:opacity-50"
            >
              <span className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-[#22C55E]" />
                Audit Hash Chain (CSV)
              </span>
              <Download className="h-4 w-4 text-[#94A3B8]" />
            </button>
          )}
        </div>
      </div>

      {/* Audit Trail */}
      <div className="rounded-xl border border-white/10 bg-[#172235] p-5">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-[#22C55E]" />
            <h2 className="text-base font-semibold text-[#F5F2EB]">
              Tamper-Evident Audit Chain
            </h2>
          </div>
          {summary?.audit && !summary.audit.restricted && (
            <span className="rounded-full border border-[#22C55E]/40 bg-[#22C55E]/15 px-2.5 py-0.5 text-xs font-medium text-[#22C55E]">
              {summary.audit.valid ? "VERIFIED" : "BROKEN"} · {summary.audit.total_entries ?? 0} entries
            </span>
          )}
        </div>

        {!isCommander ? (
          <div className="flex items-center gap-2 rounded-lg border border-white/10 bg-[#0B1220] p-4 text-sm text-[#94A3B8]">
            <Lock className="h-4 w-4 text-[#C8A96B]" />
            Detailed audit logs are restricted to Commander role.
          </div>
        ) : auditLogs.length === 0 ? (
          <p className="text-sm text-[#94A3B8]">No audit entries recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 text-[#94A3B8]">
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
                    <td className="py-2 pr-3 font-mono text-[#94A3B8]">#{log.id}</td>
                    <td className="py-2 pr-3 font-medium text-[#F5F2EB]">{log.action}</td>
                    <td className="py-2 pr-3 text-[#94A3B8]">
                      {log.entity_type} #{log.entity_id}
                    </td>
                    <td className="py-2 pr-3 text-[#F5F2EB]">{log.actor_name}</td>
                    <td className="py-2 pr-3 font-mono text-[#94A3B8]">
                      {log.entry_hash.slice(0, 12)}…
                    </td>
                    <td className="py-2 text-[#94A3B8]">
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
