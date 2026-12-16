import React, { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ArrowUpRight, Pause, Play } from "lucide-react";
import { HeroOrbitalCanvas } from "../../components/HeroOrbitalCanvas";
import { PublicLayout } from "../../components/PublicLayout";
import { ShowcaseVideoFrame } from "../../components/ShowcaseVideoFrame";
import { useAuth } from "../../context/AuthContext";

const DOMAIN_PAGES = [
  {
    code: "01",
    title: "Platform Overview",
    to: "/platform",
    summary: "End-to-end command architecture, 11 integrated modules, and offline-first capability tiers.",
  },
  {
    code: "02",
    title: "Geospatial Intelligence",
    to: "/geospatial",
    summary: "India-wide MapLibre GL JS, GeoTwin Hybrid & Terrarium 3D DEM, CesiumJS Globe, and Three.js Mesh.",
  },
  {
    code: "03",
    title: "Field & Fleet Operations",
    to: "/operations",
    summary: "IndexedDB atomic outbox reporting, asset registry, fault triage, inventory, and maintenance ops.",
  },
  {
    code: "04",
    title: "AI & Intelligence",
    to: "/intelligence",
    summary: "Readiness Planner, grounded Maintenance Assistant, What-If simulator, and predictive asset risk.",
  },
  {
    code: "05",
    title: "Security & RBAC",
    to: "/security-overview",
    summary: "Zero-trust portal boundary, HS256 JWT, TOTP MFA, SHA-256 audit chain, and anomaly scans.",
  },
  {
    code: "06",
    title: "Media & Demonstrations",
    to: "/media",
    summary: "Real screen recordings and live-system captures across every SAINIK OS operational module.",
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

  return (
    <PublicLayout>
      {/* Full-Screen 3D Earth Hero */}
      <section className="relative flex min-h-[90vh] flex-col justify-between overflow-hidden border-b border-[#232B26] bg-[#080A09]">
        <HeroOrbitalCanvas paused={motionPaused} />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_18%,#080A09_88%)]"
        />

        <div className="relative z-10 mx-auto flex w-full max-w-[1360px] flex-wrap items-center justify-between gap-4 px-5 pt-8 sm:px-10">
          <div className="font-mono-tech flex items-center gap-3 text-[11px] uppercase tracking-[0.2em] text-[#A7B09F]">
            <span className="h-2 w-2 bg-[#79845A]" />
            <span>TACTICAL GEOSPATIAL INTELLIGENCE &amp; COMMAND SUITE</span>
          </div>
          <button
            type="button"
            onClick={() => setMotionPaused((p) => !p)}
            className="inline-flex items-center gap-1.5 border border-[#2B352E] bg-[#101412]/90 px-3 py-1 font-mono-tech text-[10px] uppercase tracking-wider text-[#A7B09F] hover:border-[#79845A] hover:text-[#E7EBDD]"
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

        <div className="relative z-10 mx-auto my-auto w-full max-w-[1360px] px-5 py-14 sm:px-10">
          <p className="font-mono-tech mb-4 text-xs uppercase tracking-[0.25em] text-[#79845A]">
            OPERATING SYSTEM FOR DISCONNECTED &amp; MULTI-DOMAIN COMMAND
          </p>
          <h1 className="font-display text-6xl font-bold leading-[0.9] tracking-[-0.04em] text-[#E7EBDD] sm:text-8xl lg:text-[9.5rem]">
            SAINIK OS
          </h1>
          <div className="mt-8 grid grid-cols-1 gap-8 border-t border-[#232B26] pt-8 lg:grid-cols-12 lg:items-end">
            <p className="text-base leading-relaxed text-[#C4CCC0] lg:col-span-6 sm:text-lg">
              Unify India-wide geospatial situational awareness, GeoTwin 3D terrain,
              fleet readiness analytics, and offline-first field reporting inside one
              verifiable command architecture.
            </p>
            <div className="flex flex-wrap items-center gap-4 lg:col-span-6 lg:justify-end">
              <Link
                to="/platform"
                className="inline-flex items-center gap-2 border border-[#344238] bg-[#131815] px-6 py-3.5 font-mono-tech text-xs uppercase tracking-wider text-[#E7EBDD] transition hover:border-[#79845A]"
              >
                Explore Platform <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <Link
                to={portalTarget}
                className="inline-flex items-center gap-2 bg-[#E7EBDD] px-6 py-3.5 font-mono-tech text-xs font-semibold uppercase tracking-wider text-[#080A09] transition hover:bg-[#D6BA82]"
              >
                {token ? "Open Command Portal" : "Commander Dashboard"}
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </div>

        <div className="relative z-10 border-t border-[#232B26] bg-[#0B0E0C]/90">
          <div className="mx-auto grid max-w-[1360px] grid-cols-2 divide-x divide-[#232B26] px-5 sm:grid-cols-4 sm:px-10">
            {[
              ["THEATER GIS", "India-Wide MapLibre + GeoTwin"],
              ["EDGE RESILIENCE", "IndexedDB Atomic Outbox Sync"],
              ["3D RECONSTRUCTION", "CesiumJS Globe & Three.js Mesh"],
              ["PORTAL SECURITY", "JWT + TOTP MFA + Audit Chain"],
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

      {/* Operational Cycle Triptych */}
      <section className="border-b border-[#C8C8C0] bg-[#EAEAE4] text-[#101311]">
        <div className="mx-auto max-w-[1360px] px-5 py-20 sm:px-10 sm:py-24">
          <div className="mb-12 flex flex-col justify-between gap-6 border-b border-[#C8C8C0] pb-8 lg:flex-row lg:items-end">
            <div>
              <p className="font-mono-tech text-xs uppercase tracking-[0.22em] text-[#4D5742]">
                COMMAND ARCHITECTURE
              </p>
              <h2 className="font-display mt-3 text-4xl font-bold tracking-tight sm:text-6xl">
                ACCELERATE DECISION CYCLES
              </h2>
            </div>
            <Link
              to="/platform"
              className="inline-flex items-center gap-2 font-mono-tech text-xs font-semibold uppercase tracking-wider text-[#101311] underline underline-offset-4 hover:text-[#4D5742]"
            >
              Inspect Full Architecture <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-1 divide-y divide-[#C8C8C0] border border-[#C8C8C0] lg:grid-cols-3 lg:divide-x lg:divide-y-0">
            {[
              {
                num: "01",
                title: "Understand",
                body: "Correlate live fleet telemetry, India-wide geospatial AOIs, depot spares, and forward technician fault reports in one unified picture.",
              },
              {
                num: "02",
                title: "Decide",
                body: "Run zero-mutation What-If readiness simulations, inspect predictive risk scores, and verify multi-day force posture verdicts.",
              },
              {
                num: "03",
                title: "Act",
                body: "Authorize depot maintenance, track repairs to completion, and synchronize edge reports automatically with idempotent op_id guards.",
              },
            ].map((col) => (
              <div key={col.num} className="bg-[#F3F3EE] p-8">
                <div className="mb-5 flex items-center justify-between border-b border-[#D5D5CD] pb-3">
                  <span className="font-mono-tech text-xs font-semibold text-[#4D5742]">
                    {col.num}
                  </span>
                  <span className="font-mono-tech text-[10px] uppercase tracking-widest text-[#686E66]">
                    PHASE {col.num}
                  </span>
                </div>
                <h3 className="font-display text-2xl font-semibold">{col.title}</h3>
                <p className="mt-3 text-sm leading-relaxed text-[#3D433C]">
                  {col.body}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Featured Live System Video */}
      <ShowcaseVideoFrame
        index="01"
        eyebrow="LIVE SYSTEM CAPTURE · GEOSPATIAL & COMMAND"
        title="India-Wide Geospatial Command"
        description="Explore SAINIK OS's integrated MapLibre GL JS India map, GeoTwin hybrid satellite layers, 3D Terrarium terrain, CesiumJS 3D Globe, and Three.js tactical mesh."
        videoSrc="/media/geospatial-india.mp4"
        posterSrc="/media/geospatial-india-poster.jpg"
        theme="dark"
        highlights={[
          "Default India-wide theater view with instant state & city jump navigation",
          "Esri Hybrid imagery, OpenStreetMap, OpenTopoMap & Terrarium 3D elevation",
          "TerraDraw polygon/box AOI capture and tile error recovery",
        ]}
        specs={[
          { label: "2D Engine", value: "MapLibre GL JS + TerraDraw" },
          { label: "3D Engines", value: "CesiumJS Globe + Three.js Mesh" },
          { label: "Default Extent", value: "All India (22.59°N, 78.96°E)" },
          { label: "Offline Cache", value: "Cached Assets & AOIs in IndexedDB" },
        ]}
      />

      {/* Multi-Page Domain Directory */}
      <section className="border-b border-[#C8C8C0] bg-[#EAEAE4] text-[#101311]">
        <div className="mx-auto max-w-[1360px] px-5 py-20 sm:px-10 sm:py-24">
          <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="font-mono-tech text-xs uppercase tracking-[0.22em] text-[#4D5742]">
                EXPLORE CAPABILITIES
              </p>
              <h2 className="font-display mt-2 text-3xl font-bold tracking-tight sm:text-5xl">
                Platform Modules &amp; Briefings
              </h2>
            </div>
            <Link
              to="/media"
              className="font-mono-tech text-xs uppercase tracking-wider text-[#101311] underline underline-offset-4"
            >
              View All Recordings &amp; Screenshots →
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-px border border-[#C8C8C0] bg-[#C8C8C0] sm:grid-cols-2 lg:grid-cols-3">
            {DOMAIN_PAGES.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className="group flex flex-col justify-between bg-[#F3F3EE] p-7 transition hover:bg-[#101311] hover:text-[#E7EBDD]"
              >
                <div>
                  <span className="font-mono-tech text-xs text-[#4D5742] group-hover:text-[#79845A]">
                    [{item.code}]
                  </span>
                  <h3 className="font-display mt-4 text-xl font-semibold">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-[#3D433C] group-hover:text-[#A7B09F]">
                    {item.summary}
                  </p>
                </div>
                <span className="mt-6 inline-flex items-center gap-1.5 font-mono-tech text-[11px] uppercase tracking-wider text-[#4D5742] group-hover:text-[#D6BA82]">
                  Open Briefing <ArrowRight className="h-3 w-3" />
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>
    </PublicLayout>
  );
};
