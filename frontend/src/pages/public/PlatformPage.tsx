import React from "react";
import { Play } from "lucide-react";
import { PublicLayout } from "../../components/PublicLayout";
import { PageHero } from "../../components/PageHero";
import { ScrollReveal } from "../../components/MotionPrimitives";
import { TacticalButton3D, TiltCard3D } from "../../components/Tactical3D";
import { ArrowMatrixGrid, ChamferedCard3D, ScrambleText } from "../../components/DefenseVisuals3D";

const MODULES_MATRIX = [
  { code: "01", name: "Commander Dashboard", tier: "PARTIALLY OFFLINE", kv: "KPIs + Risk Telemetry", summary: "Live fleet readiness KPIs, status charts, and top-risk asset telemetry." },
  { code: "02", name: "India-Wide GIS & GeoTwin 3D", tier: "PARTIALLY OFFLINE", kv: "MapLibre + Cesium + Three.js", summary: "MapLibre India overview, Esri Hybrid/Terrain, 3D Terrarium DEM, CesiumJS Globe & Three.js Mesh." },
  { code: "03", name: "Asset Management", tier: "PARTIALLY OFFLINE", kv: "Versioned + QR Tags", summary: "Tactical fleet registry, QR identity tags, unit assignments, and versioned tracking." },
  { code: "04", name: "Offline-First Field Reporting", tier: "FULLY OFFLINE", kv: "Dexie + FIFO op_id", summary: "Atomic IndexedDB outbox, photo queue, local editing, and idempotent auto-sync." },
  { code: "05", name: "Fault Management", tier: "PARTIALLY OFFLINE", kv: "Low → Critical Triage", summary: "Severity triage, commander resolution workflows, and live operator alerts." },
  { code: "06", name: "Inventory & Spares", tier: "PARTIALLY OFFLINE", kv: "Unit-Scoped Stock", summary: "Depot stock tracking, issue/return ledger, spare-parts radar, and demand forecast." },
  { code: "07", name: "Maintenance Operations", tier: "PARTIALLY OFFLINE", kv: "Commander Authorized", summary: "Commander-authorized depot repairs, fault linkage, and readiness restoration." },
  { code: "08", name: "Readiness Planner", tier: "ONLINE REQUIRED", kv: "GO / CAUTION / NO-GO", summary: "Multi-day force requirement modeling with GO / CAUTION / NO-GO verdicts." },
  { code: "09", name: "Maintenance Assistant", tier: "ONLINE REQUIRED", kv: "TF-IDF RAG + What-If", summary: "Grounded doctrine Q&A and zero-mutation What-If readiness simulation." },
  { code: "10", name: "Security & Anomalies", tier: "PARTIALLY OFFLINE", kv: "SHA-256 + TOTP MFA", summary: "SHA-256 tamper-evident audit chain, TOTP MFA, and IsolationForest anomaly scans." },
  { code: "11", name: "Reports & Exports", tier: "PARTIALLY OFFLINE", kv: "5 CSV + PDF Briefs", summary: "PostgreSQL-computed readiness summaries, CSV/PDF exports, and audit verification." },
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

      {/* 3D Architecture Showcase Card */}
      <section className="border-b border-[#C8C8C0] bg-[#EAEAE4] text-[#101311]">
        <div className="mx-auto max-w-[1360px] px-5 py-16 sm:px-10">
          <TiltCard3D variant="stone" intensity={4} className="border border-[#B8B8AF] bg-[#F4F4EF] p-8">
            <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
              <div className="lg:col-span-6">
                <p className="font-mono-tech text-xs uppercase tracking-[0.2em] text-[#4D5742]">
                  01A · COMMANDER SUITE &amp; TELEMETRY
                </p>
                <h2 className="font-display mt-2 text-3xl font-bold">
                  Real-Time Fleet Readiness &amp; Verified Exports
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-[#3D433C]">
                  Monitor operational availability, inspect top-risk units, audit spare-part readiness,
                  and export verified CSV/PDF reports—built on React 18, FastAPI, PostgreSQL, and Dexie IndexedDB.
                </p>
                <div className="mt-6 flex flex-wrap gap-3">
                  <TacticalButton3D to="/media" variant="olive">
                    <Play className="h-3.5 w-3.5" /> Watch Master Walkthrough
                  </TacticalButton3D>
                  <TacticalButton3D to="/login" variant="ghost">
                    Enter Dashboard
                  </TacticalButton3D>
                </div>
              </div>
              <div className="lg:col-span-6">
                <img
                  src="/media/screens/dashboard.jpg"
                  alt="SAINIK OS Commander Dashboard"
                  loading="lazy"
                  width={1280}
                  height={720}
                  className="aspect-video w-full border border-[#101311] object-cover"
                />
              </div>
            </div>
          </TiltCard3D>
        </div>
      </section>

      <section className="border-b border-[#232B26] bg-[#080A09] text-[#E7EBDD]">
        <div className="mx-auto max-w-[1360px] px-5 py-20 sm:px-10">
          <p className="font-mono-tech mb-3 text-xs uppercase tracking-[0.22em] text-[#79845A]">
            11 INTEGRATED MODULES
          </p>
          <h2 className="font-display mb-10 text-3xl font-bold sm:text-5xl">
            Honest Offline &amp; Online Capability Matrix
          </h2>
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {MODULES_MATRIX.map((mod, i) => {
              const modes = ["uplink", "flow", "radial", "mesh", "lock", "pulse"] as const;
              return (
                <ScrollReveal key={mod.code} delayMs={(i % 3) * 60}>
                  <ChamferedCard3D theme="dark" className="h-full">
                    <div className="flex h-full flex-col justify-between p-6">
                      <div>
                        <div className="mb-3 flex items-center justify-between">
                          <span className="font-mono-tech text-xs text-[#79845A]">[{mod.code}]</span>
                          <span className="font-mono-tech border border-[#344238] px-2 py-0.5 text-[10px] text-[#A7B09F]">
                            <ScrambleText text={mod.tier} />
                          </span>
                        </div>
                        <ArrowMatrixGrid mode={modes[i % modes.length]} />
                        <h3 className="font-display mt-4 text-lg font-semibold">{mod.name}</h3>
                        <p className="mt-2 text-xs leading-relaxed text-[#A7B09F]">{mod.summary}</p>
                      </div>
                      <p className="mt-4 border-t border-[#232B26] pt-3 font-mono-tech text-[10px] uppercase tracking-wider text-[#D6BA82]">
                        <ScrambleText text={mod.kv.toUpperCase()} />
                      </p>
                    </div>
                  </ChamferedCard3D>
                </ScrollReveal>
              );
            })}
          </div>
        </div>
      </section>
    </PublicLayout>
  );
};
