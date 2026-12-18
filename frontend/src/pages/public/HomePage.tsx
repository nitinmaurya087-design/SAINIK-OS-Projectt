import React, { useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  Cpu,
  Database,
  FileSpreadsheet,
  Globe,
  Layers,
  Lock,
  Pause,
  Play,
  QrCode,
  ShieldCheck,
  Wrench,
} from "lucide-react";
import { HeroOrbitalCanvas } from "../../components/HeroOrbitalCanvas";
import { InteractivePlatformPreview } from "../../components/InteractivePlatformPreview";
import { AnimatedCounter, ScrollReveal } from "../../components/MotionPrimitives";
import { PublicLayout } from "../../components/PublicLayout";
import { TacticalButton3D, TiltCard3D } from "../../components/Tactical3D";
import { TacticalGlobeShowcase } from "../../components/TacticalGlobeShowcase";
import {
  ArrowMatrixGrid,
  ChamferedCard3D,
  DomainPointCloud3D,
  ParticleStageCanvas,
  ScrambleText,
} from "../../components/DefenseVisuals3D";
import { RouteGlobe } from "../../components/ui/route-globe";
import { useAuth } from "../../context/AuthContext";

const DOMAIN_PAGES = [
  {
    code: "01",
    title: "Platform Overview",
    to: "/platform",
    metric: "11 Modules · FastAPI + React",
    summary: "End-to-end command architecture, 11 integrated modules, and honest offline capability tiers.",
  },
  {
    code: "02",
    title: "Geospatial Intelligence",
    to: "/geospatial",
    metric: "MapLibre · CesiumJS · Three.js",
    summary: "India-wide MapLibre GL 2D, Esri Hybrid & Terrarium 3D DEM, CesiumJS Globe, Three.js Mesh & GPS.",
  },
  {
    code: "03",
    title: "Field & Fleet Operations",
    to: "/operations",
    metric: "IndexedDB + FIFO op_id Sync",
    summary: "IndexedDB atomic outbox reporting, signed QR scanning, asset registry, inventory & maintenance.",
  },
  {
    code: "04",
    title: "AI & Intelligence",
    to: "/intelligence",
    metric: "GO / CAUTION / NO-GO",
    summary: "Readiness Planner, grounded Manual RAG Assistant, What-If simulator, and predictive asset risk.",
  },
  {
    code: "05",
    title: "Security & RBAC",
    to: "/security-overview",
    metric: "JWT + TOTP MFA + SHA-256",
    summary: "Strict JWT startup validation, TOTP MFA, unit-scoped privacy, SHA-256 audit chain & diagnostics.",
  },
  {
    code: "06",
    title: "Master Walkthrough",
    to: "/media",
    metric: "1080p Continuous Demo",
    summary: "Watch the single continuous end-to-end SAINIK OS product walkthrough and screenshot archive.",
  },
];

const CORE_MODULES = [
  {
    icon: <Database className="h-4 w-4 text-[#4D5742]" />,
    code: "MOD-01",
    title: "Asset Registry & Readiness",
    status: "IMPLEMENTED",
    kvs: [
      ["Fleet Scope", "20+ Seeded Assets"],
      ["Scoring", "GREEN / YELLOW / RED"],
    ],
    detail:
      "Track tactical assets with unit ownership, versioned state, live operational/faulty/maintenance ratios, and automated readiness scoring.",
  },
  {
    icon: <Wrench className="h-4 w-4 text-[#4D5742]" />,
    code: "MOD-02",
    title: "Fault Triage & Maintenance",
    status: "IMPLEMENTED",
    kvs: [
      ["Severity", "Low → Critical Triage"],
      ["Authorization", "Commander-Gated Ops"],
    ],
    detail:
      "End-to-end fault reporting, Commander-authorized maintenance work orders, and automatic asset status restoration on completion.",
  },
  {
    icon: <Layers className="h-4 w-4 text-[#4D5742]" />,
    code: "MOD-03",
    title: "Unit-Scoped Inventory",
    status: "IMPLEMENTED",
    kvs: [
      ["Movements", "Reserve / Issue / Return"],
      ["Isolation", "Strict Unit Scope"],
    ],
    detail:
      "Depot stock ledger with adjustment, reserve, issue, and return movements, low-stock radar, 30-day forecast, and strict unit-scope isolation.",
  },
  {
    icon: <FileSpreadsheet className="h-4 w-4 text-[#4D5742]" />,
    code: "MOD-04",
    title: "Reports, CSV & PDF Exports",
    status: "IMPLEMENTED",
    kvs: [
      ["CSV Streams", "5 Operational Tables"],
      ["Briefings", "Pure-Python PDF"],
    ],
    detail:
      "PostgreSQL-computed readiness summaries, 5 downloadable CSV reports (Assets, Faults, Inventory, Maintenance, Audit), and PDF exports.",
  },
  {
    icon: <QrCode className="h-4 w-4 text-[#4D5742]" />,
    code: "MOD-05",
    title: "Signed QR & Optical Scan",
    status: "IMPLEMENTED",
    kvs: [
      ["Integrity", "HMAC-Signed Payload"],
      ["Scanner", "BarcodeDetector + jsQR"],
    ],
    detail:
      "HMAC-signed asset QR generation and live camera scanning via BarcodeDetector + jsQR fallback with strict payload validation and track cleanup.",
  },
  {
    icon: <Cpu className="h-4 w-4 text-[#4D5742]" />,
    code: "MOD-06",
    title: "Advisory AI & Diagnostics",
    status: "IMPLEMENTED",
    kvs: [
      ["RAG Engine", "TF-IDF Grounded Docs"],
      ["Anomalies", "IsolationForest Scan"],
    ],
    detail:
      "TF-IDF manual RAG assistant, zero-mutation What-If simulator, IsolationForest anomaly scan, and Commander-only system diagnostics.",
  },
];

