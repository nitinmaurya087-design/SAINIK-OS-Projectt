import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Compass,
  Pause,
  Play,
  Radar,
  ShieldCheck,
  WifiOff,
} from "lucide-react";

type TaskMode = "fleet" | "geotwin" | "offline";

interface SectorConfig {
  id: string;
  label: string;
  coords: string;
  readiness: string;
  verdict: "GO" | "CAUTION";
  nodes: { id: string; name: string; x: number; y: number; status: "OPERATIONAL" | "MAINTENANCE" }[];
}

const SECTORS: SectorConfig[] = [
  {
    id: "north",
    label: "Northern Sector",
    coords: "34.15°N · 77.57°E",
    readiness: "91% Operational",
    verdict: "GO",
    nodes: [
      { id: "SNK-01", name: "Leh Forward Depot", x: 182, y: 84, status: "OPERATIONAL" },
      { id: "SNK-04", name: "Srinagar Relay", x: 148, y: 98, status: "OPERATIONAL" },
      { id: "SNK-09", name: "Chandigarh Hub", x: 174, y: 142, status: "MAINTENANCE" },
    ],
  },
  {
    id: "west",
    label: "Western Corridor",
    coords: "26.91°N · 70.90°E",
    readiness: "86% Operational",
    verdict: "GO",
    nodes: [
      { id: "SNK-02", name: "Jaisalmer Edge", x: 118, y: 178, status: "OPERATIONAL" },
      { id: "SNK-07", name: "Delhi Command", x: 188, y: 162, status: "OPERATIONAL" },
      { id: "SNK-12", name: "Pune Sustainment", x: 144, y: 262, status: "OPERATIONAL" },
    ],
  },
  {
    id: "east",
    label: "Eastern Edge",
    coords: "26.65°N · 92.79°E",
    readiness: "78% Operational",
    verdict: "CAUTION",
    nodes: [
      { id: "SNK-05", name: "Tezpur Airfield", x: 278, y: 158, status: "OPERATIONAL" },
      { id: "SNK-11", name: "Kolkata Logistics", x: 248, y: 208, status: "MAINTENANCE" },
      { id: "SNK-16", name: "Bengaluru Twin", x: 172, y: 314, status: "OPERATIONAL" },
    ],
  },
];

const MODE_DETAILS: Record<
  TaskMode,
  {
    label: string;
    icon: React.ReactNode;
    statusText: string;
    items: { name: string; meta: string; badge: string }[];
  }
> = {
  fleet: {
    label: "Field Fleet",
    icon: <Activity className="h-3.5 w-3.5" />,
    statusText: "Tracking active tactical assets, fault triage & depot maintenance...",
    items: [
      { name: "SNK-01 · Tactical Recon", meta: "QR Verified · Readiness 94%", badge: "ONLINE" },
      { name: "SNK-07 · Command Relay", meta: "Zero open critical faults", badge: "READY" },
      { name: "SNK-11 · Heavy Carrier", meta: "Depot work order active", badge: "MAINT" },
    ],
  },
  geotwin: {
    label: "GeoTwin 3D",
    icon: <Compass className="h-3.5 w-3.5" />,
    statusText: "Rendering MapLibre 2D, Terrarium DEM & CesiumJS orbital vectors...",
    items: [
      { name: "MapLibre India View", meta: "14 State/City quick jumps", badge: "2D GIS" },
      { name: "CesiumJS Orbital Globe", meta: "3D AOI & asset markers", badge: "3D GLOBE" },
      { name: "Three.js Tactical Mesh", meta: "Offline precached engine", badge: "OFFLINE 3D" },
    ],
  },
  offline: {
    label: "Offline Sync",
    icon: <WifiOff className="h-3.5 w-3.5" />,
    statusText: "IndexedDB outbox armed with FIFO batching & UUID op_id dedup...",
    items: [
      { name: "Dexie Outbox Queue", meta: "Atomic fault + photo write", badge: "LOCAL" },
      { name: "Idempotent Sync Engine", meta: "ProcessedOperation dedup", badge: "FIFO" },
      { name: "SHA-256 Audit Chain", meta: "Tamper-evident state log", badge: "VERIFIED" },
    ],
  },
};

const TIMELINE_DAYS = ["Day 01", "Day 02", "Day 03", "Day 04", "Day 05", "Day 06", "Day 07"];

