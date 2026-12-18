import React from "react";
import { PublicLayout } from "../../components/PublicLayout";
import { PageHero } from "../../components/PageHero";
import { ShowcaseVideoFrame } from "../../components/ShowcaseVideoFrame";
import { ScrollReveal } from "../../components/MotionPrimitives";

const MODULES_MATRIX = [
  { code: "01", name: "Commander Dashboard", tier: "PARTIALLY OFFLINE", summary: "Live fleet readiness KPIs, status charts, and top-risk asset telemetry." },
  { code: "02", name: "India-Wide GIS & GeoTwin 3D", tier: "PARTIALLY OFFLINE", summary: "MapLibre India overview, Esri Hybrid/Terrain, 3D Terrarium DEM, CesiumJS Globe & Three.js Mesh." },
  { code: "03", name: "Asset Management", tier: "PARTIALLY OFFLINE", summary: "Tactical fleet registry, QR identity tags, unit assignments, and versioned tracking." },
  { code: "04", name: "Offline-First Field Reporting", tier: "FULLY OFFLINE", summary: "Atomic IndexedDB outbox, photo queue, local editing, and idempotent auto-sync." },
  { code: "05", name: "Fault Management", tier: "PARTIALLY OFFLINE", summary: "Severity triage, commander resolution workflows, and live operator alerts." },
  { code: "06", name: "Inventory & Spares", tier: "PARTIALLY OFFLINE", summary: "Depot stock tracking, issue/return ledger, spare-parts radar, and demand forecast." },
  { code: "07", name: "Maintenance Operations", tier: "PARTIALLY OFFLINE", summary: "Commander-authorized depot repairs, fault linkage, and readiness restoration." },
  { code: "08", name: "Readiness Planner", tier: "ONLINE REQUIRED", summary: "Multi-day force requirement modeling with GO / CAUTION / NO-GO verdicts." },
  { code: "09", name: "Maintenance Assistant", tier: "ONLINE REQUIRED", summary: "Grounded doctrine Q&A and zero-mutation What-If readiness simulation." },
  { code: "10", name: "Security & Anomalies", tier: "PARTIALLY OFFLINE", summary: "SHA-256 tamper-evident audit chain, TOTP MFA, and IsolationForest anomaly scans." },
  { code: "11", name: "Reports & Exports", tier: "PARTIALLY OFFLINE", summary: "PostgreSQL-computed readiness summaries, CSV/PDF exports, and audit verification." },
];

export const PlatformPage: React.FC = () => {
  return (
    <PublicLayout>
      <PageHero
        index="01"
        eyebrow="PLATFORM OVERVIEW"
        title="Unified Tactical Command Architecture"
        subtitle="SAINIK OS connects forward technicians, depot logistics, geospatial intelligence, and sector commanders on a single FastAPI + PostgreSQL + IndexedDB backbone."
        ctaLabel="Request Command Demo"
        ctaTo="/contact"
      />

      <ShowcaseVideoFrame
        index="01A"
        eyebrow="LIVE CAPTURE · COMMANDER OPERATIONS"
        title="Commander Suite & Fleet Readiness"
        description="Monitor operational availability, inspect top-risk units, audit spare-part readiness, and export verified CSV/PDF reports."
        videoSrc="/media/commander-ops.mp4"
        posterSrc="/media/commander-ops-poster.jpg"
        theme="stone"
        highlights={[
          "Real-time operational, faulty, and maintenance fleet KPIs",
          "Versioned asset registry with QR identity generation",
          "PostgreSQL-computed readiness summaries & SHA-256 audit exports",
        ]}
        specs={[
          { label: "Frontend Stack", value: "React 18 + TypeScript + Tailwind + Vite PWA" },
          { label: "Backend Stack", value: "FastAPI + SQLAlchemy + PostgreSQL" },
          { label: "Offline Layer", value: "Workbox Service Worker + Dexie IndexedDB" },
          { label: "Security Model", value: "HS256 JWT + TOTP MFA + Commander RBAC" },
        ]}
      />

      <section className="border-b border-[#232B26] bg-[#080A09] text-[#E7EBDD]">
        <div className="mx-auto max-w-[1360px] px-5 py-20 sm:px-10">
          <p className="font-mono-tech mb-3 text-xs uppercase tracking-[0.22em] text-[#79845A]">
            11 INTEGRATED MODULES
          </p>
          <h2 className="font-display mb-10 text-3xl font-bold sm:text-5xl">
            Honest Offline &amp; Online Capability Matrix
          </h2>
          <div className="grid grid-cols-1 gap-px border border-[#232B26] bg-[#232B26] sm:grid-cols-2 lg:grid-cols-3">
            {MODULES_MATRIX.map((mod, i) => (
              <ScrollReveal key={mod.code} delayMs={(i % 3) * 60}>
                <div className="h-full bg-[#0B0E0C] p-6">
                  <div className="mb-3 flex items-center justify-between">
                    <span className="font-mono-tech text-xs text-[#79845A]">[{mod.code}]</span>
                    <span className="font-mono-tech border border-[#344238] px-2 py-0.5 text-[10px] text-[#A7B09F]">
                      {mod.tier}
                    </span>
                  </div>
                  <h3 className="font-display text-lg font-semibold">{mod.name}</h3>
                  <p className="mt-2 text-xs leading-relaxed text-[#A7B09F]">{mod.summary}</p>
                </div>
              </ScrollReveal>
            ))}
          </div>
        </div>
      </section>
    </PublicLayout>
  );
};