export const HomePage: React.FC = () => {
  const { token, user } = useAuth();
  const [motionPaused, setMotionPaused] = useState(false);
  const [activeDomainIdx, setActiveDomainIdx] = useState(0);

  const portalTarget = token
    ? user?.role === "commander"
      ? "/dashboard"
      : "/field"
    : "/login";

  const scrollToStory = () => {
    document.getElementById("platform-story")?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <PublicLayout>
      {/* 1. Full-Screen Cinematic 3D Earth Hero */}
      <section className="relative flex min-h-[92vh] flex-col justify-between overflow-hidden border-b border-[#232B26] bg-[#080A09]">
        <HeroOrbitalCanvas paused={motionPaused} />

        {/* Subtle Tactical Radar Sweep Overlay */}
        <svg
          aria-hidden="true"
          viewBox="0 0 800 800"
          className="pointer-events-none absolute left-1/2 top-1/2 h-[680px] w-[680px] -translate-x-1/2 -translate-y-1/2 opacity-20"
        >
          <circle cx="400" cy="400" r="240" fill="none" stroke="#79845A" strokeWidth="0.75" strokeDasharray="4 8" />
          <circle cx="400" cy="400" r="340" fill="none" stroke="#344238" strokeWidth="0.75" />
          {!motionPaused && (
            <g className="animate-radar-slow">
              <line x1="400" y1="400" x2="400" y2="60" stroke="#79845A" strokeWidth="1" strokeOpacity="0.6" />
            </g>
          )}
        </svg>

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_15%,#080A09_86%)]"
        />

        {/* Hero Top Bar */}
        <div className="relative z-10 mx-auto flex w-full max-w-[1360px] flex-wrap items-center justify-between gap-4 px-5 pt-8 sm:px-10">
          <div className="font-mono-tech flex items-center gap-3 text-[11px] uppercase tracking-[0.2em] text-[#A7B09F]">
            <span className="h-2 w-2 bg-[#79845A]" />
            <span>SAINIK OS · TACTICAL GEOSPATIAL &amp; READINESS SUITE</span>
          </div>
          <button
            type="button"
            onClick={() => setMotionPaused((p) => !p)}
            className="inline-flex items-center gap-1.5 border border-[#2B352E] bg-[#101412]/90 px-3 py-1 font-mono-tech text-[10px] uppercase tracking-wider text-[#A7B09F] transition hover:border-[#79845A] hover:text-[#E7EBDD]"
          >
            {motionPaused ? (
              <>
                <Play className="h-3 w-3" /> Resume 3D Earth
              </>
            ) : (
              <>
                <Pause className="h-3 w-3" /> Pause 3D Earth
              </>
            )}
          </button>
        </div>

        {/* Hero Main Content */}
        <div className="relative z-10 mx-auto my-auto w-full max-w-[1360px] px-5 py-12 sm:px-10">
          <p className="font-mono-tech mb-4 text-xs uppercase tracking-[0.25em] text-[#D6BA82]">
            COMMAND &amp; CONTROL · OFFLINE-FIRST FIELD ARCHITECTURE
          </p>
          <h1 className="font-display max-w-5xl text-4xl font-bold leading-[1.02] tracking-[-0.03em] text-[#E7EBDD] sm:text-6xl lg:text-[4.6rem]">
            A Unified Intelligence Platform for Operational Readiness
          </h1>
          <div className="mt-8 grid grid-cols-1 gap-8 border-t border-[#232B26] pt-8 lg:grid-cols-12 lg:items-end">
            <p className="text-base leading-relaxed text-[#C4CCC0] lg:col-span-6 sm:text-lg">
              SAINIK OS unifies India-wide MapLibre &amp; CesiumJS geospatial intelligence,
              fleet readiness scoring, QR-verified field diagnostics, and atomic IndexedDB
              offline synchronization into a single verifiable command system.
            </p>
            <div className="flex flex-wrap items-center gap-4 lg:col-span-6 lg:justify-end">
              <TacticalButton3D onClick={scrollToStory} variant="dark">
                Explore Platform <ArrowDown className="h-3.5 w-3.5" />
              </TacticalButton3D>
              <TacticalButton3D to={portalTarget} variant="primary">
                <Lock className="h-3.5 w-3.5" />
                Enter Dashboard
                <ArrowUpRight className="h-3.5 w-3.5" />
              </TacticalButton3D>
            </div>
          </div>
        </div>

        {/* Verified System Telemetry Strip */}
        <div className="relative z-10 border-t border-[#232B26] bg-[#0B0E0C]/90">
          <div className="mx-auto grid max-w-[1360px] grid-cols-2 divide-x divide-[#232B26] px-5 sm:grid-cols-4 sm:px-10">
            <div className="px-4 py-4 first:pl-0">
              <p className="font-mono-tech text-[10px] uppercase tracking-[0.2em] text-[#79845A]">
                INTEGRATED MODULES
              </p>
              <p className="font-display mt-1 text-2xl font-bold text-[#E7EBDD]">
                <AnimatedCounter target={11} />
              </p>
            </div>
            <div className="px-4 py-4">
              <p className="font-mono-tech text-[10px] uppercase tracking-[0.2em] text-[#79845A]">
                SEEDED FLEET ASSETS
              </p>
              <p className="font-display mt-1 text-2xl font-bold text-[#E7EBDD]">
                <AnimatedCounter target={20} />
              </p>
            </div>
            <div className="px-4 py-4">
              <p className="font-mono-tech text-[10px] uppercase tracking-[0.2em] text-[#79845A]">
                OFFLINE SYNC QUEUE
              </p>
              <p className="font-display mt-1 text-2xl font-bold text-[#E7EBDD]">
                <AnimatedCounter target={100} suffix="%" />
              </p>
            </div>
            <div className="px-4 py-4">
              <p className="font-mono-tech text-[10px] uppercase tracking-[0.2em] text-[#79845A]">
                VERIFIED EXPORTS
              </p>
              <p className="font-display mt-1 text-2xl font-bold text-[#E7EBDD]">
                <AnimatedCounter target={6} suffix=" FORMATS" />
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 1B. Interactive 3D Tactical Route Globe (India Theater Network) */}
      <section className="border-b border-[#232B26] bg-[#060807] text-[#E7EBDD]">
        <div className="mx-auto grid max-w-[1360px] grid-cols-1 items-center gap-10 px-5 py-16 sm:px-10 lg:grid-cols-12 lg:py-20">
          <div className="lg:col-span-5 space-y-6">
            <ScrollReveal>
              <p className="font-mono-tech text-xs uppercase tracking-[0.22em] text-[#D6BA82]">
                INTERACTIVE 3D NETWORK MAP · DRAG TO SPIN
              </p>
              <h2 className="font-display mt-2 text-3xl font-bold leading-tight sm:text-5xl">
                India-Wide Tactical Command Mesh
              </h2>
              <p className="mt-4 text-sm leading-relaxed text-[#A7B09F]">
                Drag the 3D dotted globe to inspect real-time telemetry routes radiating from
                New Delhi HQ across Leh, Srinagar, Jaisalmer, Tezpur, Pune, Mumbai, Bengaluru,
                Chennai, Visakhapatnam, and Port Blair.
              </p>
            </ScrollReveal>

            <div className="grid grid-cols-2 gap-3 border-y border-[#232B26] py-4 font-mono-tech text-xs">
              <div>
                <span className="block text-[10px] text-[#79845A]">PRIMARY HUB</span>
                <span className="mt-1 block text-[#E7EBDD]">New Delhi (28.61°N)</span>
              </div>
              <div>
                <span className="block text-[10px] text-[#79845A]">ACTIVE NODES</span>
                <span className="mt-1 block text-[#D6BA82]">10 Sector Links</span>
              </div>
              <div>
                <span className="block text-[10px] text-[#79845A]">GIS ENGINES</span>
                <span className="mt-1 block text-[#E7EBDD]">MapLibre + CesiumJS</span>
              </div>
              <div>
                <span className="block text-[10px] text-[#79845A]">OFFLINE 3D</span>
                <span className="mt-1 block text-[#E7EBDD]">Three.js Mesh Ready</span>
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              <TacticalButton3D to="/geospatial" variant="olive">
                <Globe className="h-3.5 w-3.5" /> Explore ForceView GIS
              </TacticalButton3D>
              <TacticalButton3D to="/media" variant="dark">
                Watch Walkthrough <ArrowUpRight className="h-3.5 w-3.5" />
              </TacticalButton3D>
            </div>
          </div>

          <div className="lg:col-span-7">
            <TiltCard3D variant="dark" intensity={4} className="border border-[#232B26] bg-[#080A09]">
              <div className="relative h-[380px] w-full sm:h-[460px]">
                <RouteGlobe motion={motionPaused ? "reduced" : "full"} />
                <div className="pointer-events-none absolute left-4 top-4 border border-[#232B26] bg-[#080A09]/85 px-3 py-1.5 font-mono-tech text-[10px] uppercase tracking-wider text-[#A7B09F]">
                  DRAG GLOBE TO ROTATE · HOVER NODES FOR READINESS
                </div>
              </div>
            </TiltCard3D>
          </div>
        </div>
      </section>

      {/* 2. Section 01 — The Operational Gap (Warm Stone with 3D Tilt Cards) */}
      <section
        id="platform-story"
        className="border-b border-[#C8C8C0] bg-[#EAEAE4] text-[#101311]"
      >
        <div className="mx-auto max-w-[1360px] px-5 py-20 sm:px-10 sm:py-24">
          <ScrollReveal>
            <div className="mb-12 flex flex-col justify-between gap-6 border-b border-[#C8C8C0] pb-8 lg:flex-row lg:items-end">
              <div>
                <p className="font-mono-tech text-xs uppercase tracking-[0.22em] text-[#4D5742]">
                  [ 01 ] THE OPERATIONAL CHALLENGE
                </p>
                <h2 className="font-display mt-3 text-4xl font-bold tracking-tight sm:text-5xl">
                  Built for Disconnected &amp; High-Stakes Operations
                </h2>
              </div>
              <p className="max-w-md text-sm leading-relaxed text-[#3D433C]">
                Traditional fleet tools fail when field connectivity drops, spreadsheets drift out
                of sync, and commanders lack unified geospatial and maintenance visibility.
              </p>
            </div>
          </ScrollReveal>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            {[
              {
                step: "01 · SENSE & CAPTURE",
                variant: "cloud" as const,
                title: "Field Technicians Never Lose Data Offline",
                kv: [
                  ["Persistence", "DEXIE INDEXEDDB"],
                  ["Scope", "FAULTS + PHOTOS + QR"],
                ],
                body: "Fault reports, QR asset lookups, and photo attachments persist atomically in IndexedDB even when network links fail completely.",
                ctaTo: "/operations",
                ctaLabel: "Field Architecture",
              },
              {
                step: "02 · SYNCHRONIZE & TRIAGE",
                variant: "wave" as const,
                title: "Idempotent Sync Without Duplicate Records",
                kv: [
                  ["Ordering", "STRICT FIFO BATCH"],
                  ["Dedup Key", "UUID OP_ID LEDGER"],
                ],
                body: "Reconnecting flushes queued operations in strict FIFO order using unique UUID op_id keys and optimistic version conflict resolution.",
                ctaTo: "/platform",
                ctaLabel: "Sync Protocol",
              },
              {
                step: "03 · COMMAND & DECIDE",
                variant: "radar" as const,
                title: "Unified Geospatial & Readiness Picture",
                kv: [
                  ["2D / 3D GIS", "MAPLIBRE + CESIUM"],
                  ["Exports", "5 CSV + PDF + AUDIT"],
                ],
                body: "Commanders inspect 2D/3D asset positions, authorize depot maintenance, track unit-scoped spares, and export audit-verified reports.",
                ctaTo: "/geospatial",
                ctaLabel: "Geospatial View",
              },
            ].map((item, idx) => (
              <ScrollReveal key={item.step} delayMs={idx * 90}>
                <ChamferedCard3D
                  theme="stone"
                  className="h-full shadow-[0_18px_36px_-18px_rgba(16,19,17,0.3)]"
                >
                  <div className="flex h-full flex-col justify-between">
                    <div className="relative border-b border-[#232B26] bg-[#080A09]">
                      <ParticleStageCanvas variant={item.variant} />
                      <span className="font-mono-tech absolute left-4 top-3 border border-[#344238] bg-[#080A09]/90 px-2.5 py-1 text-[10px] uppercase tracking-[0.18em] text-[#D6BA82]">
                        {item.step}
                      </span>
                    </div>
                    <div className="flex flex-1 flex-col justify-between p-7">
                      <div>
                        <h3 className="font-display text-2xl font-bold text-[#101311]">
                          {item.title}
                        </h3>
                        <p className="mt-3 text-sm leading-relaxed text-[#3D433C]">{item.body}</p>
                        <dl className="mt-5 grid grid-cols-2 gap-3 border-t border-[#D5D5CD] pt-4 font-mono-tech text-[11px]">
                          {item.kv.map(([k, v]) => (
                            <div key={k}>
                              <dt className="text-[10px] uppercase text-[#555B54]">{k}</dt>
                              <dd className="mt-0.5 font-semibold text-[#101311]">
                                <ScrambleText text={v} />
                              </dd>
                            </div>
                          ))}
                        </dl>
                      </div>
                      <div className="mt-6">
                        <TacticalButton3D to={item.ctaTo} variant="olive" className="w-full py-2.5">
                          {item.ctaLabel} <ArrowRight className="h-3.5 w-3.5" />
                        </TacticalButton3D>
                      </div>
                    </div>
                  </div>
                </ChamferedCard3D>
              </ScrollReveal>
            ))}
          </div>
        </div>
      </section>

      {/* 3. Section 02 — Interactive Product Demonstration Console (Dark) */}
      <section className="border-b border-[#232B26] bg-[#080A09] text-[#E7EBDD]">
        <div className="mx-auto max-w-[1360px] px-5 py-20 sm:px-10 sm:py-24">
          <ScrollReveal>
            <div className="mb-10 flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
              <div>
                <p className="font-mono-tech text-xs uppercase tracking-[0.22em] text-[#79845A]">
                  [ 02 ] INTERACTIVE SYSTEM EXPLORER
                </p>
                <h2 className="font-display mt-3 text-3xl font-bold sm:text-5xl">
                  Inspect Every Operational Layer
                </h2>
              </div>
              <p className="max-w-md text-sm text-[#A7B09F]">
                Select a module below to inspect real application screenshots, architecture
                data flows, and implemented capabilities.
              </p>
            </div>
          </ScrollReveal>

          <ScrollReveal delayMs={100}>
            <InteractivePlatformPreview />
          </ScrollReveal>
        </div>
      </section>

      {/* 3B. Section 02B — Interactive Orbital Tasking & Operational Timeline */}
      <TacticalGlobeShowcase />

      {/* 4. Section 03 — Master Product Walkthrough Showcase Card (Stone, single link to /media) */}
      <section className="border-b border-[#C8C8C0] bg-[#EAEAE4] text-[#101311]">
        <div className="mx-auto max-w-[1360px] px-5 py-20 sm:px-10">
          <TiltCard3D
            variant="stone"
            intensity={4}
            className="border border-[#B8B8AF] bg-[#F4F4EF] p-8 shadow-[0_18px_40px_-20px_rgba(16,19,17,0.3)] sm:p-10"
          >
            <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
              <div className="lg:col-span-6">
                <p className="font-mono-tech text-xs uppercase tracking-[0.22em] text-[#4D5742]">
                  [ 03 ] COMPLETE END-TO-END DEMONSTRATION
                </p>
                <h2 className="font-display mt-3 text-3xl font-bold sm:text-4xl">
                  One Continuous 1080p Platform Walkthrough
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-[#3D433C]">
                  Explore the complete SAINIK OS platform in one continuous product walkthrough—from
                  login and Commander KPIs to MapLibre 2D, Cesium 3D, QR scanning, Offline Sync,
                  AI Readiness, Security Audit, and Reports.
                </p>
                <div className="mt-6 flex flex-wrap gap-3">
                  <TacticalButton3D to="/media" variant="olive">
                    <Play className="h-3.5 w-3.5" /> Open Master Walkthrough
                  </TacticalButton3D>
                  <TacticalButton3D to={portalTarget} variant="ghost">
                    Enter Dashboard <ArrowUpRight className="h-3.5 w-3.5" />
                  </TacticalButton3D>
                </div>
              </div>
              <div className="lg:col-span-6">
                <Link to="/media" className="group relative block overflow-hidden border border-[#101311] bg-[#080A09]">
                  <img
                    src="/media/sainik-os-complete-walkthrough-poster.jpg"
                    alt="SAINIK OS Complete Product Walkthrough preview"
                    loading="lazy"
                    width={1920}
                    height={1080}
                    className="aspect-video w-full object-cover transition duration-300 group-hover:scale-[1.02]"
                  />
                  <span className="absolute bottom-4 right-4 inline-flex items-center gap-2 border border-[#C9D0BE] bg-[#E7EBDD] px-4 py-2 font-mono-tech text-[11px] font-semibold uppercase tracking-wider text-[#080A09] shadow-lg">
                    <Play className="h-3.5 w-3.5 fill-current" /> Watch on Media Page
                  </span>
                </Link>
              </div>
            </div>
          </TiltCard3D>
        </div>
      </section>

      {/* 5. Section 05 — Core Operational Modules Grid (Dark with 3D Tilt Cards) */}
      <section className="border-b border-[#232B26] bg-[#080A09] text-[#E7EBDD]">
        <div className="mx-auto max-w-[1360px] px-5 py-20 sm:px-10 sm:py-24">
          <ScrollReveal>
            <div className="mb-12 flex flex-col justify-between gap-4 border-b border-[#232B26] pb-8 lg:flex-row lg:items-end">
              <div>
                <p className="font-mono-tech text-xs uppercase tracking-[0.22em] text-[#79845A]">
                  [ 04 ] IMPLEMENTED CAPABILITIES
                </p>
                <h2 className="font-display mt-3 text-3xl font-bold sm:text-5xl">
                  Built on Real Production Modules
                </h2>
              </div>
              <p className="max-w-md text-sm text-[#A7B09F]">
                Every capability below is implemented in the live FastAPI + PostgreSQL + React
                codebase with automated regression coverage.
              </p>
            </div>
          </ScrollReveal>

          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {CORE_MODULES.map((mod, idx) => {
              const modes = ["uplink", "flow", "radial", "mesh", "lock", "pulse"] as const;
              return (
                <ScrollReveal key={mod.code} delayMs={idx * 60}>
                  <ChamferedCard3D
                    theme="dark"
                    className="h-full shadow-[0_22px_44px_-22px_rgba(0,0,0,0.85)]"
                  >
                    <div className="flex h-full flex-col justify-between p-6">
                      <div>
                        <div className="mb-4 flex items-center justify-between">
                          <span className="flex h-9 w-9 items-center justify-center border border-[#344238] bg-[#131815]">
                            {mod.icon}
                          </span>
                          <span className="font-mono-tech border border-[#79845A]/50 bg-[#141A16] px-2.5 py-0.5 text-[10px] text-[#D6BA82]">
                            <ScrambleText text={mod.status} />
                          </span>
                        </div>
                        <ArrowMatrixGrid mode={modes[idx % modes.length]} />
                        <p className="font-mono-tech mt-4 text-[10px] uppercase tracking-[0.18em] text-[#79845A]">
                          {mod.code}
                        </p>
                        <h3 className="font-display mt-1 text-lg font-bold text-[#E7EBDD]">
                          {mod.title}
                        </h3>
                        <p className="mt-2 text-xs leading-relaxed text-[#A7B09F]">{mod.detail}</p>
                      </div>
                      <dl className="mt-5 grid grid-cols-2 gap-3 border-t border-[#232B26] pt-4 font-mono-tech text-[10px]">
                        {mod.kvs.map(([k, v]) => (
                          <div key={k}>
                            <dt className="uppercase text-[#79845A]">{k}</dt>
                            <dd className="mt-0.5 text-[#E7EBDD]">
                              <ScrambleText text={v.toUpperCase()} />
                            </dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                  </ChamferedCard3D>
                </ScrollReveal>
              );
            })}
          </div>
        </div>
      </section>

      {/* 6. Section 07 — Complete Architecture Directory (Stone with 3D Tilt Cards) */}
      <section className="border-b border-[#C8C8C0] bg-[#EAEAE4] text-[#101311]">
        <div className="mx-auto max-w-[1360px] px-5 py-20 sm:px-10">
          <ScrollReveal>
            <div className="mb-10 flex flex-col justify-between gap-4 border-b border-[#C8C8C0] pb-6 lg:flex-row lg:items-end">
              <div>
                <p className="font-mono-tech text-xs uppercase tracking-[0.22em] text-[#4D5742]">
                  [ 05 ] EXPLORE THE PLATFORM
                </p>
                <h2 className="font-display mt-3 text-3xl font-bold sm:text-5xl">
                  Explore by Operational Domain
                </h2>
              </div>
              <TacticalButton3D to="/contact" variant="ghost" className="py-2.5">
                Request Guided Evaluation <ArrowRight className="h-3.5 w-3.5" />
              </TacticalButton3D>
            </div>
          </ScrollReveal>

          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            {/* Left Interactive 3D Point-Cloud Viewport */}
            <div className="lg:col-span-5">
              <DomainPointCloud3D
                activeIndex={activeDomainIdx}
                label={DOMAIN_PAGES[activeDomainIdx].title}
              />
            </div>

            {/* Right Interactive Numbered Domain List */}
            <div className="divide-y divide-[#B8B8AF] border-y border-[#B8B8AF] lg:col-span-7">
              {DOMAIN_PAGES.map((p, idx) => {
                const isActive = activeDomainIdx === idx;
                return (
                  <div
                    key={p.to}
                    onMouseEnter={() => setActiveDomainIdx(idx)}
                    onFocus={() => setActiveDomainIdx(idx)}
                    className={`flex flex-col justify-between gap-4 px-4 py-5 transition sm:flex-row sm:items-center ${
                      isActive ? "bg-[#F6F6F2]" : "hover:bg-[#EFEFEA]"
                    }`}
                  >
                    <div className="max-w-xl">
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="font-mono-tech text-xs font-semibold text-[#4D5742]">
                          {p.code}
                        </span>
                        <h3 className="font-display text-xl font-bold text-[#101311]">
                          {p.title}
                        </h3>
                        <span className="border border-[#B8B8AF] bg-[#EAEAE4] px-2 py-0.5 font-mono-tech text-[10px] uppercase text-[#3D433C]">
                          <ScrambleText text={p.metric.toUpperCase()} active={isActive} />
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-[#3D433C]">{p.summary}</p>
                    </div>
                    <div className="shrink-0">
                      <TacticalButton3D
                        to={p.to}
                        variant={isActive ? "olive" : "ghost"}
                        className="px-4 py-2"
                      >
                        Open Brief <ArrowUpRight className="h-3.5 w-3.5" />
                      </TacticalButton3D>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Final Deliberate Command Entry Band */}
      <section className="border-b border-[#232B26] bg-[#080A09] text-[#E7EBDD]">
        <div className="mx-auto flex max-w-[1360px] flex-col items-start justify-between gap-8 px-5 py-20 sm:px-10 lg:flex-row lg:items-center">
          <div>
            <div className="font-mono-tech mb-3 flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-[#79845A]">
              <ShieldCheck className="h-4 w-4" />
              <span>AUTHORIZED COMMAND ACCESS</span>
            </div>
            <h2 className="font-display text-3xl font-bold sm:text-5xl">
              Ready to Enter the Command Portal?
            </h2>
            <p className="mt-3 max-w-2xl text-sm text-[#A7B09F]">
              Public marketing pages remain strictly isolated from operational telemetry.
              Authorized Commanders and Technicians may enter the live portal below.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <TacticalButton3D to="/contact" variant="dark">
              Contact &amp; Demo
            </TacticalButton3D>
            <TacticalButton3D to={portalTarget} variant="primary">
              <Lock className="h-3.5 w-3.5" />
              Enter Dashboard
              <ArrowUpRight className="h-3.5 w-3.5" />
            </TacticalButton3D>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
};
