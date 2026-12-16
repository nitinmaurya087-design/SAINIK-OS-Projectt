import React, { useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Lock,
  Menu,
  Pause,
  Play,
  Shield,
  X,
} from "lucide-react";
import { HeroOrbitalCanvas } from "../components/HeroOrbitalCanvas";
import { ShowcaseVideoFrame } from "../components/ShowcaseVideoFrame";
import { useAuth } from "../context/AuthContext";

const MODULES_MATRIX = [
  {
    code: "01",
    name: "Commander Dashboard",
    tier: "PARTIALLY OFFLINE",
    summary: "Real-time fleet readiness KPIs, status breakdowns, and top-risk asset telemetry.",
  },
  {
    code: "02",
    name: "India-Wide GIS & GeoTwin 3D",
    tier: "PARTIALLY OFFLINE",
    summary: "MapLibre India overview, Esri Hybrid/Terrain, 3D Terrarium DEM, CesiumJS Globe & Three.js Mesh.",
  },
  {
    code: "03",
    name: "Asset Management",
    tier: "PARTIALLY OFFLINE",
    summary: "Tactical fleet registry, QR identity tags, unit assignments, and versioned status tracking.",
  },
  {
    code: "04",
    name: "Offline-First Field Reporting",
    tier: "FULLY OFFLINE",
    summary: "Atomic IndexedDB outbox, photo queue, local editing, and idempotent auto-sync on reconnect.",
  },
  {
    code: "05",
    name: "Fault Management",
    tier: "PARTIALLY OFFLINE",
    summary: "Defect triage by severity, commander resolution workflows, and live operator alerts.",
  },
  {
    code: "06",
    name: "Inventory & Spares",
    tier: "PARTIALLY OFFLINE",
    summary: "Depot stock tracking, issue/return ledger, spare-parts radar, and demand forecasting.",
  },
  {
    code: "07",
    name: "Maintenance Operations",
    tier: "PARTIALLY OFFLINE",
    summary: "Commander-authorized depot repairs, fault linkage, and readiness restoration.",
  },
  {
    code: "08",
    name: "Readiness Planner",
    tier: "ONLINE REQUIRED",
    summary: "Multi-day force requirement modeling with GO / CAUTION / NO-GO advisory verdicts.",
  },
  {
    code: "09",
    name: "Maintenance Assistant",
    tier: "ONLINE REQUIRED",
    summary: "Grounded doctrine Q&A and zero-mutation What-If readiness simulation.",
  },
  {
    code: "10",
    name: "Security & Anomalies",
    tier: "PARTIALLY OFFLINE",
    summary: "SHA-256 tamper-evident audit chain, TOTP MFA, login telemetry, and IsolationForest scans.",
  },
  {
    code: "11",
    name: "Reports & Exports",
    tier: "PARTIALLY OFFLINE",
    summary: "PostgreSQL-computed readiness summaries, CSV/PDF exports, and audit log verification.",
  },
];

