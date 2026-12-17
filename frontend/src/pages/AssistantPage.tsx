import React, { useEffect, useState } from "react";
import { Bot, BookOpen, Calculator, Send } from "lucide-react";
import { assetsApi, extractErrorMessage, intelligenceApi } from "../api/client";
import { OfflineBanner } from "../components/OfflineBanner";
import { useNotifications } from "../context/NotificationContext";
import type { Asset } from "../types";

function renderFormattedAnswer(text: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) =>
    part.startsWith("**") && part.endsWith("**") && part.length > 4 ? (
      <strong key={idx} className="font-semibold text-[#E7EBDD]">
        {part.slice(2, -2)}
      </strong>
    ) : (
      <React.Fragment key={idx}>{part}</React.Fragment>
    )
  );
}

export const AssistantPage: React.FC = () => {
  const { online = true } = useNotifications();
  const [question, setQuestion] = useState("");
  const [asking, setAsking] = useState(false);
  const [answer, setAnswer] = useState<{
    supported: boolean;
    answer: string;
    citations: Array<{ source: string; title: string; excerpt: string; score: number }>;
    mode: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  // What-If Readiness Simulation (read-only, zero DB mutation)
  const [assets, setAssets] = useState<Asset[]>([]);
  const [selectedUnavailable, setSelectedUnavailable] = useState<number[]>([]);
  const [simResult, setSimResult] = useState<{
    before: { operational_assets: number; readiness_score: number; readiness_status: string };
    after: { operational_assets: number; readiness_score: number; readiness_status: string };
    delta_score: number;
    mutated_database: boolean;
  } | null>(null);
  const [simulating, setSimulating] = useState(false);

  useEffect(() => {
    assetsApi.list().then(setAssets).catch(() => {});
  }, []);

  const handleAsk = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!question.trim() || asking) return;
    setAsking(true);
    setError(null);
    try {
      const res = await intelligenceApi.queryAssistant(question.trim());
      setAnswer(res);
    } catch (err) {
      setError(extractErrorMessage(err, "Assistant query failed"));
    } finally {
      setAsking(false);
    }
  };

  const toggleAsset = (id: number) => {
    setSelectedUnavailable((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSimulate = async () => {
    setSimulating(true);
    try {
      const res = await intelligenceApi.simulateWhatIf(selectedUnavailable);
      setSimResult(res);
    } finally {
      setSimulating(false);
    }
  };

  return (
    <div className="space-y-6">
      <OfflineBanner
        online={online}
        hasCachedData={false}
        moduleName="Maintenance Assistant & What-If Simulator"
      />
      <div>
        <h1 className="text-2xl font-semibold text-[#E7EBDD]">
          AI Maintenance Assistant &amp; What-If Simulator
        </h1>
        <p className="text-sm text-[#A7B09F]">
          Local Markdown RAG assistant (English / Hindi-Hinglish) and read-only What-If Readiness Simulator (Synthetic/Demo).
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* AI Maintenance Assistant */}
        <div className="space-y-4 rounded-lg border border-[#344238] bg-[#202C24] p-5">
          <div className="flex items-center gap-2">
            <Bot className="h-5 w-5 text-[#79845A]" />
            <h2 className="text-sm font-semibold uppercase tracking-wider text-[#79845A]">
              Local Manual RAG Assistant
            </h2>
          </div>

          <div className="flex flex-wrap gap-1.5 text-[11px]">
            {[
              "Engine garam hona coolant overheat",
              "Garuda battery discharge check",
              "Hydraulic steering servo lag",
              "Shakti alternator voltage",
            ].map((sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => setQuestion(sample)}
                className="rounded border border-[#344238] bg-[#101713] px-2 py-1 text-[#A7B09F] hover:text-[#E7EBDD]"
              >
                {sample}
              </button>
            ))}
          </div>

          <form onSubmit={handleAsk} className="flex gap-2">
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask maintenance procedure (English or Hinglish)..."
              aria-label="Maintenance question"
              className="flex-1 rounded border border-[#344238] bg-[#101713] px-3 py-2 text-sm text-[#E7EBDD]"
            />
            <button
              type="submit"
              disabled={asking || question.trim().length < 2}
              className="inline-flex items-center gap-1.5 rounded bg-[#526B45] px-4 py-2 text-xs font-semibold text-[#E7EBDD] disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              {asking ? "Searching..." : "Ask"}
            </button>
          </form>

          {error && (
            <div className="rounded border border-[#C65B50]/40 bg-[#C65B50]/10 p-3 text-xs text-[#C65B50]">
              {error}
            </div>
          )}

          {answer && (
            <div className="space-y-3 rounded border border-[#344238] bg-[#101713]/70 p-4 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[#79845A]">
                  {answer.supported ? "Verified Manual Guidance" : "Unsupported Query Fallback"}
                </span>
                <span className="font-mono text-[10px] text-[#A7B09F]">{answer.mode}</span>
              </div>
              <p className="whitespace-pre-wrap text-[#E7EBDD]">{renderFormattedAnswer(answer.answer)}</p>
              {answer.citations.length > 0 && (
                <div className="border-t border-[#344238] pt-2">
                  <p className="mb-1 flex items-center gap-1 font-semibold text-[#79845A]">
                    <BookOpen className="h-3.5 w-3.5" />
                    Source Citations
                  </p>
                  {answer.citations.map((c, idx) => (
                    <p key={idx} className="text-[11px] text-[#A7B09F]">
                      • <span className="font-mono text-[#E7EBDD]">{c.source}</span> ({c.title}) — score {c.score}
                    </p>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* What-If Readiness Simulator */}
        <div className="space-y-4 rounded-lg border border-[#344238] bg-[#202C24] p-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Calculator className="h-5 w-5 text-[#79845A]" />
              <h2 className="text-sm font-semibold uppercase tracking-wider text-[#79845A]">
                What-If Readiness Simulation
              </h2>
            </div>
            <span className="text-[10px] uppercase tracking-wider text-[#A7B09F]">
              Read-Only · Zero DB Mutation
            </span>
          </div>

          <p className="text-xs text-[#A7B09F]">
            Select operational assets to simulate temporary unavailability and inspect the before/after readiness impact without modifying database records.
          </p>

          <div className="max-h-52 space-y-1.5 overflow-y-auto rounded border border-[#344238] bg-[#101713]/70 p-3">
            {assets
              .filter((a) => a.status === "operational")
              .map((a) => (
                <label
                  key={a.id}
                  className="flex cursor-pointer items-center justify-between rounded px-2 py-1 text-xs hover:bg-[#202C24]"
                >
                  <span className="text-[#E7EBDD]">
                    <span className="font-mono text-[#79845A]">{a.code}</span> {a.name}
                  </span>
                  <input
                    type="checkbox"
                    checked={selectedUnavailable.includes(a.id)}
                    onChange={() => toggleAsset(a.id)}
                  />
                </label>
              ))}
          </div>

          <button
            type="button"
            disabled={simulating}
            onClick={handleSimulate}
            className="inline-flex w-full items-center justify-center gap-2 rounded bg-[#526B45] px-4 py-2 text-xs font-semibold text-[#E7EBDD] disabled:opacity-50"
          >
            {simulating ? "Simulating..." : `Simulate (${selectedUnavailable.length} unavailable)`}
          </button>

          {simResult && (
            <div className="grid grid-cols-3 gap-2 rounded border border-[#344238] bg-[#101713]/70 p-3 text-xs">
              <div>
                <p className="text-[#A7B09F]">Before</p>
                <p className="font-mono text-base font-bold text-[#E7EBDD]">
                  {simResult.before.readiness_score} ({simResult.before.readiness_status})
                </p>
              </div>
              <div>
                <p className="text-[#A7B09F]">After</p>
                <p className="font-mono text-base font-bold text-[#D5A441]">
                  {simResult.after.readiness_score} ({simResult.after.readiness_status})
                </p>
              </div>
              <div>
                <p className="text-[#A7B09F]">Delta</p>
                <p className="font-mono text-base font-bold text-[#C65B50]">
                  {simResult.delta_score}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
