import React, { useCallback, useEffect, useState } from "react";
import { Activity, KeyRound, Lock, RefreshCw, ShieldCheck } from "lucide-react";
import { extractErrorMessage, intelligenceApi } from "../api/client";
import { OfflineBanner } from "../components/OfflineBanner";
import { useAuth } from "../context/AuthContext";
import { useNotifications } from "../context/NotificationContext";
import { getModuleCache, isOfflineOrNetworkError, setModuleCache } from "../db/pageCache";

export const SecurityPage: React.FC = () => {
  const { user } = useAuth();
  const { online = true, pushToast } = useNotifications();
  const isCommander = user?.role === "commander";

  const [overview, setOverview] = useState<Awaited<
    ReturnType<typeof intelligenceApi.getSecurityOverview>
  > | null>(null);
  const [anomalies, setAnomalies] = useState<Awaited<
    ReturnType<typeof intelligenceApi.getTelemetryAnomalies>
  > | null>(null);
  const [totpSetup, setTotpSetup] = useState<{ secret: string; otpauth_uri: string } | null>(null);
  const [totpCode, setTotpCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [cachedAt, setCachedAt] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!isCommander) return;
    if (!online) {
      const cached = await getModuleCache<{
        overview: Awaited<ReturnType<typeof intelligenceApi.getSecurityOverview>>;
        anomalies: Awaited<ReturnType<typeof intelligenceApi.getTelemetryAnomalies>>;
      }>("security");
      if (cached) {
        setOverview(cached.data.overview);
        setAnomalies(cached.data.anomalies);
        setCachedAt(cached.cachedAt);
      }
      setError(null);
      return;
    }
    try {
      const [sec, anom] = await Promise.all([
        intelligenceApi.getSecurityOverview(),
        intelligenceApi.getTelemetryAnomalies(),
      ]);
      setOverview(sec);
      setAnomalies(anom);
      setCachedAt(null);
      setError(null);
      void setModuleCache("security", { overview: sec, anomalies: anom });
    } catch (err) {
      if (isOfflineOrNetworkError(err)) {
        const cached = await getModuleCache<{
          overview: Awaited<ReturnType<typeof intelligenceApi.getSecurityOverview>>;
          anomalies: Awaited<ReturnType<typeof intelligenceApi.getTelemetryAnomalies>>;
        }>("security");
        if (cached) {
          setOverview(cached.data.overview);
          setAnomalies(cached.data.anomalies);
          setCachedAt(cached.cachedAt);
        }
        setError(null);
      } else {
        setError(extractErrorMessage(err, "Failed to load security overview"));
      }
    }
  }, [isCommander, online]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  if (!isCommander) {
    return (
      <div className="rounded-lg border border-[#D5A441]/40 bg-[#D5A441]/10 p-6 text-sm text-[#D5A441]">
        Commander authorization required to view the Security &amp; Anomaly Dashboard.
      </div>
    );
  }

  const handleScanAnomalies = async () => {
    try {
      const res = await intelligenceApi.scanTelemetryAnomalies();
      setAnomalies(res);
      await loadData();
      pushToast({
        title: "Anomaly Scan Recorded",
        message: `${res.anomaly_count} anomaly indicator(s) logged to audit chain.`,
        variant: res.anomaly_count > 0 ? "warning" : "success",
      });
    } catch (err) {
      pushToast({
        title: "Scan Failed",
        message: extractErrorMessage(err, "Unable to scan anomalies"),
        variant: "error",
      });
    }
  };

  return (
    <div className="space-y-6">
      <OfflineBanner
        online={online}
        cachedAt={cachedAt}
        hasCachedData={Boolean(overview)}
        moduleName="Security & Anomalies"
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-[#E7EBDD]">
            Security, MFA &amp; Telemetry Anomaly Dashboard
          </h1>
          <p className="text-sm text-[#A7B09F]">
            SHA-256 audit chain integrity, security headers, login events, optional TOTP MFA, and IsolationForest anomaly detection.
          </p>
        </div>
        <button
          type="button"
          onClick={loadData}
          className="inline-flex items-center gap-1.5 rounded border border-[#344238] bg-[#202C24] px-3 py-1.5 text-xs text-[#E7EBDD]"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </button>
      </div>

      {error && (
        <div className="rounded border border-[#C65B50]/40 bg-[#C65B50]/10 p-4 text-xs text-[#C65B50]">
          {error}
        </div>
      )}

      {overview && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="rounded-lg border border-[#344238] bg-[#202C24] p-4 text-xs">
            <div className="flex items-center gap-2 text-[#79845A]">
              <ShieldCheck className="h-4 w-4" />
              <span className="font-semibold uppercase">Audit Chain &amp; Headers</span>
            </div>
            <p className="mt-2 font-mono text-base font-bold text-[#E7EBDD]">
              {overview.audit_chain.valid ? "VERIFIED" : "BROKEN"} · {overview.audit_chain.total_entries} entries
            </p>
            <p className="mt-1 text-[#A7B09F]">
              Rate limit: {overview.login_rate_limit_per_min}/min
            </p>
            <ul className="mt-2 space-y-0.5 font-mono text-[10px] text-[#A7B09F]">
              {overview.security_headers.map((h) => (
                <li key={h}>✓ {h}</li>
              ))}
            </ul>
          </div>

          <div className="rounded-lg border border-[#344238] bg-[#202C24] p-4 text-xs lg:col-span-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-[#79845A]">
                <KeyRound className="h-4 w-4" />
                <span className="font-semibold uppercase">Optional TOTP MFA</span>
              </div>
              <span className="font-mono text-[11px] text-[#E7EBDD]">
                Status: {overview.totp_enabled ? "ENABLED" : "DISABLED"}
              </span>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {!overview.totp_enabled ? (
                <button
                  type="button"
                  onClick={async () => setTotpSetup(await intelligenceApi.setupTotp())}
                  className="rounded bg-[#526B45] px-3 py-1.5 font-semibold text-[#E7EBDD]"
                >
                  Generate TOTP Secret
                </button>
              ) : (
                <button
                  type="button"
                  onClick={async () => {
                    await intelligenceApi.disableTotp();
                    await loadData();
                  }}
                  className="rounded bg-[#C65B50] px-3 py-1.5 font-semibold text-[#E7EBDD]"
                >
                  Disable TOTP MFA
                </button>
              )}
              {totpSetup && !overview.totp_enabled && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[11px] text-[#D5A441]">
                    Secret: {totpSetup.secret}
                  </span>
                  <input
                    type="text"
                    value={totpCode}
                    onChange={(e) => setTotpCode(e.target.value)}
                    placeholder="6-digit code"
                    className="w-28 rounded border border-[#344238] bg-[#101713] px-2 py-1 font-mono text-[#E7EBDD]"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      await intelligenceApi.enableTotp(totpCode);
                      setTotpSetup(null);
                      setTotpCode("");
                      await loadData();
                    }}
                    className="rounded border border-[#79845A] px-2.5 py-1 text-[#E7EBDD]"
                  >
                    Verify &amp; Enable
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Telemetry Anomaly Detection */}
      <div className="rounded-lg border border-[#344238] bg-[#202C24] p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-[#D5A441]" />
            <h2 className="text-sm font-semibold uppercase tracking-wider text-[#79845A]">
              Telemetry Anomaly Detection (IsolationForest + Z-Score Demo)
            </h2>
          </div>
          <button
            type="button"
            onClick={handleScanAnomalies}
            className="rounded bg-[#526B45] px-3 py-1.5 text-xs font-semibold text-[#E7EBDD]"
          >
            Run &amp; Audit Anomaly Scan
          </button>
        </div>
        {anomalies && (
          <div className="space-y-2 text-xs">
            {anomalies.anomalies.map((a) => (
              <div
                key={a.asset_id}
                className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#344238] bg-[#101713]/70 px-3 py-2"
              >
                <div>
                  <span className="font-mono font-semibold text-[#79845A]">{a.code}</span>{" "}
                  <span className="text-[#E7EBDD]">{a.name}</span>
                  <p className="text-[11px] text-[#A7B09F]">{a.reason}</p>
                </div>
                <span className="font-mono text-[11px] text-[#D5A441]">
                  {a.severity} · z={a.z_score}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Recent Login Events */}
      {overview && (
        <div className="rounded-lg border border-[#344238] bg-[#202C24] p-5">
          <div className="mb-3 flex items-center gap-2">
            <Lock className="h-4 w-4 text-[#79845A]" />
            <h2 className="text-sm font-semibold uppercase tracking-wider text-[#79845A]">
              Recent Login Events
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#344238] text-[#A7B09F]">
                  <th className="py-2 pr-3">Username</th>
                  <th className="py-2 pr-3">Outcome</th>
                  <th className="py-2 pr-3">Detail</th>
                  <th className="py-2">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {overview.login_events.map((ev) => (
                  <tr key={ev.id}>
                    <td className="py-2 pr-3 font-mono text-[#E7EBDD]">{ev.username}</td>
                    <td className="py-2 pr-3 uppercase text-[#79845A]">{ev.outcome}</td>
                    <td className="py-2 pr-3 text-[#A7B09F]">{ev.detail}</td>
                    <td className="py-2 text-[#A7B09F]">
                      {ev.created_at ? new Date(ev.created_at).toLocaleString() : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