export const PublicShowcasePage: React.FC = () => {
  const { token, user } = useAuth();
  const [motionPaused, setMotionPaused] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Contact / Demo Request Form state
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [organization, setOrganization] = useState("");
  const [missionScope, setMissionScope] = useState("Command & Control Evaluation");
  const [message, setMessage] = useState("");
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [submittedRef, setSubmittedRef] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const portalTarget = token
    ? user?.role === "commander"
      ? "/dashboard"
      : "/field"
    : "/login";

  const nameError =
    touched.fullName && fullName.trim().length < 2
      ? "Enter your full name (at least 2 characters)."
      : null;
  const emailError =
    touched.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
      ? "Enter a valid work or command email address."
      : null;
  const msgError =
    touched.message && message.trim().length < 10
      ? "Provide at least 10 characters describing your operational requirements."
      : null;

  const handleContactSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setTouched({ fullName: true, email: true, message: true });
    setFormError(null);

    if (
      fullName.trim().length < 2 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
      message.trim().length < 10
    ) {
      setFormError("Please resolve the highlighted fields before submitting.");
      return;
    }

    const refId = `SNK-REQ-${Date.now().toString(36).toUpperCase()}`;
    try {
      const existing = JSON.parse(
        localStorage.getItem("sainik_demo_requests") || "[]"
      );
      existing.unshift({
        refId,
        fullName: fullName.trim(),
        email: email.trim(),
        organization: organization.trim(),
        missionScope,
        message: message.trim(),
        createdAt: new Date().toISOString(),
      });
      localStorage.setItem("sainik_demo_requests", JSON.stringify(existing.slice(0, 20)));
    } catch {
      // Ignore storage quota errors
    }

    setSubmittedRef(refId);
    setFullName("");
    setEmail("");
    setOrganization("");
    setMessage("");
    setTouched({});
  };

  return (
    <div className="min-h-screen bg-[#080A09] text-[#E7EBDD]">
      {/* Fixed Architectural Header */}
      <header className="sticky top-0 z-40 border-b border-[#232B26] bg-[#080A09]/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1360px] items-center justify-between px-5 sm:px-10">
          <a href="#top" className="flex items-center gap-3">
            <span className="flex h-8 w-8 items-center justify-center border border-[#79845A]/50 bg-[#151B17] text-[#79845A]">
              <Shield className="h-4 w-4" />
            </span>
            <span className="font-display text-sm font-bold tracking-[0.14em] text-[#E7EBDD]">
              SAINIK OS
            </span>
          </a>

          <nav
            aria-label="Product sections"
            className="hidden items-center gap-7 text-xs font-medium uppercase tracking-[0.14em] text-[#A7B09F] lg:flex"
          >
            <a href="#cycle" className="transition hover:text-[#E7EBDD]">
              Cycle
            </a>
            <a href="#command" className="transition hover:text-[#E7EBDD]">
              Command
            </a>
            <a href="#geospatial" className="transition hover:text-[#E7EBDD]">
              Geospatial
            </a>
            <a href="#field-ops" className="transition hover:text-[#E7EBDD]">
              Field Ops
            </a>
            <a href="#intelligence" className="transition hover:text-[#E7EBDD]">
              Intelligence
            </a>
            <a href="#modules" className="transition hover:text-[#E7EBDD]">
              Modules
            </a>
            <a href="#contact" className="transition hover:text-[#E7EBDD]">
              Contact
            </a>
          </nav>

          <div className="flex items-center gap-3">
            <Link
              to={portalTarget}
              className="inline-flex items-center gap-2 border border-[#79845A] bg-[#79845A] px-4 py-2 font-mono-tech text-xs font-semibold uppercase tracking-wider text-[#080A09] transition hover:bg-[#D6BA82]"
            >
              <Lock className="h-3.5 w-3.5" />
              {token ? "Open Portal" : "Command Portal"}
            </Link>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              className="border border-[#2B352E] p-2 text-[#A7B09F] lg:hidden"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <nav className="border-t border-[#232B26] bg-[#0B0E0C] px-5 py-4 lg:hidden">
            <div className="flex flex-col gap-3 text-xs uppercase tracking-widest text-[#A7B09F]">
              <a href="#cycle" onClick={() => setMobileMenuOpen(false)}>Operational Cycle</a>
              <a href="#command" onClick={() => setMobileMenuOpen(false)}>Commander Suite</a>
              <a href="#geospatial" onClick={() => setMobileMenuOpen(false)}>Geospatial &amp; 3D</a>
              <a href="#field-ops" onClick={() => setMobileMenuOpen(false)}>Offline Field Ops</a>
              <a href="#intelligence" onClick={() => setMobileMenuOpen(false)}>Intelligence &amp; RBAC</a>
              <a href="#contact" onClick={() => setMobileMenuOpen(false)}>Request Demo</a>
            </div>
          </nav>
        )}
      </header>

      {/* HERO SECTION (Palantir Gotham + Anduril inspired) */}
      <section
        id="top"
        className="relative flex min-h-[88vh] flex-col justify-between overflow-hidden border-b border-[#232B26] bg-[#080A09]"
      >
        <HeroOrbitalCanvas paused={motionPaused} />

        {/* Subtle radial vignette for contrast */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_20%,#080A09_85%)]"
        />

        {/* Top Hero Micro-Telemetry */}
        <div className="relative z-10 mx-auto flex w-full max-w-[1360px] flex-wrap items-center justify-between gap-4 px-5 pt-8 sm:px-10">
          <div className="font-mono-tech flex items-center gap-3 text-[11px] uppercase tracking-[0.2em] text-[#A7B09F]">
            <span className="h-2 w-2 bg-[#79845A]" />
            <span>YOU ARE ENTERING TACTICAL COMMAND SUITE</span>
          </div>
          <button
            type="button"
            onClick={() => setMotionPaused((p) => !p)}
            className="inline-flex items-center gap-1.5 border border-[#2B352E] bg-[#101412]/90 px-3 py-1 font-mono-tech text-[10px] uppercase tracking-wider text-[#A7B09F] hover:border-[#79845A] hover:text-[#E7EBDD]"
          >
            {motionPaused ? (
              <>
                <Play className="h-3 w-3" /> Resume 3D Orbit
              </>
            ) : (
              <>
                <Pause className="h-3 w-3" /> Pause 3D Orbit
              </>
            )}
          </button>
        </div>

        {/* Center Hero Display Typography */}
        <div className="relative z-10 mx-auto my-auto w-full max-w-[1360px] px-5 py-14 sm:px-10">
          <p className="font-mono-tech mb-4 text-xs uppercase tracking-[0.25em] text-[#79845A]">
            OPERATING SYSTEM FOR TACTICAL ASSET &amp; GEOSPATIAL DECISION-MAKING
          </p>
          <h1 className="font-display text-6xl font-bold leading-[0.9] tracking-[-0.04em] text-[#E7EBDD] sm:text-8xl lg:text-[9.5rem]">
            SAINIK OS
          </h1>
          <div className="mt-8 grid grid-cols-1 gap-8 border-t border-[#232B26] pt-8 lg:grid-cols-12 lg:items-end">
            <p className="text-base leading-relaxed text-[#C4CCC0] lg:col-span-6 sm:text-lg">
              Enterprise-grade command, India-wide geospatial intelligence, GeoTwin 3D
              visualization, and offline-first field operations unified into a single
              zero-trust platform.
            </p>
            <div className="flex flex-wrap items-center gap-4 lg:col-span-6 lg:justify-end">
              <a
                href="#command"
                className="inline-flex items-center gap-2 border border-[#344238] bg-[#131815] px-6 py-3.5 font-mono-tech text-xs uppercase tracking-wider text-[#E7EBDD] transition hover:border-[#79845A]"
              >
                Explore Platform <ArrowRight className="h-3.5 w-3.5" />
              </a>
              <Link
                to={portalTarget}
                className="inline-flex items-center gap-2 bg-[#E7EBDD] px-6 py-3.5 font-mono-tech text-xs font-semibold uppercase tracking-wider text-[#080A09] transition hover:bg-[#D6BA82]"
              >
                {token ? "Enter Command Portal" : "Commander / Admin Login"}
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </div>

        {/* Bottom Spec Strip */}
        <div className="relative z-10 border-t border-[#232B26] bg-[#0B0E0C]/90">
          <div className="mx-auto grid max-w-[1360px] grid-cols-2 divide-x divide-[#232B26] px-5 sm:grid-cols-4 sm:px-10">
            {[
              ["GEOSPATIAL", "India-Wide MapLibre + CesiumJS"],
              ["FIELD EDGE", "IndexedDB Atomic Outbox Sync"],
              ["INTELLIGENCE", "Readiness & Anomaly Detection"],
              ["SECURITY", "JWT + TOTP MFA + Audit Chain"],
            ].map(([k, v]) => (
              <div key={k} className="px-4 py-3.5 first:pl-0">
                <p className="font-mono-tech text-[10px] uppercase tracking-[0.2em] text-[#79845A]">
                  {k}
                </p>
                <p className="mt-1 text-xs font-medium text-[#E7EBDD]">{v}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* OPERATIONAL CYCLE TRIPTYCH (Anduril Lattice style in Stone #EAEAE4) */}
      <section id="cycle" className="border-b border-[#C8C8C0] bg-[#EAEAE4] text-[#101311]">
        <div className="mx-auto max-w-[1360px] px-5 py-20 sm:px-10 sm:py-28">
          <div className="mb-12 flex flex-col justify-between gap-6 border-b border-[#C8C8C0] pb-8 lg:flex-row lg:items-end">
            <div>
              <p className="font-mono-tech text-xs uppercase tracking-[0.22em] text-[#4D5742]">
                OPERATIONAL ARCHITECTURE
              </p>
              <h2 className="font-display mt-3 text-4xl font-bold tracking-tight sm:text-6xl">
                ACCELERATE COMMAND CYCLES
              </h2>
            </div>
            <p className="max-w-md text-sm leading-relaxed text-[#3D433C]">
              From disconnected forward technicians to sector commanders, SAINIK OS
              compresses telemetry, fault triage, and readiness planning into one
              verifiable loop.
            </p>
          </div>

          <div className="grid grid-cols-1 divide-y divide-[#C8C8C0] border border-[#C8C8C0] lg:grid-cols-3 lg:divide-x lg:divide-y-0">
            {[
              {
                num: "01",
                title: "Understand",
                body: "Ingest live fleet positions, India-wide geospatial AOIs, depot inventory levels, and field fault reports into a single operational picture.",
                pattern: "dots",
              },
              {
                num: "02",
                title: "Decide",
                body: "Evaluate asset risk scores, run What-If readiness simulations, and compute multi-day GO / CAUTION / NO-GO force posture verdicts.",
                pattern: "wave",
              },
              {
                num: "03",
                title: "Act",
                body: "Authorize depot maintenance, dispatch repairs, and synchronize edge reports automatically with idempotent conflict protection.",
                pattern: "radar",
              },
            ].map((col) => (
              <div key={col.num} className="flex flex-col justify-between bg-[#F3F3EE] p-7">
                <div>
                  <div className="mb-5 flex items-center justify-between border-b border-[#D5D5CD] pb-3">
                    <span className="font-mono-tech text-xs font-semibold text-[#4D5742]">
                      {col.num}
                    </span>
                    <span className="font-mono-tech text-[10px] uppercase tracking-widest text-[#686E66]">
                      PHASE {col.num}
                    </span>
                  </div>
                  {/* Geometric Telemetry Header */}
                  <div className="mb-6 flex h-24 items-center justify-center border border-[#D5D5CD] bg-[#101311] p-3">
                    {col.pattern === "dots" && (
                      <div className="grid grid-cols-10 gap-1.5 opacity-85">
                        {Array.from({ length: 30 }).map((_, idx) => (
                          <span
                            key={idx}
                            className={`h-1.5 w-1.5 ${
                              idx % 7 === 0
                                ? "bg-[#D5A441]"
                                : idx % 5 === 0
                                ? "bg-[#79845A]"
                                : "bg-[#344238]"
                            }`}
                          />
                        ))}
                      </div>
                    )}
                    {col.pattern === "wave" && (
                      <div className="flex items-end gap-1.5">
                        {[24, 48, 36, 60, 42, 68, 30, 52, 64, 38, 44, 28].map((h, idx) => (
                          <span
                            key={idx}
                            style={{ height: `${h}%` }}
                            className={`w-2 ${
                              idx === 5 ? "bg-[#D5A441]" : "bg-[#79845A]"
                            }`}
                          />
                        ))}
                      </div>
                    )}
                    {col.pattern === "radar" && (
                      <div className="relative flex h-16 w-16 items-center justify-center rounded-full border border-[#79845A]/60">
                        <div className="h-9 w-9 rounded-full border border-[#79845A]/40" />
                        <span className="absolute h-2 w-2 rounded-full bg-[#D5A441]" />
                      </div>
                    )}
                  </div>
                  <h3 className="font-display text-2xl font-semibold tracking-tight">
                    {col.title}
                  </h3>
                  <p className="mt-3 text-sm leading-relaxed text-[#3D433C]">
                    {col.body}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* VIDEO STORYTELLING SECTIONS (Real SAINIK OS Recordings) */}
      <div id="command">
        <ShowcaseVideoFrame
          index="01"
          eyebrow="COMMANDER SUITE · ASSET REGISTRY · REPORTING"
          title="Command & Fleet Readiness"
          description="Live operational telemetry across every unit, asset, and depot. Commanders monitor fleet readiness percentages, inspect top-risk platforms, manage inventory spares, and export SHA-256 verified CSV/PDF reports."
          videoSrc="/media/commander-ops.mp4"
          posterSrc="/media/commander-ops-poster.jpg"
          theme="dark"
          highlights={[
            "Real-time operational, faulty, and maintenance KPI breakdowns",
            "Complete fleet registry with QR identity generation & versioned updates",
            "PostgreSQL-computed readiness exports with tamper-evident audit chain",
          ]}
          specs={[
            { label: "Modules Covered", value: "Dashboard, Assets, Inventory, Reports" },
            { label: "Offline Support", value: "Cached IndexedDB snapshots with explicit banner" },
            { label: "Export Formats", value: "CSV (Assets, Faults, Inventory, Audit) & PDF" },
            { label: "Access Control", value: "Commander RBAC for mutations & audit trail" },
          ]}
        />
      </div>

      <div id="geospatial">
        <ShowcaseVideoFrame
          index="02"
          eyebrow="INDIA-WIDE GIS · GEOTWIN 3D MAPPING"
          title="Geospatial Intelligence & 3D Twin"
          description="Explore the entire Indian theater from Kashmir to Kanyakumari on an interactive MapLibre GL JS canvas enhanced with GeoTwin hybrid imagery, Terrarium 3D terrain elevation, CesiumJS 3D Globe, and Three.js tactical meshes."
          videoSrc="/media/geospatial-india.mp4"
          posterSrc="/media/geospatial-india-poster.jpg"
          theme="stone"
          highlights={[
            "India-wide default view with instant state & city tactical jump selector",
            "GeoTwin Hybrid (Satellite + Roads + Labels), OSM, OpenTopoMap & 3D DEM Terrain",
            "Polygon/Box AOI drawing with TerraDraw and multi-engine 2D / 3D Globe / 3D Mesh",
          ]}
          specs={[
            { label: "2D Engine", value: "MapLibre GL JS + TerraDraw AOI Geometry" },
            { label: "3D Engines", value: "CesiumJS Orbital Globe & Three.js Tactical Mesh" },
            { label: "Tile Providers", value: "OpenStreetMap, Esri World Imagery, AWS Terrarium DEM" },
            { label: "Resilience", value: "Tile error recovery + fallback + cached AOI/asset overlay" },
          ]}
        />
      </div>

      <div id="field-ops">
        <ShowcaseVideoFrame
          index="03"
          eyebrow="OFFLINE-FIRST EDGE · FAULT & MAINTENANCE OPS"
          title="Disconnected Field Operations"
          description="Forward technicians never lose a report when connectivity drops. Faults and photos are saved atomically in IndexedDB with unique operation IDs, editable locally while offline, and synchronized automatically on reconnect."
          videoSrc="/media/field-offline.mp4"
          posterSrc="/media/field-offline-poster.jpg"
          theme="dark"
          highlights={[
            "Atomic IndexedDB outbox (db.faults + db.outbox) with UUID op_id deduplication",
            "Clear 'Saved Offline — Pending Sync' status and inline editing before sync",
            "Survives page refresh and full browser restart; zero loss on failed sync",
          ]}
          specs={[
            { label: "Local Storage", value: "Dexie / IndexedDB (sainik_os_offline_db)" },
            { label: "Sync Engine", value: "FIFO batch push with exponential backoff & conflict resolution" },
            { label: "Duplicate Guard", value: "Server-side ProcessedOperation op_id idempotency" },
            { label: "PWA Runtime", value: "Workbox Service Worker precache + NavigationRoute" },
          ]}
        />
      </div>

      <div id="intelligence">
        <ShowcaseVideoFrame
          index="04"
          eyebrow="READINESS PLANNER · ASSISTANT · ZERO-TRUST SECURITY"
          title="Predictive Intelligence & Security"
          description="Plan multi-day force deployments with GO/CAUTION/NO-GO verdicts, run non-destructive What-If simulations, scan telemetry anomalies with IsolationForest, and enforce TOTP MFA and SHA-256 audit verification."
          videoSrc="/media/intelligence-security.mp4"
          posterSrc="/media/intelligence-security-poster.jpg"
          theme="stone"
          highlights={[
            "Advisory Readiness Planner & What-If simulator with zero database mutation",
            "Telemetry anomaly scanning & SHA-256 hash-chained audit logs",
            "Strict JWT authentication, TOTP MFA, and Commander vs Technician RBAC",
          ]}
          specs={[
            { label: "Authentication", value: "HS256 JWT + Optional TOTP Multi-Factor Auth" },
            { label: "RBAC Roles", value: "Commander (Full Command) / Technician (Field Ops)" },
            { label: "Audit Integrity", value: "SHA-256 chained event ledger with verification" },
            { label: "AI & Analytics", value: "What-If Readiness, Anomaly Scan, Doctrine Q&A" },
          ]}
        />
      </div>

      {/* 11-MODULE CAPABILITIES MATRIX */}
      <section id="modules" className="border-b border-[#232B26] bg-[#080A09] text-[#E7EBDD]">
        <div className="mx-auto max-w-[1360px] px-5 py-20 sm:px-10 sm:py-28">
          <div className="mb-12 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="font-mono-tech text-xs uppercase tracking-[0.22em] text-[#79845A]">
                COMPLETE PLATFORM MATRIX
              </p>
              <h2 className="font-display mt-3 text-3xl font-bold tracking-tight sm:text-5xl">
                Every Module. Verified Architecture.
              </h2>
            </div>
            <p className="font-mono-tech text-xs text-[#A7B09F]">
              11 INTEGRATED MODULES · HONEST OFFLINE TIERING
            </p>
          </div>

          <div className="grid grid-cols-1 gap-px bg-[#232B26] border border-[#232B26] sm:grid-cols-2 lg:grid-cols-3">
            {MODULES_MATRIX.map((mod) => (
              <div key={mod.code} className="flex flex-col justify-between bg-[#0B0E0C] p-6">
                <div>
                  <div className="mb-4 flex items-center justify-between">
                    <span className="font-mono-tech text-xs text-[#79845A]">
                      [{mod.code}]
                    </span>
                    <span
                      className={`font-mono-tech border px-2 py-0.5 text-[10px] ${
                        mod.tier === "FULLY OFFLINE"
                          ? "border-[#526B45] bg-[#526B45]/20 text-[#9FD18B]"
                          : mod.tier === "PARTIALLY OFFLINE"
                          ? "border-[#D5A441]/50 bg-[#D5A441]/10 text-[#D5A441]"
                          : "border-[#344238] bg-[#151B17] text-[#A7B09F]"
                      }`}
                    >
                      {mod.tier}
                    </span>
                  </div>
                  <h3 className="font-display text-lg font-semibold text-[#E7EBDD]">
                    {mod.name}
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-[#A7B09F]">
                    {mod.summary}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CONTACT & DEMO REQUEST SECTION */}
      <section id="contact" className="border-b border-[#C8C8C0] bg-[#EAEAE4] text-[#101311]">
        <div className="mx-auto max-w-[1360px] px-5 py-20 sm:px-10 sm:py-28">
          <div className="grid grid-cols-1 gap-12 lg:grid-cols-12">
            <div className="lg:col-span-5 space-y-6">
              <p className="font-mono-tech text-xs uppercase tracking-[0.22em] text-[#4D5742]">
                DEPLOYMENT &amp; ACCESS INQUIRIES
              </p>
              <h2 className="font-display text-3xl font-bold tracking-tight sm:text-5xl">
                Request Command Demo
              </h2>
              <p className="text-sm leading-relaxed text-[#3D433C]">
                Public visitors cannot access operational telemetry or internal APIs.
                Authorized commanders and technicians sign in via the encrypted Command
                Portal. Submit a request below for evaluation credentials or deployment
                briefings.
              </p>

              <div className="space-y-3 border-t border-[#C8C8C0] pt-6 text-xs text-[#2A2F2A]">
                <p className="font-mono-tech uppercase tracking-wider text-[#4D5742]">
                  Direct Channels
                </p>
                <p>Command Operations: command@sainikos.local</p>
                <p>
                  Existing Operators:{" "}
                  <Link
                    to={portalTarget}
                    className="font-semibold underline underline-offset-4 hover:text-[#4D5742]"
                  >
                    Proceed to Secure Command Portal
                  </Link>
                </p>
              </div>
            </div>

            <div className="lg:col-span-7">
              <form
                onSubmit={handleContactSubmit}
                noValidate
                aria-labelledby="contact-form-heading"
                className="border border-[#B8B8AF] bg-[#F4F4EF] p-6 sm:p-8"
              >
                <h3 id="contact-form-heading" className="font-display mb-6 text-xl font-semibold">
                  Operational Evaluation Request
                </h3>

                {submittedRef && (
                  <div
                    role="status"
                    aria-live="polite"
                    className="mb-6 flex items-start gap-3 border border-[#526B45] bg-[#526B45]/10 p-4 text-sm text-[#101311]"
                  >
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#526B45]" />
                    <div>
                      <p className="font-semibold">
                        Request Logged — Reference {submittedRef}
                      </p>
                      <p className="mt-1 text-xs text-[#3D433C]">
                        Your evaluation request has been recorded locally. For immediate
                        access, authorized operators may proceed to the Command Portal.
                      </p>
                    </div>
                  </div>
                )}

                {formError && (
                  <div
                    role="alert"
                    className="mb-6 border border-[#C65B50] bg-[#C65B50]/10 p-3 text-xs font-medium text-[#9B2C22]"
                  >
                    {formError}
                  </div>
                )}

                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="contact-name"
                      className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#2A2F2A]"
                    >
                      Full Name <span aria-hidden="true">*</span>
                    </label>
                    <input
                      id="contact-name"
                      name="fullName"
                      type="text"
                      required
                      autoComplete="name"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      onBlur={() => setTouched((t) => ({ ...t, fullName: true }))}
                      aria-invalid={Boolean(nameError)}
                      aria-describedby={nameError ? "contact-name-err" : undefined}
                      className="min-h-[44px] w-full border border-[#B8B8AF] bg-white px-3 py-2 text-sm text-[#101311] focus:border-[#4D5742] focus:outline-none"
                    />
                    {nameError && (
                      <p id="contact-name-err" className="mt-1 text-xs text-[#9B2C22]">
                        {nameError}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="contact-email"
                      className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#2A2F2A]"
                    >
                      Work / Command Email <span aria-hidden="true">*</span>
                    </label>
                    <input
                      id="contact-email"
                      name="email"
                      type="email"
                      required
                      autoComplete="email"
                      spellCheck={false}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      onBlur={() => setTouched((t) => ({ ...t, email: true }))}
                      aria-invalid={Boolean(emailError)}
                      aria-describedby={emailError ? "contact-email-err" : undefined}
                      className="min-h-[44px] w-full border border-[#B8B8AF] bg-white px-3 py-2 text-sm text-[#101311] focus:border-[#4D5742] focus:outline-none"
                    />
                    {emailError && (
                      <p id="contact-email-err" className="mt-1 text-xs text-[#9B2C22]">
                        {emailError}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="contact-org"
                      className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#2A2F2A]"
                    >
                      Unit / Organization
                    </label>
                    <input
                      id="contact-org"
                      name="organization"
                      type="text"
                      autoComplete="organization"
                      value={organization}
                      onChange={(e) => setOrganization(e.target.value)}
                      className="min-h-[44px] w-full border border-[#B8B8AF] bg-white px-3 py-2 text-sm text-[#101311] focus:border-[#4D5742] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="contact-scope"
                      className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#2A2F2A]"
                    >
                      Primary Interest
                    </label>
                    <select
                      id="contact-scope"
                      name="missionScope"
                      value={missionScope}
                      onChange={(e) => setMissionScope(e.target.value)}
                      className="min-h-[44px] w-full border border-[#B8B8AF] bg-white px-3 py-2 text-sm text-[#101311] focus:border-[#4D5742] focus:outline-none"
                    >
                      <option>Command &amp; Control Evaluation</option>
                      <option>India Geospatial &amp; GeoTwin 3D</option>
                      <option>Offline-First Field Operations</option>
                      <option>Security, RBAC &amp; Audit Deployment</option>
                    </select>
                  </div>
                </div>

                <div className="mt-5">
                  <label
                    htmlFor="contact-message"
                    className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#2A2F2A]"
                  >
                    Operational Requirements <span aria-hidden="true">*</span>
                  </label>
                  <textarea
                    id="contact-message"
                    name="message"
                    rows={4}
                    required
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    onBlur={() => setTouched((t) => ({ ...t, message: true }))}
                    aria-invalid={Boolean(msgError)}
                    aria-describedby={msgError ? "contact-msg-err" : undefined}
                    className="w-full border border-[#B8B8AF] bg-white px-3 py-2 text-sm text-[#101311] focus:border-[#4D5742] focus:outline-none"
                  />
                  {msgError && (
                    <p id="contact-msg-err" className="mt-1 text-xs text-[#9B2C22]">
                      {msgError}
                    </p>
                  )}
                </div>

                <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
                  <button
                    type="submit"
                    className="inline-flex min-h-[44px] items-center gap-2 bg-[#101311] px-6 py-3 font-mono-tech text-xs font-semibold uppercase tracking-wider text-[#EAEAE4] transition hover:bg-[#3F4A32]"
                  >
                    Submit Evaluation Request <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                  <span className="font-mono-tech text-[11px] text-[#555B54]">
                    PROTECTED PORTAL ACCESS REQUIRES AUTHORIZED CREDENTIALS
                  </span>
                </div>
              </form>
            </div>
          </div>
        </div>
      </section>

      {/* MONOLITHIC DARK FOOTER */}
      <footer className="bg-[#050706] text-[#A7B09F]">
        <div className="mx-auto max-w-[1360px] px-5 py-16 sm:px-10">
          <div className="grid grid-cols-1 gap-10 border-b border-[#1D241F] pb-12 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <div className="flex items-center gap-2.5 text-[#E7EBDD]">
                <Shield className="h-4 w-4 text-[#79845A]" />
                <span className="font-display text-sm font-bold tracking-[0.14em]">
                  SAINIK OS
                </span>
              </div>
              <p className="mt-3 text-xs leading-relaxed">
                Tactical asset management, India-wide geospatial intelligence, and
                offline-first field operations.
              </p>
            </div>
            <div>
              <p className="font-mono-tech mb-3 text-[11px] uppercase tracking-widest text-[#E7EBDD]">
                Platform
              </p>
              <ul className="space-y-2 text-xs">
                <li><a href="#command" className="hover:text-[#E7EBDD]">Commander Suite</a></li>
                <li><a href="#geospatial" className="hover:text-[#E7EBDD]">India GIS &amp; GeoTwin 3D</a></li>
                <li><a href="#field-ops" className="hover:text-[#E7EBDD]">Offline Field Ops</a></li>
                <li><a href="#intelligence" className="hover:text-[#E7EBDD]">Intelligence &amp; Security</a></li>
              </ul>
            </div>
            <div>
              <p className="font-mono-tech mb-3 text-[11px] uppercase tracking-widest text-[#E7EBDD]">
                Security &amp; Access
              </p>
              <ul className="space-y-2 text-xs">
                <li><Link to={portalTarget} className="hover:text-[#E7EBDD]">Command Portal Login</Link></li>
                <li><a href="#modules" className="hover:text-[#E7EBDD]">RBAC &amp; Offline Matrix</a></li>
                <li><a href="#contact" className="hover:text-[#E7EBDD]">Request Evaluation</a></li>
              </ul>
            </div>
            <div>
              <p className="font-mono-tech mb-3 text-[11px] uppercase tracking-widest text-[#E7EBDD]">
                Contact
              </p>
              <p className="text-xs">command@sainikos.local</p>
              <p className="mt-2 font-mono-tech text-[10px] text-[#79845A]">
                ALL INTERNAL ROUTES PROTECTED BY JWT + RBAC
              </p>
            </div>
          </div>
          <div className="mt-8 flex flex-wrap items-center justify-between gap-4 text-[11px]">
            <p>© {new Date().getFullYear()} SAINIK OS. All rights reserved.</p>
            <p className="font-mono-tech">PRIVATE PORTAL BOUNDARY ENFORCED</p>
          </div>
        </div>
      </footer>
    </div>
  );
};
