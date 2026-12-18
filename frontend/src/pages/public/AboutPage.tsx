import React from "react";
import { ArrowUpRight } from "lucide-react";
import { PublicLayout } from "../../components/PublicLayout";
import { PageHero } from "../../components/PageHero";
import { ScrollReveal } from "../../components/MotionPrimitives";
import { TacticalButton3D, TiltCard3D } from "../../components/Tactical3D";

export const AboutPage: React.FC = () => {
  return (
    <PublicLayout>
      <PageHero
        index="07"
        eyebrow="ABOUT SAINIK OS"
        title="Engineered for Contested, Disconnected Edge Operations"
        subtitle="SAINIK OS was built to bridge forward field technicians operating without reliable connectivity and sector commanders requiring verified geospatial and readiness intelligence."
        ctaLabel="Request Evaluation"
        ctaTo="/contact"
      />

      <section className="border-b border-[#C8C8C0] bg-[#EAEAE4] text-[#101311]">
        <div className="mx-auto max-w-[1360px] px-5 py-20 sm:px-10">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
            <ScrollReveal className="lg:col-span-6 space-y-5">
              <h2 className="font-display text-3xl font-bold">
                Design Principles
              </h2>
              <p className="text-sm leading-relaxed text-[#3D433C]">
                1. <strong>Honest Edge Resilience</strong>: Offline-first where it matters most (field fault capture in IndexedDB with atomic outbox &amp; idempotent sync), and explicit offline indicators everywhere else—never fabricating live data.
              </p>
              <p className="text-sm leading-relaxed text-[#3D433C]">
                2. <strong>Geospatial Clarity</strong>: Unified 2D MapLibre GL JS (with India-wide theater view and GeoTwin hybrid/terrain layers), CesiumJS 3D Globe, and Three.js tactical meshes.
              </p>
              <p className="text-sm leading-relaxed text-[#3D433C]">
                3. <strong>Zero-Trust Portal Separation</strong>: Public visitors explore capabilities freely without ever touching private operational endpoints or dashboards.
              </p>
            </ScrollReveal>
            <ScrollReveal delayMs={90} className="lg:col-span-6">
              <TiltCard3D variant="stone" className="border border-[#B8B8AF] bg-[#F4F4EF] p-8">
                <p className="font-mono-tech mb-4 text-xs uppercase tracking-widest text-[#4D5742]">
                  TECHNOLOGY STACK
                </p>
                <dl className="space-y-3 text-sm">
                  {[
                    ["Frontend", "React 18, TypeScript, Tailwind CSS, Vite PWA (Workbox)"],
                    ["Geospatial & 3D", "MapLibre GL JS, TerraDraw, CesiumJS, Three.js"],
                    ["Offline Storage", "Dexie / IndexedDB (faults, outbox, syncMeta, photoQueue)"],
                    ["Backend & DB", "FastAPI, SQLAlchemy, Alembic, PostgreSQL"],
                    ["Security", "HS256 JWT, TOTP MFA, Commander RBAC, SHA-256 Audit Chain"],
                  ].map(([k, v]) => (
                    <div key={k} className="border-b border-[#D5D5CD] pb-2.5">
                      <dt className="font-mono-tech text-[11px] uppercase tracking-wider text-[#555B54]">
                        {k}
                      </dt>
                      <dd className="mt-0.5 font-medium">{v}</dd>
                    </div>
                  ))}
                </dl>
                <div className="mt-6 flex flex-wrap gap-3">
                  <TacticalButton3D to="/platform" variant="ghost" className="py-2.5">
                    Platform Overview
                  </TacticalButton3D>
                  <TacticalButton3D to="/login" variant="olive" className="py-2.5">
                    Enter Dashboard <ArrowUpRight className="h-3.5 w-3.5" />
                  </TacticalButton3D>
                </div>
              </TiltCard3D>
            </ScrollReveal>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
};
