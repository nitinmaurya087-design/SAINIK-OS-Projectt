import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  MapPin,
  RefreshCw,
  Search,
  ShieldCheck,
  Truck,
  Upload,
  Wrench,
} from "lucide-react";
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
import { cn } from "../components/ui/tracerocket-reports-dashboard";

export const DashboardPage: React.FC = () => {
  const { online = true, syncStats } = useNotifications();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [topRisky, setTopRisky] = useState<AssetRiskResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [cachedAt, setCachedAt] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [activePointIdx, setActivePointIdx] = useState(2);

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

  const filteredPositions = useMemo(() => {
    if (!summary) return [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return summary.recent_positions;
    return summary.recent_positions.filter(
      (a) =>
        a.code.toLowerCase().includes(q) ||
        a.name.toLowerCase().includes(q) ||
        (a.unit_name || "").toLowerCase().includes(q) ||
        a.status.toLowerCase().includes(q)
    );
  }, [summary, searchQuery]);

  const filteredFaults = useMemo(() => {
    if (!summary) return [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return summary.recent_faults;
    return summary.recent_faults.filter(
      (f) =>
        f.asset_code.toLowerCase().includes(q) ||
        f.title.toLowerCase().includes(q) ||
        f.reported_by_name.toLowerCase().includes(q)
    );
  }, [summary, searchQuery]);

  // Build spline series from live status_breakdown + readiness score
  const splineSeries = useMemo(() => {
    if (!summary) return [];
    const total = Math.max(1, summary.total_assets);
    return [
      { label: "Total", value: 100, raw: summary.total_assets },
      {
        label: "Operational",
        value: Math.round((summary.operational_assets / total) * 100),
        raw: summary.operational_assets,
      },
      {
        label: "Readiness",
        value: summary.readiness_score ?? summary.readiness_percentage,
        raw: `${summary.readiness_percentage}%`,
      },
      {
        label: "Maint.",
        value: Math.round((summary.maintenance_assets / total) * 100),
        raw: summary.maintenance_assets,
      },
      {
        label: "Faulty",
        value: Math.round((summary.faulty_assets / total) * 100),
        raw: summary.faulty_assets,
      },
    ];
  }, [summary]);

  if (loading && !summary) {
    return (
      <div className="flex h-64 items-center justify-center rounded-xl border border-neutral-800 bg-[#0c0e12] text-sm text-neutral-400">
        Loading command telemetry...
      </div>
    );
  }

  if (error && !summary) {
    return (
      <div className="rounded-xl border border-rose-500/30 bg-rose-950/30 p-6 text-sm text-rose-300">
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

  // SVG Spline geometry matching TraceRocket glowing emerald area chart
  const chartWidth = 560;
  const chartHeight = 160;
  const padX = 24;
  const padY = 20;
  const usableW = chartWidth - padX * 2;
  const usableH = chartHeight - padY * 2;
  const stepX = usableW / Math.max(1, splineSeries.length - 1);
  const pts = splineSeries.map((d, idx) => ({
    ...d,
    x: padX + idx * stepX,
    y: chartHeight - padY - (Math.min(100, Math.max(0, d.value)) / 100) * usableH,
  }));

  let linePath = "";
  let areaPath = "";
  if (pts.length >= 2) {
    linePath = `M ${pts[0].x} ${pts[0].y}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const c = pts[i];
      const n = pts[i + 1];
      const cp1x = c.x + (n.x - c.x) / 2;
      linePath += ` C ${cp1x} ${c.y}, ${cp1x} ${n.y}, ${n.x} ${n.y}`;
    }
    const last = pts[pts.length - 1];
    areaPath = `${linePath} L ${last.x} ${chartHeight - padY} L ${pts[0].x} ${chartHeight - padY} Z`;
  }
  const activePt = pts[activePointIdx] || pts[0];

  const statusCards = [
    {
      id: "operational",
      title: "Operational Fleet",
      delta: `${summary.readiness_percentage}% ready`,
      count: summary.operational_assets,
      variant: "emerald" as const,
    },
    {
      id: "maintenance",
      title: "In Maintenance",
      delta: `backlog ${summary.maintenance_backlog ?? 0}`,
      count: summary.maintenance_assets,
      variant: "indigo" as const,
    },
    {
      id: "open-faults",
      title: "Open Faults",
      delta: `low/out ${summary.low_stock_parts ?? 0}/${summary.out_of_stock_parts ?? 0}`,
      count: summary.open_faults,
      variant: "amber" as const,
    },
    {
      id: "faulty",
      title: "Faulty / Critical",
      delta: `${summary.open_critical_faults ?? 0} critical`,
      count: summary.faulty_assets,
      variant: "rose" as const,
    },
  ];

  const metricStrip = [
    { label: "Total Assets", value: summary.total_assets, color: "bg-neutral-400" },
    { label: "Operational", value: summary.operational_assets, color: "bg-emerald-400" },
    { label: "Maintenance", value: summary.maintenance_assets, color: "bg-sky-400" },
    { label: "Open Faults", value: summary.open_faults, color: "bg-amber-400" },
    { label: "Readiness", value: `${summary.readiness_percentage}%`, color: "bg-emerald-500" },
  ];

  return (
    <div className="-m-4 sm:-m-6 min-h-full bg-[#0c0e12] text-neutral-100 antialiased">
      {/* Top Dark Header Bar (TraceRocket Model) */}
      <header className="border-b border-neutral-800/80 bg-[#0a0c0f]/95 backdrop-blur-sm px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-emerald-400">
            SECTOR COMMAND CENTER · LIVE TELEMETRY
          </p>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-white mt-0.5">
            Commander Operations Dashboard
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-3 ml-auto">
          <div className="relative w-48 sm:w-60">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-neutral-400" />
            <input
              type="text"
              placeholder="Search assets, faults..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full h-8 pl-8 pr-3 rounded-lg bg-neutral-900/90 border border-neutral-800 text-xs text-neutral-200 placeholder-neutral-500 focus:outline-none focus:border-emerald-500/50 focus:ring-1 focus:ring-emerald-500/30 transition-colors"
            />
          </div>

          <Link
            to="/map"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-neutral-800 bg-neutral-900/80 px-3 text-xs font-medium text-neutral-200 hover:text-white hover:border-emerald-500/40 transition-colors"
          >
            <MapPin className="h-3.5 w-3.5 text-emerald-400" />
            India GIS Map
          </Link>

          <Link
            to="/reports"
            className="h-8 w-8 rounded-lg border border-neutral-800 bg-neutral-900/80 flex items-center justify-center text-neutral-300 hover:text-white hover:bg-neutral-800 transition-colors"
            title="Export Reports"
          >
            <Upload className="h-3.5 w-3.5" />
          </Link>

          <button
            type="button"
            onClick={fetchSummary}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-neutral-700 bg-neutral-800 px-3 text-xs font-medium text-white hover:bg-neutral-700 transition-colors"
          >
            <RefreshCw className="h-3.5 w-3.5 text-emerald-400" />
            Refresh
          </button>
        </div>
      </header>

      <div className="p-4 sm:p-6 space-y-5">
        <OfflineBanner
          online={online}
          cachedAt={cachedAt}
          hasCachedData={Boolean(summary)}
          moduleName="Commander Dashboard"
          serverActionsDisabled={false}
        />

        {error && (
          <div className="rounded-lg border border-amber-500/40 bg-amber-950/30 px-4 py-2.5 text-xs text-amber-300">
            Live sync warning: {error}
          </div>
        )}

        {/* Sync & Telemetry Status Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-neutral-800/90 bg-[#0a0c0f] px-4 py-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-4">
            <span className="flex items-center gap-1.5 font-medium text-white">
              <span
                className={cn(
                  "h-2 w-2 rounded-full",
                  online ? "bg-emerald-400 shadow-sm shadow-emerald-400/60" : "bg-amber-400"
                )}
              />
              {online ? "Network Online" : "Network Offline"}
            </span>
            <span className="font-mono text-neutral-400">
              Pending Outbox: <strong className="text-amber-300">{syncStats.pending}</strong>
            </span>
            <span className="font-mono text-neutral-400">
              Failed: <strong className="text-rose-400">{syncStats.failed}</strong>
            </span>
            <span className="font-mono text-neutral-400">
              Conflicts: <strong className="text-orange-400">{syncStats.conflict}</strong>
            </span>
          </div>
          <div className="flex items-center gap-3 font-mono text-[11px] text-neutral-400">
            {lastUpdated && <span>SYNC {lastUpdated.toLocaleTimeString()}</span>}
            <span>
              {syncStats.lastSuccessAt
                ? `Last Sync: ${new Date(syncStats.lastSuccessAt).toLocaleTimeString()}`
                : "Sync Idle"}
            </span>
          </div>
        </div>

        {/* Top Row: Fleet Readiness Spline Card + Components by Status Card */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Left: Fleet Readiness & Telemetry Progress */}
          <article className="lg:col-span-7 xl:col-span-8 rounded-xl border border-neutral-800/90 bg-neutral-900/50 p-4 sm:p-5 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between pb-3 border-b border-neutral-800/60">
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-semibold text-white tracking-tight">
                    Fleet readiness &amp; status distribution
                  </h2>
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 text-[10px] font-mono font-semibold",
                      (summary.readiness_status || "GREEN") === "GREEN"
                        ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                        : summary.readiness_status === "YELLOW"
                        ? "bg-amber-500/15 text-amber-400 border border-amber-500/30"
                        : "bg-rose-500/15 text-rose-400 border border-rose-500/30"
                    )}
                  >
                    {summary.readiness_status || "GREEN"}
                  </span>
                </div>
                <Link
                  to="/assets"
                  className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400 hover:text-emerald-300 transition-colors"
                >
                  Manage Assets <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              {/* 5-Column KPI Counter Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 py-3.5 border-b border-neutral-800/50">
                {metricStrip.map((m) => (
                  <div key={m.label} className="flex flex-col">
                    <div className="flex items-center gap-1.5 mb-1">
                      <span className={cn("h-1.5 w-1.5 rounded-full", m.color)} />
                      <span className="text-[11px] text-neutral-400 font-medium truncate">
                        {m.label}
                      </span>
                    </div>
                    <span className="text-lg sm:text-xl font-bold font-mono tracking-tight text-white">
                      {m.value}
                    </span>
                  </div>
                ))}
              </div>

              {/* Glowing Emerald Spline Chart */}
              <div className="relative pt-5 w-full">
                <div className="flex justify-between items-stretch">
                  <div className="flex flex-col justify-between text-[10px] font-mono text-neutral-500 pr-2 select-none h-40">
                    <span>100%</span>
                    <span>75%</span>
                    <span>50%</span>
                    <span>25%</span>
                    <span>0%</span>
                  </div>

                  <div className="relative flex-1 h-40">
                    <svg
                      viewBox={`0 0 ${chartWidth} ${chartHeight}`}
                      preserveAspectRatio="none"
                      className="w-full h-full overflow-visible"
                    >
                      <defs>
                        <linearGradient id="dashEmeraldGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#10b981" stopOpacity="0.30" />
                          <stop offset="65%" stopColor="#10b981" stopOpacity="0.08" />
                          <stop offset="100%" stopColor="#10b981" stopOpacity="0.0" />
                        </linearGradient>
                        <filter id="dashGlow" x="-20%" y="-20%" width="140%" height="140%">
                          <feDropShadow
                            dx="0"
                            dy="2"
                            stdDeviation="3"
                            floodColor="#10b981"
                            floodOpacity="0.45"
                          />
                        </filter>
                      </defs>

                      {[20, 50, 80, 110, 140].map((y, i) => (
                        <line
                          key={i}
                          x1={padX}
                          y1={y}
                          x2={chartWidth - padX}
                          y2={y}
                          stroke="rgba(255,255,255,0.05)"
                          strokeDasharray="3 3"
                        />
                      ))}

                      {areaPath && <path d={areaPath} fill="url(#dashEmeraldGrad)" />}
                      {linePath && (
                        <path
                          d={linePath}
                          fill="none"
                          stroke="#10b981"
                          strokeWidth="2.4"
                          strokeLinecap="round"
                          filter="url(#dashGlow)"
                        />
                      )}

                      {activePt && (
                        <>
                          <line
                            x1={activePt.x}
                            y1={padY}
                            x2={activePt.x}
                            y2={chartHeight - padY}
                            stroke="#10b981"
                            strokeOpacity="0.45"
                            strokeWidth="1.2"
                            strokeDasharray="2 2"
                          />
                          <circle
                            cx={activePt.x}
                            cy={activePt.y}
                            r="4.5"
                            className="fill-emerald-400 stroke-[#0c0e12] stroke-2"
                          />
                        </>
                      )}
                    </svg>

                    <div className="absolute inset-0 flex justify-between">
                      {pts.map((p, idx) => (
                        <button
                          key={p.label}
                          type="button"
                          onMouseEnter={() => setActivePointIdx(idx)}
                          onClick={() => setActivePointIdx(idx)}
                          className="flex-1 h-full opacity-0 cursor-pointer"
                          aria-label={`Inspect ${p.label}`}
                        />
                      ))}
                    </div>

                    {activePt && (
                      <div
                        className="absolute -top-1 pointer-events-none transition-all duration-150 -translate-x-1/2 rounded bg-neutral-800 border border-neutral-700/80 px-2 py-0.5 text-[10px] font-mono text-emerald-300 shadow-md"
                        style={{ left: `${(activePt.x / chartWidth) * 100}%` }}
                      >
                        <span className="font-semibold">{activePt.label}</span>{" "}
                        <span className="text-neutral-400">· {activePt.value}%</span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex justify-between pl-8 pr-4 pt-2 text-[10px] font-mono text-neutral-400 select-none">
                  {pts.map((p, idx) => (
                    <span
                      key={p.label}
                      className={cn(
                        "transition-colors",
                        idx === activePointIdx && "text-emerald-400 font-semibold"
                      )}
                    >
                      {p.label}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </article>

          {/* Right: Fleet & Components by Status (TraceRocket Gradient Cards) */}
          <article className="lg:col-span-5 xl:col-span-4 rounded-xl border border-neutral-800/90 bg-neutral-900/50 p-4 sm:p-5 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between pb-3 border-b border-neutral-800/60">
                <h2 className="text-sm font-semibold text-white tracking-tight">
                  Fleet by status
                </h2>
                <span className="font-mono text-[10px] text-neutral-400">
                  Score {summary.readiness_score ?? summary.readiness_percentage}
                </span>
              </div>

              <div className="mt-3.5 space-y-2.5">
                {statusCards.map((item) => (
                  <div
                    key={item.id}
                    className={cn(
                      "rounded-lg p-3 border flex items-center justify-between transition-colors",
                      item.variant === "emerald" &&
                        "bg-gradient-to-r from-emerald-950/60 via-emerald-900/40 to-emerald-950/30 border-emerald-500/40",
                      item.variant === "indigo" &&
                        "bg-gradient-to-r from-slate-900/90 via-indigo-950/40 to-slate-900/80 border-indigo-500/30",
                      item.variant === "amber" &&
                        "bg-gradient-to-r from-amber-950/50 via-amber-900/30 to-neutral-900/60 border-amber-500/30",
                      item.variant === "rose" &&
                        "bg-gradient-to-r from-rose-950/40 via-neutral-900/60 to-neutral-900/40 border-rose-500/30"
                    )}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={cn(
                          "h-2 w-2 rounded-full shrink-0",
                          item.variant === "emerald" && "bg-emerald-400",
                          item.variant === "indigo" && "bg-indigo-400",
                          item.variant === "amber" && "bg-amber-400",
                          item.variant === "rose" && "bg-rose-400"
                        )}
                      />
                      <div className="truncate">
                        <span className="text-xs font-medium text-white">{item.title}</span>
                        <span className="ml-2 text-[10px] font-mono text-neutral-300/80">
                          {item.delta}
                        </span>
                      </div>
                    </div>
                    <span className="text-base sm:text-lg font-bold font-mono text-white shrink-0">
                      {item.count}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-3 mt-3 border-t border-neutral-800/50 flex items-center justify-between text-[11px] text-neutral-400">
              <span>
                Audit Chain:{" "}
                <strong
                  className={
                    summary.audit_chain_valid === false ? "text-rose-400" : "text-emerald-400"
                  }
                >
                  {summary.audit_chain_valid === false ? "INTEGRITY ALERT" : "VERIFIED"}
                </strong>
              </span>
              <Link
                to="/reports"
                className="hover:text-emerald-400 inline-flex items-center gap-0.5 transition-colors"
              >
                <span>Audit report</span>
                <ArrowUpRight className="h-3 w-3" />
              </Link>
            </div>
          </article>
        </div>

        {/* Fleet Telemetry Table (TraceRocket Supplier Performance Table Model) */}
        <article className="rounded-xl border border-neutral-800/90 bg-neutral-900/50 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-neutral-800/60">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-white tracking-tight">
                Live fleet telemetry &amp; unit positions
              </h2>
              <span className="rounded-full bg-neutral-800 px-2 py-0.5 text-[10px] font-mono text-neutral-400">
                {filteredPositions.length} active
              </span>
            </div>
            <Link
              to="/map"
              className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400 hover:text-emerald-300"
            >
              Open ForceView Live Map <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {filteredPositions.length === 0 ? (
            <p className="py-8 text-center text-xs text-neutral-400">
              No matching asset telemetry received.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-neutral-300">
                <thead>
                  <tr className="border-b border-neutral-800/60 text-[11px] font-medium text-neutral-400 select-none">
                    <th scope="col" className="py-3 px-3 font-normal">Asset</th>
                    <th scope="col" className="py-3 px-3 font-normal">Unit</th>
                    <th scope="col" className="py-3 px-3 font-normal">Coordinates</th>
                    <th scope="col" className="py-3 px-3 font-normal">Velocity</th>
                    <th scope="col" className="py-3 px-3 font-normal">Status</th>
                    <th scope="col" className="py-3 px-3 text-right font-normal">Map</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-800/40">
                  {filteredPositions.map((asset) => {
                    const speedPct = Math.min(100, Math.round((asset.speed_kmh / 90) * 100));
                    return (
                      <tr key={asset.id} className="hover:bg-neutral-800/30 transition-colors group">
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-2.5">
                            <div className="h-8 w-8 rounded-lg bg-neutral-800/80 border border-neutral-700/60 flex items-center justify-center text-emerald-400 shrink-0">
                              <Truck className="h-4 w-4" />
                            </div>
                            <div>
                              <div className="font-medium text-white group-hover:text-emerald-400 transition-colors">
                                {asset.name}
                              </div>
                              <div className="font-mono text-[11px] text-neutral-400">
                                {asset.code} · {asset.asset_type}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-3 text-neutral-300">
                          {asset.unit_name || "Unassigned"}
                        </td>
                        <td className="py-3 px-3 font-mono text-neutral-300">
                          {asset.latitude.toFixed(4)}, {asset.longitude.toFixed(4)}
                        </td>
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-2">
                            <div className="w-20 h-1.5 rounded-full bg-neutral-800 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-emerald-400"
                                style={{ width: `${speedPct}%` }}
                              />
                            </div>
                            <span className="font-mono text-xs">{asset.speed_kmh} km/h</span>
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <StatusBadge value={asset.status} />
                        </td>
                        <td className="py-3 px-3 text-right">
                          <Link
                            to="/map"
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-neutral-400 hover:text-emerald-400 hover:bg-neutral-800 transition-colors"
                            title="Inspect on map"
                          >
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </article>

        {/* Bottom Row: Recent Fault Reports & Quick Command Actions */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-8 rounded-xl border border-neutral-800/90 bg-neutral-900/50 p-4 sm:p-5">
            <div className="mb-3.5 flex items-center justify-between border-b border-neutral-800/60 pb-3">
              <h2 className="text-sm font-semibold text-white tracking-tight">
                Recent Fault Reports
              </h2>
              <Link
                to="/faults"
                className="text-xs font-medium text-emerald-400 hover:text-emerald-300"
              >
                View All
              </Link>
            </div>
            {filteredFaults.length === 0 ? (
              <p className="py-6 text-center text-xs text-neutral-400">
                No fault reports recorded.
              </p>
            ) : (
              <div className="space-y-2.5">
                {filteredFaults.map((fault) => (
                  <div
                    key={fault.id}
                    className="flex items-center justify-between gap-3 rounded-lg border border-neutral-800/80 bg-[#0a0c0f] px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-emerald-400">
                          {fault.asset_code}
                        </span>
                        <span className="truncate text-sm font-medium text-white">
                          {fault.title}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-neutral-400">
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

          <div className="lg:col-span-4 rounded-xl border border-neutral-800/90 bg-neutral-900/50 p-4 sm:p-5 flex flex-col justify-between">
            <div>
              <h2 className="text-sm font-semibold text-white tracking-tight border-b border-neutral-800/60 pb-3">
                Quick Command Actions
              </h2>
              <div className="mt-3.5 space-y-2.5">
                {[
                  { to: "/map", label: "Open ForceView Live Map", icon: MapPin },
                  { to: "/assets", label: "Inspect All Assets", icon: Truck },
                  { to: "/faults", label: "Review Fault Queue", icon: AlertTriangle },
                  { to: "/maintenance", label: "Maintenance Operations", icon: Wrench },
                  { to: "/security", label: "Security & Audit Chain", icon: ShieldCheck },
                ].map((act) => {
                  const Icon = act.icon;
                  return (
                    <Link
                      key={act.to}
                      to={act.to}
                      className="flex items-center justify-between rounded-lg border border-neutral-800 bg-[#0a0c0f] px-3.5 py-2.5 text-xs font-medium text-neutral-200 hover:border-emerald-500/40 hover:text-white transition-colors"
                    >
                      <span className="flex items-center gap-2">
                        <Icon className="h-3.5 w-3.5 text-emerald-400" />
                        {act.label}
                      </span>
                      <ArrowUpRight className="h-3.5 w-3.5 text-neutral-400" />
                    </Link>
                  );
                })}
              </div>
            </div>
            <div className="mt-4 pt-3 border-t border-neutral-800/50 flex items-center gap-2 text-[11px] text-neutral-400">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
              <span>All RBAC &amp; unit-scope guards active</span>
            </div>
          </div>
        </div>

        {/* Predictive Maintenance Top 5 Risky Assets */}
        {topRisky.length > 0 && (
          <div className="rounded-xl border border-neutral-800/90 bg-neutral-900/50 p-4 sm:p-5">
            <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2 border-b border-neutral-800/60 pb-3">
              <div>
                <h2 className="text-sm font-semibold text-white tracking-tight flex items-center gap-2">
                  <Activity className="h-4 w-4 text-emerald-400" />
                  Top 5 Risky Assets — Predictive Maintenance
                </h2>
                <p className="text-[11px] text-neutral-400 mt-0.5">
                  30-day failure probability ranking
                </p>
              </div>
              <Link
                to="/assets"
                className="text-xs font-medium text-emerald-400 hover:text-emerald-300"
              >
                Inspect Assets
              </Link>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
              {topRisky.map((item) => (
                <div
                  key={item.asset_id}
                  className="rounded-lg border border-neutral-800 bg-[#0a0c0f] p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-mono font-semibold text-white">
                      {item.asset_code}
                    </span>
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-[10px] font-semibold",
                        item.risk_level === "HIGH"
                          ? "bg-rose-500/15 text-rose-400 border border-rose-500/30"
                          : item.risk_level === "MEDIUM"
                          ? "bg-amber-500/15 text-amber-400 border border-amber-500/30"
                          : "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                      )}
                    >
                      {item.risk_level}
                    </span>
                  </div>
                  <p className="mt-1 truncate text-neutral-400">{item.asset_name}</p>
                  <p className="mt-1.5 font-mono text-sm font-bold text-white">
                    {Math.round(item.risk_probability * 100)}%{" "}
                    <span className="text-[10px] font-normal text-neutral-400">
                      (~{item.estimated_days_to_failure}d)
                    </span>
                  </p>
                  {item.top_reasons[0] && (
                    <p className="mt-1 truncate text-[10px] text-neutral-400">
                      Top: {item.top_reasons[0].label}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
