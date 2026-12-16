import React, { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, ClipboardCheck, ShieldAlert } from "lucide-react";
import {
  extractErrorMessage,
  intelligenceApi,
  type ResourcePlanResult,
} from "../api/client";
import { OfflineBanner } from "../components/OfflineBanner";
import { useAuth } from "../context/AuthContext";
import { useNotifications } from "../context/NotificationContext";

const ASSET_TYPES = [
  "Armored Carrier",
  "Recon Drone",
  "Logistics Truck",
  "Command Jeep",
  "Artillery Tractor",
  "Signal Relay",
];

export const ReadinessPlannerPage: React.FC = () => {
  const { user } = useAuth();
  const { online = true, pushToast } = useNotifications();
  const isCommander = user?.role === "commander";

  const [title, setTitle] = useState("7-Day Sector Readiness Advisory");
  const [durationDays, setDurationDays] = useState(7);
  const [counts, setCounts] = useState<Record<string, number>>({
    "Armored Carrier": 2,
    "Recon Drone": 1,
    "Logistics Truck": 2,
    "Command Jeep": 1,
    "Artillery Tractor": 0,
    "Signal Relay": 0,
  });

  const [submitting, setSubmitting] = useState(false);
  const [plan, setPlan] = useState<ResourcePlanResult | null>(null);
  const [history, setHistory] = useState<ResourcePlanResult[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isCommander) return;
    intelligenceApi
      .listReadinessPlans(10)
      .then(setHistory)
      .catch(() => {});
  }, [isCommander]);

  if (!isCommander) {
    return (
      <div className="rounded-lg border border-[#D5A441]/40 bg-[#D5A441]/10 p-6 text-sm text-[#D5A441]">
        Commander authorization required to access the Advisory Resource Readiness Planner.
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const filteredReqs: Record<string, number> = {};
      for (const [k, v] of Object.entries(counts)) {
        if (v > 0) filteredReqs[k] = v;
      }
      const res = await intelligenceApi.createReadinessPlan({
        title: title.trim() || "Advisory Readiness Plan",
        requirements: filteredReqs,
        duration_days: durationDays,
      });
      setPlan(res);
      setHistory((prev) => [res, ...prev.slice(0, 9)]);
      pushToast({
        title: `Advisory Verdict: ${res.verdict}`,
        message: `Readiness Score ${Math.round(res.readiness_score * 100)}%`,
        variant: res.verdict === "GO" ? "success" : res.verdict === "CAUTION" ? "warning" : "error",
      });
    } catch (err) {
      setError(extractErrorMessage(err, "Unable to compute readiness plan"));
    } finally {
      setSubmitting(false);
    }
  };

  const verdictStyle =
    plan?.verdict === "GO"
      ? "border-[#526B45] bg-[#526B45]/25 text-[#E7EBDD]"
      : plan?.verdict === "CAUTION"
      ? "border-[#D5A441] bg-[#D5A441]/20 text-[#D5A441]"
      : "border-[#C65B50] bg-[#C65B50]/20 text-[#C65B50]";

  return (
    <div className="space-y-6">
      <OfflineBanner
        online={online}
        hasCachedData={history.length > 0}
        moduleName="Readiness Planner"
      />
      <div>
        <h1 className="text-2xl font-semibold text-[#E7EBDD]">
          Resource Readiness Planner (Advisory Only)
        </h1>
        <p className="text-sm text-[#A7B09F]">
          Non-tactical fleet availability, maintenance, spare-parts, and synthetic risk check. Does not perform tactical routing or execution.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-lg border border-[#344238] bg-[#202C24] p-5"
        >
          <h2 className="text-sm font-semibold uppercase tracking-wider text-[#79845A]">
            Resource Requirements
          </h2>
          <div>
            <label className="mb-1 block text-xs text-[#A7B09F]">Plan Title</label>
            <input
              type="text"
              required
              minLength={3}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded border border-[#344238] bg-[#101713] px-3 py-1.5 text-sm text-[#E7EBDD]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#A7B09F]">Duration (Days)</label>
            <input
              type="number"
              min={1}
              max={90}
              value={durationDays}
              onChange={(e) => setDurationDays(Number(e.target.value))}
              className="w-full rounded border border-[#344238] bg-[#101713] px-3 py-1.5 text-sm text-[#E7EBDD]"
            />
          </div>

          <div className="space-y-2 border-t border-[#344238] pt-3">
            <p className="text-xs font-medium text-[#A7B09F]">Required Assets by Type</p>
            {ASSET_TYPES.map((t) => (
              <div key={t} className="flex items-center justify-between gap-2 text-xs">
                <span className="text-[#E7EBDD]">{t}</span>
                <input
                  type="number"
                  min={0}
                  max={20}
                  aria-label={`${t} count`}
                  value={counts[t] ?? 0}
                  onChange={(e) =>
                    setCounts((prev) => ({
                      ...prev,
                      [t]: Math.max(0, Number(e.target.value)),
                    }))
                  }
                  className="w-16 rounded border border-[#344238] bg-[#101713] px-2 py-1 text-right font-mono text-[#E7EBDD]"
                />
              </div>
            ))}
          </div>

          {error && (
            <div className="rounded border border-[#C65B50]/40 bg-[#C65B50]/10 p-2.5 text-xs text-[#C65B50]">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex w-full items-center justify-center gap-2 rounded bg-[#526B45] px-4 py-2 text-sm font-semibold text-[#E7EBDD] hover:bg-[#526B45]/90 disabled:opacity-60"
          >
            <ClipboardCheck className="h-4 w-4" />
            {submitting ? "Evaluating..." : "Evaluate Advisory Readiness"}
          </button>
        </form>

        <div className="space-y-4 lg:col-span-2">
          {plan ? (
            <div className="space-y-4 rounded-lg border border-[#344238] bg-[#202C24] p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="text-[11px] uppercase tracking-wider text-[#A7B09F]">
                    Advisory Readiness Verdict (Synthetic/Demo)
                  </span>
                  <h2 className="text-lg font-semibold text-[#E7EBDD]">{plan.title}</h2>
                </div>
                <div className={`rounded border px-4 py-2 text-center ${verdictStyle}`}>
                  <p className="text-xl font-bold tracking-wider">{plan.verdict}</p>
                  <p className="font-mono text-xs">
                    Score: {(plan.readiness_score * 100).toFixed(1)}%
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 text-xs">
                <div className="rounded border border-[#344238] bg-[#101713]/70 p-3">
                  <p className="text-[#A7B09F]">Fulfilled</p>
                  <p className="mt-1 font-mono text-base font-bold text-[#E7EBDD]">
                    {plan.total_fulfilled} / {plan.total_requested}
                  </p>
                </div>
                <div className="rounded border border-[#344238] bg-[#101713]/70 p-3">
                  <p className="text-[#A7B09F]">High-Risk Selected</p>
                  <p className="mt-1 font-mono text-base font-bold text-[#D5A441]">
                    {plan.risky_assets.length}
                  </p>
                </div>
                <div className="rounded border border-[#344238] bg-[#101713]/70 p-3">
                  <p className="text-[#A7B09F]">Out-of-Stock Spares</p>
                  <p className="mt-1 font-mono text-base font-bold text-[#C65B50]">
                    {plan.parts_summary.out_of_stock_count}
                  </p>
                </div>
              </div>

              <div>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#79845A]">
                  Recommended Advisory Actions
                </h3>
                <ul className="space-y-1.5 text-xs text-[#E7EBDD]">
                  {plan.recommended_actions.map((act, i) => (
                    <li
                      key={i}
                      className="flex items-start gap-2 rounded border border-[#344238] bg-[#101713]/60 px-3 py-2"
                    >
                      {plan.verdict === "GO" ? (
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#526B45]" />
                      ) : plan.verdict === "CAUTION" ? (
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#D5A441]" />
                      ) : (
                        <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#C65B50]" />
                      )}
                      <span>{act}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#79845A]">
                  Selected Low-Risk Assets ({plan.selected_assets.length})
                </h3>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {plan.selected_assets.map((a) => (
                    <div
                      key={a.asset_id}
                      className="flex items-center justify-between rounded border border-[#344238] bg-[#101713]/60 px-3 py-2 text-xs"
                    >
                      <div>
                        <span className="font-mono font-semibold text-[#79845A]">
                          {a.code}
                        </span>{" "}
                        <span className="text-[#E7EBDD]">{a.name}</span>
                        <p className="text-[10px] text-[#A7B09F]">
                          {a.asset_type} · {a.unit_name}
                        </p>
                      </div>
                      <span className="font-mono text-[11px] text-[#A7B09F]">
                        {a.risk_level} ({Math.round(a.risk_probability * 100)}%)
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-lg border border-[#344238] bg-[#202C24] p-8 text-center text-sm text-[#A7B09F]">
              Configure required asset counts and click <strong>Evaluate Advisory Readiness</strong> to run a non-tactical availability &amp; spare-parts check.
            </div>
          )}

          {history.length > 0 && (
            <div className="rounded-lg border border-[#344238] bg-[#202C24] p-4">
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#79845A]">
                Recent Advisory Plans
              </h3>
              <div className="space-y-1.5 text-xs">
                {history.slice(0, 5).map((h) => (
                  <div
                    key={h.id}
                    className="flex items-center justify-between rounded border border-[#344238] bg-[#101713]/60 px-3 py-1.5"
                  >
                    <span className="text-[#E7EBDD]">{h.title}</span>
                    <span className="font-mono text-[#A7B09F]">
                      {h.verdict} · {(h.readiness_score * 100).toFixed(0)}%
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