export const TacticalGlobeShowcase: React.FC = () => {
  const [sectorIdx, setSectorIdx] = useState(0);
  const [mode, setMode] = useState<TaskMode>("geotwin");
  const [activeDay, setActiveDay] = useState(3);
  const [playing, setPlaying] = useState(false);
  const [showAnalysisCard, setShowAnalysisCard] = useState(true);

  const sector = SECTORS[sectorIdx];
  const modeInfo = MODE_DETAILS[mode];

  useEffect(() => {
    if (!playing) return;
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) {
      setPlaying(false);
      return;
    }
    const timer = window.setInterval(() => {
      setActiveDay((prev) => (prev + 1) % TIMELINE_DAYS.length);
    }, 1400);
    return () => window.clearInterval(timer);
  }, [playing]);

  return (
    <section className="border-b border-[#232B26] bg-[#080A09] text-[#E7EBDD]">
      <div className="mx-auto max-w-[1360px] px-5 py-20 sm:px-10">
        <div className="mb-10 flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div>
            <p className="font-mono-tech mb-2 text-xs uppercase tracking-[0.22em] text-[#79845A]">
              SECTION 02B · TACTICAL COMMAND WORKSPACE PREVIEW
            </p>
            <h2 className="font-display text-3xl font-bold leading-tight sm:text-5xl">
              From Orbital Telemetry to Field Edge
            </h2>
          </div>
          <p className="max-w-md text-sm leading-relaxed text-[#A7B09F]">
            Explore how SAINIK OS unifies sector tasking, 3D geospatial awareness, and
            multi-day readiness timelines in a single zero-clutter operational interface.
          </p>
        </div>

        {/* Workspace Shell */}
        <div className="border border-[#232B26] bg-[#0B0E0C] shadow-2xl">
          {/* Top Chrome */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#232B26] bg-[#0E1210] px-4 py-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono-tech mr-2 text-[10px] uppercase tracking-widest text-[#79845A]">
                SAINIK OS · WORKSPACE
              </span>
              {SECTORS.map((sec, idx) => (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => setSectorIdx(idx)}
                  className={`px-3 py-1 font-mono-tech text-[11px] transition ${
                    sectorIdx === idx
                      ? "border border-[#79845A] bg-[#161D19] text-[#E7EBDD]"
                      : "border border-transparent text-[#8F9989] hover:text-[#E7EBDD]"
                  }`}
                >
                  {sec.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-3">
              <span className="font-mono-tech hidden text-[10px] uppercase tracking-wider text-[#A7B09F] sm:inline">
                {sector.coords}
              </span>
              <button
                type="button"
                onClick={() => setShowAnalysisCard((v) => !v)}
                className="border border-[#2B352E] bg-[#131815] px-2.5 py-1 font-mono-tech text-[10px] uppercase tracking-wider text-[#D6BA82] hover:border-[#79845A]"
              >
                {showAnalysisCard ? "Hide Analysis" : "Show Analysis"}
              </button>
            </div>
          </div>

          {/* Main Split: Left Task Panel + Center Orbital Map */}
          <div className="grid grid-cols-1 lg:grid-cols-12">
            {/* Left Tasking Panel */}
            <aside className="border-b border-[#232B26] bg-[#0B0E0C] p-5 lg:col-span-4 lg:border-b-0 lg:border-r">
              <div className="mb-4 flex items-center justify-between">
                <span className="font-mono-tech text-[11px] font-semibold uppercase tracking-widest text-[#E7EBDD]">
                  Task &amp; Telemetry
                </span>
                <span className="font-mono-tech text-[10px] text-[#79845A]">
                  {TIMELINE_DAYS[activeDay]}
                </span>
              </div>

              {/* Mode Selector */}
              <div className="grid grid-cols-3 gap-1.5 border border-[#232B26] bg-[#080A09] p-1">
                {(Object.keys(MODE_DETAILS) as TaskMode[]).map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setMode(key)}
                    className={`flex items-center justify-center gap-1.5 py-2 font-mono-tech text-[10px] uppercase tracking-wider transition ${
                      mode === key
                        ? "bg-[#1A211D] text-[#E7EBDD]"
                        : "text-[#8F9989] hover:text-[#E7EBDD]"
                    }`}
                  >
                    {MODE_DETAILS[key].icon}
                    <span>{MODE_DETAILS[key].label}</span>
                  </button>
                ))}
              </div>

              {/* Radar Status Box */}
              <div className="mt-4 border border-[#232B26] bg-[#080A09] p-3.5">
                <div className="flex items-center gap-2 text-[#79845A]">
                  <Radar className="h-4 w-4" />
                  <span className="font-mono-tech text-[10px] uppercase tracking-wider">
                    SECTOR TELEMETRY
                  </span>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-[#C4CCC0]">
                  {modeInfo.statusText}
                </p>
                <div className="mt-3 h-1 w-full overflow-hidden bg-[#1A211D]">
                  <div
                    className="h-full bg-[#79845A] transition-all duration-500"
                    style={{ width: `${((activeDay + 1) / TIMELINE_DAYS.length) * 100}%` }}
                  />
                </div>
              </div>

              {/* Sector & Time Metadata */}
              <div className="mt-4 grid grid-cols-2 gap-2 border-y border-[#232B26] py-3 font-mono-tech text-[10px]">
                <div>
                  <span className="block text-[#79845A]">COLLECTION SECTOR</span>
                  <span className="mt-0.5 block text-[#E7EBDD]">{sector.label}</span>
                </div>
                <div>
                  <span className="block text-[#79845A]">READINESS STATUS</span>
                  <span className="mt-0.5 block text-[#D6BA82]">{sector.readiness}</span>
                </div>
              </div>

              {/* Active Items */}
              <div className="mt-4 space-y-2.5">
                {modeInfo.items.map((item) => (
                  <div
                    key={item.name}
                    className="flex items-center justify-between border border-[#232B26] bg-[#101412] px-3 py-2.5"
                  >
                    <div>
                      <p className="text-xs font-medium text-[#E7EBDD]">{item.name}</p>
                      <p className="mt-0.5 font-mono-tech text-[10px] text-[#8F9989]">
                        {item.meta}
                      </p>
                    </div>
                    <span className="border border-[#344238] bg-[#161D19] px-2 py-0.5 font-mono-tech text-[9px] text-[#A7B09F]">
                      {item.badge}
                    </span>
                  </div>
                ))}
              </div>
            </aside>

            {/* Center 3D Orbital & Sector Viewport */}
            <div className="relative flex min-h-[380px] items-center justify-center overflow-hidden bg-[#060807] p-6 lg:col-span-8">
              {/* Tactical Globe & Range Rings SVG */}
              <svg
                viewBox="0 0 420 380"
                className="h-full max-h-[370px] w-full max-w-[460px]"
                role="img"
                aria-label={`${sector.label} orbital telemetry visualization`}
              >
                <defs>
                  <radialGradient id="globeGlow" cx="50%" cy="45%" r="50%">
                    <stop offset="0%" stopColor="#1B2620" stopOpacity="0.95" />
                    <stop offset="75%" stopColor="#0C110E" stopOpacity="0.95" />
                    <stop offset="100%" stopColor="#060807" stopOpacity="0" />
                  </radialGradient>
                </defs>

                {/* Globe Sphere */}
                <circle cx="210" cy="190" r="158" fill="url(#globeGlow)" stroke="#232B26" strokeWidth="1" />
                <ellipse cx="210" cy="190" rx="158" ry="54" fill="none" stroke="#1E2722" strokeWidth="0.8" />
                <ellipse cx="210" cy="190" rx="158" ry="108" fill="none" stroke="#1E2722" strokeWidth="0.8" />
                <ellipse cx="210" cy="190" rx="68" ry="158" fill="none" stroke="#1E2722" strokeWidth="0.8" />

                {/* Orbital Satellite Swath */}
                <ellipse
                  cx="210"
                  cy="190"
                  rx="185"
                  ry="68"
                  transform="rotate(-24 210 190)"
                  fill="none"
                  stroke="#79845A"
                  strokeOpacity="0.45"
                  strokeDasharray="4 4"
                />
                <ellipse
                  cx="210"
                  cy="190"
                  rx="178"
                  ry="62"
                  transform="rotate(28 210 190)"
                  fill="none"
                  stroke="#D6BA82"
                  strokeOpacity="0.3"
                  strokeDasharray="2 6"
                />

                {/* India Theater Wireframe Silhouette */}
                <path
                  d="M170 78 L208 86 L220 112 L254 134 L290 144 L276 176 L246 198 L216 244 L182 326 L154 274 L132 222 L116 176 L142 138 L156 102 Z"
                  fill="#15201A"
                  fillOpacity="0.7"
                  stroke="#5B6E52"
                  strokeWidth="1.2"
                />

                {/* Sector Nodes & Sensor Range Rings */}
                {sector.nodes.map((node) => (
                  <g key={node.id}>
                    <circle
                      cx={node.x}
                      cy={node.y}
                      r={18 + activeDay * 2}
                      fill="none"
                      stroke={node.status === "OPERATIONAL" ? "#79845A" : "#D6BA82"}
                      strokeOpacity="0.35"
                      strokeDasharray="2 3"
                    />
                    <circle
                      cx={node.x}
                      cy={node.y}
                      r="4.5"
                      fill={node.status === "OPERATIONAL" ? "#A7E08D" : "#D6BA82"}
                    />
                    <text
                      x={node.x + 8}
                      y={node.y + 3}
                      fill="#E7EBDD"
                      fontSize="9"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {node.id}
                    </text>
                  </g>
                ))}
              </svg>

              {/* Optional Floating Readiness Analysis Modal */}
              {showAnalysisCard && (
                <div className="absolute bottom-5 right-5 left-5 sm:left-auto sm:w-[340px] border border-[#344238] bg-[#0B0E0C]/95 p-4 backdrop-blur-sm">
                  <div className="flex items-center justify-between border-b border-[#232B26] pb-2">
                    <span className="font-mono-tech text-[10px] uppercase tracking-widest text-[#D6BA82]">
                      Readiness &amp; AOI Analysis
                    </span>
                    <ShieldCheck className="h-3.5 w-3.5 text-[#79845A]" />
                  </div>
                  <p className="mt-2 font-mono-tech text-[10px] text-[#8F9989]">
                    SECTOR: {sector.label.toUpperCase()} · {TIMELINE_DAYS[activeDay].toUpperCase()}
                  </p>
                  <p className="mt-2 text-xs leading-relaxed text-[#E7EBDD]">
                    {sector.verdict === "GO"
                      ? "All primary field relays and GeoTwin layers available for mission dispatch."
                      : "Depot maintenance active on 1 asset; verify spares & What-If delta before tasking."}
                  </p>
                  <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#232B26] pt-3">
                    <span className="border border-[#344238] bg-[#141A16] px-2 py-0.5 font-mono-tech text-[10px] text-[#A7E08D]">
                      VERDICT: {sector.verdict}
                    </span>
                    <Link
                      to="/geospatial"
                      className="inline-flex items-center gap-1 font-mono-tech text-[10px] uppercase tracking-wider text-[#E7EBDD] hover:text-[#D6BA82]"
                    >
                      Explore GeoTwin <ArrowUpRight className="h-3 w-3" />
                    </Link>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Bottom Multi-Track Operational Timeline */}
          <div className="border-t border-[#232B26] bg-[#090C0A] px-4 py-3.5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3">
              <div className="flex items-center gap-2">
                <span className="font-mono-tech text-[10px] uppercase tracking-widest text-[#79845A]">
                  OPERATIONAL TIMELINE
                </span>
                <div className="flex items-center gap-1 border border-[#232B26] bg-[#0E1210] px-1.5 py-0.5">
                  <button
                    type="button"
                    aria-label="Previous day"
                    onClick={() =>
                      setActiveDay((d) => (d - 1 + TIMELINE_DAYS.length) % TIMELINE_DAYS.length)
                    }
                    className="p-1 text-[#A7B09F] hover:text-[#E7EBDD]"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label={playing ? "Pause timeline" : "Play timeline"}
                    onClick={() => setPlaying((p) => !p)}
                    className="p-1 text-[#D6BA82] hover:text-[#E7EBDD]"
                  >
                    {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                  </button>
                  <button
                    type="button"
                    aria-label="Next day"
                    onClick={() => setActiveDay((d) => (d + 1) % TIMELINE_DAYS.length)}
                    className="p-1 text-[#A7B09F] hover:text-[#E7EBDD]"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4 font-mono-tech text-[10px] text-[#A7B09F]">
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-2 bg-[#79845A]" /> Readiness Index
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-2 bg-[#6DA69F]" /> Outbox Sync
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-2 bg-[#D6BA82]" /> Anomaly Scan
                </span>
              </div>
            </div>

            {/* Day Scrubber & Tracks */}
            <div className="grid grid-cols-7 gap-1.5">
              {TIMELINE_DAYS.map((day, idx) => (
                <button
                  key={day}
                  type="button"
                  onClick={() => setActiveDay(idx)}
                  className={`border px-2 py-2 text-left transition ${
                    activeDay === idx
                      ? "border-[#79845A] bg-[#141A16]"
                      : "border-[#1D2420] bg-[#0B0E0C] hover:border-[#344238]"
                  }`}
                >
                  <span className="font-mono-tech block text-[10px] text-[#A7B09F]">{day}</span>
                  <div className="mt-1.5 space-y-1">
                    <div className="h-1 w-full bg-[#79845A]/70" />
                    <div className="h-1 bg-[#6DA69F]/70" style={{ width: `${65 + ((idx * 9) % 35)}%` }} />
                    <div className="h-1 bg-[#D6BA82]/70" style={{ width: `${45 + ((idx * 13) % 50)}%` }} />
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
