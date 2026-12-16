import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Truck,
  Wrench,
} from "lucide-react";
import {
  Bar,
  BarChart,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  dashboardApi,
  extractErrorMessage,
  intelligenceApi,
  POLL_INTERVAL_MS,
  type AssetRiskResult,
} from "../api/client";
import type { DashboardSummary } from "../types";
import { StatusBadge } from "../components/StatusBadge";
import { OfflineBanner } from "../components/OfflineBanner";
import { useNotifications } from "../context/NotificationContext";
import { getModuleCache, isOfflineOrNetworkError, setModuleCache } from "../db/pageCache";

const STATUS_COLORS: Record<string, string> = {
  operational: "#526B45",
  faulty: "#C65B50",
  maintenance: "#D5A441",
};

export const DashboardPage: React.FC = () => {
  const { online = true, syncStats } = useNotifications();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [topRisky, setTopRisky] = useState<AssetRiskResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [cachedAt, setCachedAt] = useState<string | null>(null);

  const fetchSummary = useCallback(async () => {
    if (!online) {
      const cached = await getModuleCache<DashboardSummary>("dashboard");
      if (cached) {
        setSummary(cached.data);
        setCachedAt(cached.cachedAt);
        setError(null);
      } else {
        setError(null);
      }
      setLoading(false);
      return;
    }
    try {
      const data = await dashboardApi.getSummary();
      setSummary(data);
      setError(null);
      setCachedAt(null);
      setLastUpdated(new Date());
      void setModuleCache("dashboard", data);
      intelligenceApi
        .getTopRiskyAssets(5)
        .then(setTopRisky)
        .catch(() => {});
    } catch (err) {
      if (isOfflineOrNetworkError(err)) {
        const cached = await getModuleCache<DashboardSummary>("dashboard");
        if (cached) {
          setSummary(cached.data);
          setCachedAt(cached.cachedAt);
          setError(null);
          return;
        }
        setError(null);
      } else {
        setError(extractErrorMessage(err, "Unable to load dashboard telemetry"));
      }
    } finally {
      setLoading(false);
    }
  }, [online]);

  useEffect(() => {
    fetchSummary();
    const timer = window.setInterval(fetchSummary, Math.max(POLL_INTERVAL_MS, 3000));
    return () => window.clearInterval(timer);
  }, [fetchSummary]);

  if (loading && !summary) {
    return (
      <div className="flex h-64 items-center justify-center text-sm text-[#A7B09F]">
        Loading command telemetry...
      </div>
    );
  }

  if (error && !summary) {
    return (
      <div className="rounded-lg border border-[#C65B50]/40 bg-[#C65B50]/10 p-6 text-sm text-[#C65B50]">
        {error}
      </div>
    );
  }

  if (!summary) {
    return (
      <OfflineBanner
        online={online}
        cachedAt={cachedAt}
        hasCachedData={false}
        moduleName="Commander Dashboard"
        serverActionsDisabled={false}
      />
    );
  }

  const kpis = [
    {
      label: "Total Assets",
      value: summary.total_assets,
      icon: Truck,
      accent: "text-[#79845A]",
    },
    {
      label: "Operational",
      value: summary.operational_assets,
      icon: CheckCircle2,
      accent: "text-[#526B45]",
    },
    {
      label: "Faulty Assets",
      value: summary.faulty_assets,
      icon: AlertTriangle,
      accent: "text-[#C65B50]",
    },
    {
      label: "Maintenance",
      value: summary.maintenance_assets,
      icon: Wrench,
      accent: "text-[#D5A441]",
    },
    {
      label: "Open Faults",
      value: summary.open_faults,
      icon: Activity,
      accent: "text-[#C65B50]",
    },
    {
      label: "Fleet Readiness",
      value: `${summary.readiness_percentage}%`,
      icon: ShieldCheck,
      accent: "text-[#526B45]",
    },
  ];

  const chartData = summary.status_breakdown.map((item) => ({
    name: item.status.charAt(0).toUpperCase() + item.status.slice(1),
    status: item.status,
    count: item.count,
  }));

  return (
    <div className="space-y-6">
      <OfflineBanner
        online={online}
        cachedAt={cachedAt}
        hasCachedData={Boolean(summary)}
        moduleName="Commander Dashboard"
        serverActionsDisabled={false}
      />
      <div className="flex flex-col gap-3 border-b border-[#232B26] pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono-tech text-[10px] uppercase tracking-[0.2em] text-[#79845A]">
            SECTOR COMMAND CENTER · LIVE TELEMETRY
          </p>
          <h1 className="font-display mt-1 text-2xl font-bold tracking-tight text-[#E7EBDD] sm:text-3xl">
            Commander Operations Dashboard
          </h1>
          <p className="mt-0.5 text-xs text-[#A7B09F]">
            Live fleet readiness, fault telemetry, and sector deployment overview
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/map"
            className="inline-flex items-center gap-1.5 border border-[#79845A]/50 bg-[#151B17] px-3 py-1.5 font-mono-tech text-[11px] uppercase tracking-wider text-[#E7EBDD] hover:border-[#79845A]"
          >
            <MapPin className="h-3.5 w-3.5 text-[#79845A]" />
            India GIS Map
          </Link>
          {lastUpdated && (
            <span className="font-mono-tech text-[11px] text-[#A7B09F]">
              SYNC {lastUpdated.toLocaleTimeString()}
            </span>
          )}
          <button
            type="button"
            onClick={fetchSummary}
            className="inline-flex items-center gap-1.5 border border-[#2B352E] bg-[#131815] px-3 py-1.5 font-mono-tech text-[11px] uppercase tracking-wider text-[#E7EBDD] hover:border-[#79845A]"
          >
            <RefreshCw className="h-3.5 w-3.5 text-[#79845A]" />
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-[#D5A441]/40 bg-[#D5A441]/10 px-4 py-2.5 text-xs text-[#D5A441]">
          Live sync warning: {error}
        </div>
      )}

      {/* Offline-First Sync Telemetry Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 border border-[#232B26] bg-[#0B0E0C] px-4 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-4">
          <span className="flex items-center gap-1.5 font-semibold text-[#E7EBDD]">
            <span
              className={`h-2 w-2 rounded-full ${
                online ? "bg-[#526B45]" : "bg-[#D5A441]"
              }`}
            />
            {online ? "Network Online" : "Network Offline"}
          </span>
          <span className="font-mono text-[#A7B09F]">
            Pending Outbox:{" "}
            <strong className="text-[#D5A441]">{syncStats.pending}</strong>
          </span>
          <span className="font-mono text-[#A7B09F]">
            Failed:{" "}
            <strong className="text-[#C65B50]">{syncStats.failed}</strong>
          </span>
          <span className="font-mono text-[#A7B09F]">
            Conflicts:{" "}
            <strong className="text-orange-400">{syncStats.conflict}</strong>
          </span>
        </div>
        <span className="font-mono text-[#A7B09F]">
          {syncStats.lastSuccessAt
            ? `Last Sync: ${new Date(syncStats.lastSuccessAt).toLocaleTimeString()}`
            : "Sync Idle"}
        </span>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-2 gap-px border border-[#232B26] bg-[#232B26] sm:grid-cols-3 xl:grid-cols-6">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.label}
              className="bg-[#0B0E0C] p-4"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono-tech text-[10px] uppercase tracking-wider text-[#A7B09F]">
                  {kpi.label}
                </span>
                <Icon className={`h-4 w-4 ${kpi.accent}`} />
              </div>
              <p className="mt-2 font-display text-2xl font-bold text-[#E7EBDD]">
                {kpi.value}
              </p>
            </div>
          );
        })}
      </div>

      {/* Demo Logistics & Readiness Indicators */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <div className="rounded-lg border border-[#344238] bg-[#202C24] p-4">
          <p className="text-xs text-[#A7B09F]">Readiness Score (0–100)</p>
          <div className="mt-1 flex items-center gap-2">
            <span className="font-mono text-xl font-bold text-[#E7EBDD]">
              {summary.readiness_score ?? summary.readiness_percentage}
            </span>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                (summary.readiness_status || "GREEN") === "GREEN"
                  ? "bg-[#526B45]/20 text-[#526B45]"
                  : summary.readiness_status === "YELLOW"
                  ? "bg-[#D5A441]/20 text-[#D5A441]"
                  : "bg-[#C65B50]/20 text-[#C65B50]"
              }`}
            >
              {summary.readiness_status || "GREEN"}
            </span>
          </div>
        </div>
        <div className="rounded-lg border border-[#344238] bg-[#202C24] p-4">
          <p className="text-xs text-[#A7B09F]">Open Critical Faults</p>
          <p className="mt-1 font-mono text-xl font-bold text-[#C65B50]">
            {summary.open_critical_faults ?? 0}
          </p>
        </div>
        <div className="rounded-lg border border-[#344238] bg-[#202C24] p-4">
          <p className="text-xs text-[#A7B09F]">Low / Out-of-Stock Parts</p>
          <p className="mt-1 font-mono text-xl font-bold text-[#D5A441]">
            {summary.low_stock_parts ?? 0} / {summary.out_of_stock_parts ?? 0}
          </p>
        </div>
        <div className="rounded-lg border border-[#344238] bg-[#202C24] p-4">
          <p className="text-xs text-[#A7B09F]">Maintenance Backlog</p>
          <p className="mt-1 font-mono text-xl font-bold text-[#79845A]">
            {summary.maintenance_backlog ?? 0}
          </p>
        </div>
        <div className="rounded-lg border border-[#344238] bg-[#202C24] p-4">
          <p className="text-xs text-[#A7B09F]">SHA-256 Audit Chain</p>
          <p
            className={`mt-1 font-mono text-sm font-bold ${
              summary.audit_chain_valid === false
                ? "text-[#C65B50]"
                : "text-[#526B45]"
            }`}
          >
            {summary.audit_chain_valid === false ? "INTEGRITY ALERT" : "VERIFIED"}
          </p>
          <p className="mt-0.5 truncate text-[10px] text-[#A7B09F]">
            {summary.readiness_formula || "Demo metric"}
          </p>
        </div>
      </div>

      {/* Quick Navigation + Status Chart */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-lg border border-[#344238] bg-[#202C24] p-5 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-[#79845A]">
              Asset Status Distribution
            </h2>
            <Link
              to="/assets"
              className="inline-flex items-center gap-1 text-xs font-medium text-[#79845A] hover:underline"
            >
              Manage Assets <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} barSize={44}>
                <XAxis
                  dataKey="name"
                  stroke="#A7B09F"
                  fontSize={12}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  stroke="#A7B09F"
                  fontSize={12}
                  allowDecimals={false}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip
                  cursor={{ fill: "rgba(255,255,255,0.04)" }}
                  contentStyle={{
                    backgroundColor: "#101713",
                    border: "1px solid rgba(255,255,255,0.12)",
                    borderRadius: "8px",
                    color: "#E7EBDD",
                    fontSize: "12px",
                  }}
                />
                <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                  {chartData.map((entry) => (
                    <Cell
                      key={entry.status}
                      fill={STATUS_COLORS[entry.status] || "#79845A"}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="flex flex-col justify-between rounded-lg border border-[#344238] bg-[#202C24] p-5">
          <div>
            <h2 className="text-sm font-semibold uppercase tracking-wider text-[#79845A]">
              Quick Command Actions
            </h2>
            <p className="mt-1 text-xs text-[#A7B09F]">
              Jump directly to live sector map, fleet registry, or fault queue.
            </p>
            <div className="mt-4 space-y-2.5">
              <Link
                to="/map"
                className="flex items-center justify-between rounded-lg border border-[#344238] bg-[#101713]/70 px-4 py-3 text-sm font-medium text-[#E7EBDD] hover:border-[#79845A]/40"
              >
                <span>Open ForceView Live Map</span>
                <ArrowRight className="h-4 w-4 text-[#79845A]" />
              </Link>
              <Link
                to="/assets"
                className="flex items-center justify-between rounded-lg border border-[#344238] bg-[#101713]/70 px-4 py-3 text-sm font-medium text-[#E7EBDD] hover:border-[#79845A]/40"
              >
                <span>Inspect All Assets</span>
                <ArrowRight className="h-4 w-4 text-[#79845A]" />
              </Link>
              <Link
                to="/faults"
                className="flex items-center justify-between rounded-lg border border-[#344238] bg-[#101713]/70 px-4 py-3 text-sm font-medium text-[#E7EBDD] hover:border-[#79845A]/40"
              >
                <span>Review Fault Queue</span>
                <ArrowRight className="h-4 w-4 text-[#79845A]" />
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* Recent Faults & Recent Positions */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-lg border border-[#344238] bg-[#202C24] p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-[#79845A]">
              Recent Fault Reports
            </h2>
            <Link
              to="/faults"
              className="text-xs font-medium text-[#79845A] hover:underline"
            >
              View All
            </Link>
          </div>
          {summary.recent_faults.length === 0 ? (
            <p className="py-6 text-center text-sm text-[#A7B09F]">
              No fault reports recorded.
            </p>
          ) : (
            <div className="space-y-2.5">
              {summary.recent_faults.map((fault) => (
                <div
                  key={fault.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-white/5 bg-[#101713]/60 px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-[#79845A]">
                        {fault.asset_code}
                      </span>
                      <span className="truncate text-sm font-medium text-[#E7EBDD]">
                        {fault.title}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-[#A7B09F]">
                      {fault.reported_by_name} •{" "}
                      {new Date(fault.created_at).toLocaleString()}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <StatusBadge value={fault.severity} />
                    <StatusBadge value={fault.status} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-lg border border-[#344238] bg-[#202C24] p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-[#79845A]">
              Recent Position Updates
            </h2>
            <Link
              to="/map"
              className="text-xs font-medium text-[#79845A] hover:underline"
            >
              Live Map
            </Link>
          </div>
          {summary.recent_positions.length === 0 ? (
            <p className="py-6 text-center text-sm text-[#A7B09F]">
              No telemetry received yet.
            </p>
          ) : (
            <div className="space-y-2.5">
              {summary.recent_positions.map((asset) => (
                <div
                  key={asset.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-white/5 bg-[#101713]/60 px-3.5 py-2.5"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <MapPin className="h-4 w-4 shrink-0 text-[#79845A]" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-[#E7EBDD]">
                        <span className="font-mono text-xs text-[#79845A]">
                          {asset.code}
                        </span>{" "}
                        {asset.name}
                      </p>
                      <p className="font-mono text-xs text-[#A7B09F]">
                        {asset.latitude.toFixed(4)}, {asset.longitude.toFixed(4)} •{" "}
                        {asset.speed_kmh} km/h
                      </p>
                    </div>
                  </div>
                  <StatusBadge value={asset.status} />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Predictive Maintenance Top 5 Risky Assets (Synthetic/Demo) */}
      {topRisky.length > 0 && (
        <div className="rounded-lg border border-[#344238] bg-[#202C24] p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold uppercase tracking-wider text-[#79845A]">
                Top 5 Risky Assets — Predictive Maintenance
              </h2>
              <p className="text-[11px] text-[#A7B09F]">
                Synthetic/Demo RandomForest 30-day failure probability (educational prototype)
              </p>
            </div>
            <Link
              to="/assets"
              className="text-xs font-medium text-[#79845A] hover:underline"
            >
              Inspect Assets
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
            {topRisky.map((item) => (
              <div
                key={item.asset_id}
                className="rounded border border-[#344238] bg-[#101713]/70 p-3 text-xs"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-mono font-semibold text-[#E7EBDD]">
                    {item.asset_code}
                  </span>
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                      item.risk_level === "HIGH"
                        ? "bg-[#C65B50]/20 text-[#C65B50]"
                        : item.risk_level === "MEDIUM"
                        ? "bg-[#D5A441]/20 text-[#D5A441]"
                        : "bg-[#526B45]/25 text-[#E7EBDD]"
                    }`}
                  >
                    {item.risk_level}
                  </span>
                </div>
                <p className="mt-1 truncate text-[#A7B09F]">{item.asset_name}</p>
                <p className="mt-1 font-mono text-sm font-bold text-[#E7EBDD]">
                  {Math.round(item.risk_probability * 100)}%{" "}
                  <span className="text-[10px] font-normal text-[#A7B09F]">
                    (~{item.estimated_days_to_failure}d)
                  </span>
                </p>
                {item.top_reasons[0] && (
                  <p className="mt-1 truncate text-[10px] text-[#A7B09F]">
                    Top: {item.top_reasons[0].label}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
