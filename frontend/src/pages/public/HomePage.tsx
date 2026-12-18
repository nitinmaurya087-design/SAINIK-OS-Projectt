import React, { useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  Cpu,
  Database,
  FileSpreadsheet,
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
import { TacticalGlobeShowcase } from "../../components/TacticalGlobeShowcase";
import { AnimatedCounter, ScrollReveal } from "../../components/MotionPrimitives";
import { PublicLayout } from "../../components/PublicLayout";
import { ShowcaseVideoFrame } from "../../components/ShowcaseVideoFrame";
import { useAuth } from "../../context/AuthContext";

const DOMAIN_PAGES = [
  {
    code: "01",
    title: "Platform Overview",
    to: "/platform",
    summary: "End-to-end command architecture, 11 integrated modules, and honest offline capability tiers.",
  },
  {
    code: "02",
    title: "Geospatial Intelligence",
    to: "/geospatial",
    summary: "India-wide MapLibre GL 2D, Esri Hybrid & Terrarium 3D DEM, CesiumJS Globe, Three.js Mesh & GPS.",
  },
  {
    code: "03",
    title: "Field & Fleet Operations",
    to: "/operations",
    summary: "IndexedDB atomic outbox reporting, signed QR scanning, asset registry, inventory & maintenance.",
  },
  {
    code: "04",
    title: "AI & Intelligence",
    to: "/intelligence",
    summary: "Readiness Planner, grounded Manual RAG Assistant, What-If simulator, and predictive asset risk.",
  },
  {
    code: "05",
    title: "Security & RBAC",
    to: "/security-overview",
    summary: "Strict JWT startup validation, TOTP MFA, unit-scoped privacy, SHA-256 audit chain & diagnostics.",
  },
  {
    code: "06",
    title: "Media & Demonstrations",
    to: "/media",
    summary: "Live-system recordings and verified screenshots across every SAINIK OS operational module.",
  },
];

const CORE_MODULES = [
  {
    icon: <Database className="h-4 w-4 text-[#4D5742]" />,
    code: "MOD-01",
    title: "Asset Registry & Readiness",
    status: "IMPLEMENTED",
    detail:
      "Track 20+ tactical assets with unit ownership, versioned state, live operational/faulty/maintenance ratios, and automated readiness scoring.",
  },
  {
    icon: <Wrench className="h-4 w-4 text-[#4D5742]" />,
    code: "MOD-02",
    title: "Fault Triage & Maintenance",
    status: "IMPLEMENTED",
    detail:
      "End-to-end fault reporting (low to critical), Commander-authorized maintenance work orders, and automatic asset status restoration on completion.",
  },
  {
    icon: <Layers className="h-4 w-4 text-[#4D5742]" />,
    code: "MOD-03",
    title: "Unit-Scoped Inventory",
    status: "IMPLEMENTED",
    detail:
      "Depot stock ledger with adjustment, reserve, issue, and return movements, low-stock radar, 30-day forecast, and strict unit-scope isolation.",
  },
  {
    icon: <FileSpreadsheet className="h-4 w-4 text-[#4D5742]" />,
    code: "MOD-04",
    title: "Reports, CSV & PDF Exports",
    status: "IMPLEMENTED",
    detail:
      "PostgreSQL-computed readiness summaries, 5 downloadable CSV reports (Assets, Faults, Inventory, Maintenance, Audit), and pure-Python PDF exports.",
  },
  {
    icon: <QrCode className="h-4 w-4 text-[#4D5742]" />,
    code: "MOD-05",
    title: "Signed QR & Optical Scan",
    status: "IMPLEMENTED",
    detail:
      "HMAC-signed asset QR generation and live camera scanning via BarcodeDetector + jsQR fallback with strict payload validation and track cleanup.",
  },
  {
    icon: <Cpu className="h-4 w-4 text-[#4D5742]" />,
    code: "MOD-06",
    title: "Advisory AI & Diagnostics",
    status: "IMPLEMENTED",
    detail:
      "TF-IDF manual RAG assistant, zero-mutation What-If simulator, IsolationForest anomaly scan, and Commander-only system diagnostics.",
  },
];

export const HomePage: React.FC = () => {
  const { token, user } = useAuth();
  const [motionPaused, setMotionPaused] = useState(false);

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
              <button
                type="button"
                onClick={scrollToStory}
                className="inline-flex items-center gap-2 border border-[#344238] bg-[#131815] px-6 py-3.5 font-mono-tech text-xs uppercase tracking-wider text-[#E7EBDD] transition hover:border-[#79845A]"
              >
                Explore Platform <ArrowDown className="h-3.5 w-3.5" />
              </button>
              <Link
                to={portalTarget}
                className="inline-flex items-center gap-2 bg-[#E7EBDD] px-6 py-3.5 font-mono-tech text-xs font-semibold uppercase tracking-wider text-[#080A09] transition hover:bg-[#D6BA82]"
              >
                <Lock className="h-3.5 w-3.5" />
                {token ? "Enter Dashboard" : "Enter Dashboard"}
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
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

      {/* 2. Section 01 — The Operational Gap (Warm Stone) */}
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

          <div className="grid grid-cols-1 gap-px border border-[#C8C8C0] bg-[#C8C8C0] md:grid-cols-3">
            {[
              {
                step: "01 · SENSE & CAPTURE",
                title: "Field Technicians Never Lose Data Offline",
                body: "Fault reports, QR asset lookups, and photo attachments persist atomically in IndexedDB even when network links fail completely.",
              },
              {
                step: "02 · SYNCHRONIZE & TRIAGE",
                title: "Idempotent Sync Without Duplicate Records",
                body: "Reconnecting flushes queued operations in strict FIFO order using unique UUID op_id keys and optimistic version conflict resolution.",
              },
              {
                step: "03 · COMMAND & DECIDE",
                title: "Unified Geospatial & Readiness Picture",
                body: "Commanders inspect 2D/3D asset positions, authorize depot maintenance, track unit-scoped spares, and export audit-verified reports.",
              },
            ].map((item, idx) => (
              <ScrollReveal key={item.step} delayMs={idx * 90} className="bg-[#F2F2ED] p-8">
                <p className="font-mono-tech text-[11px] uppercase tracking-[0.18em] text-[#4D5742]">
                  {item.step}
                </p>
                <h3 className="font-display mt-4 text-2xl font-bold">{item.title}</h3>
                <p className="mt-3 text-sm leading-relaxed text-[#3D433C]">{item.body}</p>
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

      {/* 4. Section 03 — Geospatial Intelligence Video Showcase (Stone) */}
      <ShowcaseVideoFrame
        index="03"
        eyebrow="GEOSPATIAL INTELLIGENCE · 2D & 3D"
        title="India-Wide ForceView GIS, CesiumJS Globe & Three.js Mesh"
        description="Switch between MapLibre 2D, Esri Satellite/Hybrid, OpenTopoMap terrain, CesiumJS 3D Globe, and Three.js 3D Tactical Mesh. Draw TerraDraw AOIs for spatial asset analysis and locate devices via HTTPS GPS."
        videoSrc="/media/geospatial-india.mp4"
        posterSrc="/media/geospatial-india-poster.jpg"
        theme="stone"
        highlights={[
          "MapLibre 2D + Esri Satellite/Hybrid + OpenTopoMap + Terrarium 3D DEM",
          "CesiumJS 3D Globe & Three.js 3D Tactical Mesh (Three.js precached offline)",
          "TerraDraw Polygon/Box AOI creation & spatial asset readiness analysis",
          "Honest limitation: external map/satellite imagery tiles require internet connectivity",
        ]}
        specs={[
          { label: "2D Map Engine", value: "MapLibre GL JS 4.7 + TerraDraw" },
          { label: "3D Engines", value: "CesiumJS 1.148 Globe & Three.js Mesh" },
          { label: "Device Location", value: "HTTPS Geolocation API (maximumAge: 0)" },
          { label: "Offline Map Mode", value: "Cached assets/AOIs + Three.js 3D Mesh" },
        ]}
      />

      {/* 5. Section 04 — Offline-First Field & QR Video Showcase (Dark) */}
      <ShowcaseVideoFrame
        index="04"
        eyebrow="EDGE RESILIENCE · FIELD & QR"
        title="Zero-Connectivity Field Reporting & Signed QR Scanning"
        description="Technicians scan HMAC-signed asset QR tags via live camera (BarcodeDetector + jsQR fallback), log faults offline into Dexie IndexedDB, and sync automatically on reconnect without duplicates."
        videoSrc="/media/field-offline.mp4"
        posterSrc="/media/field-offline-poster.jpg"
        theme="dark"
        highlights={[
          "Atomic IndexedDB write across local faults, outbox, and photoQueue tables",
          "UUID op_id idempotency prevents duplicate faults on unstable networks",
          "Optical QR scanning with automatic camera track cleanup on close/unmount",
          "Workbox PWA precaches app shell for reliable offline reloads",
        ]}
        specs={[
          { label: "Local Storage", value: "Dexie 4.4 IndexedDB (atomic transactions)" },
          { label: "QR Engines", value: "Native BarcodeDetector + jsQR fallback" },
          { label: "Sync Protocol", value: "FIFO Push / Cursor Pull with Conflict UI" },
          { label: "PWA Precache", value: "Workbox GenerateSW (47 static entries)" },
        ]}
      />

      {/* 6. Section 05 — Core Operational Modules Grid (Stone) */}
      <section className="border-b border-[#C8C8C0] bg-[#EAEAE4] text-[#101311]">
        <div className="mx-auto max-w-[1360px] px-5 py-20 sm:px-10 sm:py-24">
          <ScrollReveal>
            <div className="mb-12 flex flex-col justify-between gap-4 border-b border-[#C8C8C0] pb-8 lg:flex-row lg:items-end">
              <div>
                <p className="font-mono-tech text-xs uppercase tracking-[0.22em] text-[#4D5742]">
                  [ 05 ] IMPLEMENTED CAPABILITIES
                </p>
                <h2 className="font-display mt-3 text-3xl font-bold sm:text-5xl">
                  Built on Real Production Modules
                </h2>
              </div>
              <p className="max-w-md text-sm text-[#3D433C]">
                Every capability below is implemented in the live FastAPI + PostgreSQL + React
                codebase with automated regression coverage.
              </p>
            </div>
          </ScrollReveal>

          <div className="grid grid-cols-1 gap-px border border-[#C8C8C0] bg-[#C8C8C0] sm:grid-cols-2 lg:grid-cols-3">
            {CORE_MODULES.map((mod, idx) => (
              <ScrollReveal key={mod.code} delayMs={idx * 60} className="bg-[#F2F2ED] p-7">
                <div className="mb-4 flex items-center justify-between">
                  <span className="flex h-8 w-8 items-center justify-center border border-[#C8C8C0] bg-[#EAEAE4]">
                    {mod.icon}
                  </span>
                  <span className="font-mono-tech border border-[#4D5742]/40 px-2 py-0.5 text-[10px] text-[#4D5742]">
                    {mod.status}
                  </span>
                </div>
                <p className="font-mono-tech text-[10px] uppercase tracking-[0.18em] text-[#555B54]">
                  {mod.code}
                </p>
                <h3 className="font-display mt-1 text-lg font-bold">{mod.title}</h3>
                <p className="mt-2 text-xs leading-relaxed text-[#3D433C]">{mod.detail}</p>
              </ScrollReveal>
            ))}
          </div>
        </div>
      </section>

      {/* 7. Section 06 — AI & Security Video Showcase (Dark) */}
      <ShowcaseVideoFrame
        index="06"
        eyebrow="INTELLIGENCE & ZERO-TRUST SECURITY"
        title="Grounded RAG Assistant, Audit Chain & Unit-Scoped Privacy"
        description="Combine local TF-IDF manual guidance, zero-mutation What-If readiness simulations, and IsolationForest anomaly scans with strict JWT validation, TOTP MFA, and tamper-evident SHA-256 audit logs."
        videoSrc="/media/intelligence-security.mp4"
        posterSrc="/media/intelligence-security-poster.jpg"
        theme="dark"
        highlights={[
          "Production JWT startup guard rejects missing, default, or <32-char secrets",
          "Commander vs Technician RBAC with strict unit-scoped inventory & asset privacy",
          "Tamper-evident SHA-256 audit hash chain & Commander-only /security/diagnostics",
          "Grounded TF-IDF manual RAG assistant with source citations & What-If simulator",
        ]}
        specs={[
          { label: "Authentication", value: "HS256 JWT + bcrypt + Optional TOTP MFA" },
          { label: "Audit Trail", value: "SHA-256 Chained Ledger + CSV Export" },
          { label: "Privacy Model", value: "Unit-Scope Filtering + Visibility Grants" },
          { label: "AI Engine", value: "Local TF-IDF RAG + IsolationForest" },
        ]}
      />

      {/* 8. Section 07 — Complete Architecture Directory & Deliberate Dashboard Entry (Stone -> Dark) */}
      <section className="border-b border-[#C8C8C0] bg-[#EAEAE4] text-[#101311]">
        <div className="mx-auto max-w-[1360px] px-5 py-20 sm:px-10">
          <ScrollReveal>
            <div className="mb-10 flex flex-col justify-between gap-4 border-b border-[#C8C8C0] pb-6 lg:flex-row lg:items-end">
              <div>
                <p className="font-mono-tech text-xs uppercase tracking-[0.22em] text-[#4D5742]">
                  [ 07 ] EXPLORE THE PLATFORM
                </p>
                <h2 className="font-display mt-3 text-3xl font-bold sm:text-5xl">
                  Explore by Operational Domain
                </h2>
              </div>
              <Link
                to="/contact"
                className="font-mono-tech inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#101311] underline underline-offset-4 hover:text-[#4D5742]"
              >
                Request Guided Evaluation <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </ScrollReveal>

          <div className="grid grid-cols-1 gap-px border border-[#C8C8C0] bg-[#C8C8C0] sm:grid-cols-2 lg:grid-cols-3">
            {DOMAIN_PAGES.map((p) => (
              <Link
                key={p.to}
                to={p.to}
                className="group flex flex-col justify-between bg-[#F2F2ED] p-7 transition hover:bg-[#FFFFFF]"
              >
                <div>
                  <span className="font-mono-tech text-xs text-[#4D5742]">[ {p.code} ]</span>
                  <h3 className="font-display mt-3 text-xl font-bold group-hover:underline">
                    {p.title}
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-[#3D433C]">{p.summary}</p>
                </div>
                <span className="font-mono-tech mt-6 inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#101311]">
                  Open Brief <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-1" />
                </span>
              </Link>
            ))}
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
            <Link
              to="/contact"
              className="border border-[#344238] bg-[#131815] px-6 py-3.5 font-mono-tech text-xs uppercase tracking-wider text-[#E7EBDD] transition hover:border-[#79845A]"
            >
              Contact &amp; Demo
            </Link>
            <Link
              to={portalTarget}
              className="inline-flex items-center gap-2 bg-[#E7EBDD] px-6 py-3.5 font-mono-tech text-xs font-semibold uppercase tracking-wider text-[#080A09] transition hover:bg-[#D6BA82]"
            >
              <Lock className="h-3.5 w-3.5" />
              Enter Dashboard
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
};
