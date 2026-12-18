import React from "react";
import { ArrowUpRight, Lock, ShieldCheck } from "lucide-react";
import { PublicLayout } from "../../components/PublicLayout";
import { PageHero } from "../../components/PageHero";
import { ScrollReveal } from "../../components/MotionPrimitives";
import { TacticalButton3D, TiltCard3D } from "../../components/Tactical3D";

export const SecurityOverviewPage: React.FC = () => {
  return (
    <PublicLayout>
      <PageHero
        index="05"
        eyebrow="ZERO-TRUST BOUNDARY · RBAC · AUDIT CHAIN"
        title="Security, Access Control & Audit Integrity"
        subtitle="Public marketing pages never touch private operational APIs. Internal telemetry, fleet registries, and command controls require verified JWT authentication and role authorization."
        ctaLabel="Enter Dashboard"
        ctaTo="/login"
      />

      <section className="border-b border-[#C8C8C0] bg-[#EAEAE4] text-[#101311]">
        <div className="mx-auto max-w-[1360px] px-5 py-20 sm:px-10">
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
            <ScrollReveal>
              <TiltCard3D variant="stone" className="h-full border border-[#B8B8AF] bg-[#F4F4EF] p-8">
                <div className="mb-4 flex items-center gap-2 text-[#4D5742]">
                  <ShieldCheck className="h-5 w-5" />
                  <span className="font-mono-tech text-xs uppercase tracking-widest">
                    ROLE-BASED ACCESS CONTROL
                  </span>
                </div>
                <h2 className="font-display text-2xl font-bold">
                  Strict Commander vs Technician Boundary
                </h2>
                <ul className="mt-5 space-y-3 text-sm text-[#3D433C]">
                  <li>• <strong>Public Visitors</strong>: Access only public product pages; zero access to `/dashboard`, `/assets`, `/faults`, `/security`, or private APIs.</li>
                  <li>• <strong>Technician Role</strong>: Scoped to field fault reporting (`/field`), offline IndexedDB outbox, and read-only operational views.</li>
                  <li>• <strong>Commander Role</strong>: Full access to Commander Dashboard, Readiness Planner, Asset mutations, Maintenance authorization, Security &amp; Anomalies, and SHA-256 Audit Exports.</li>
                </ul>
              </TiltCard3D>
            </ScrollReveal>

            <ScrollReveal delayMs={90}>
              <TiltCard3D variant="stone" className="h-full border border-[#B8B8AF] bg-[#F4F4EF] p-8">
                <div className="mb-4 flex items-center gap-2 text-[#4D5742]">
                  <Lock className="h-5 w-5" />
                  <span className="font-mono-tech text-xs uppercase tracking-widest">
                    CRYPTOGRAPHIC &amp; TELEMETRY CONTROLS
                  </span>
                </div>
                <h2 className="font-display text-2xl font-bold">
                  TOTP MFA &amp; Tamper-Evident Audit Chain
                </h2>
                <ul className="mt-5 space-y-3 text-sm text-[#3D433C]">
                  <li>• <strong>JWT + Optional TOTP MFA</strong>: Time-based one-time password enrollment and login verification for Commander accounts.</li>
                  <li>• <strong>SHA-256 Audit Ledger</strong>: Every critical state change is hash-chained and verifiable via `/audit/verify`.</li>
                  <li>• <strong>Anomaly Detection</strong>: IsolationForest telemetry scan flags abnormal vehicle speed, heading, or coordinate jumps.</li>
                </ul>
                <div className="mt-6">
                  <TacticalButton3D to="/login" variant="olive">
                    Proceed to Command Portal <ArrowUpRight className="h-3.5 w-3.5" />
                  </TacticalButton3D>
                </div>
              </TiltCard3D>
            </ScrollReveal>
          </div>
        </div>
      </section>

      <section className="border-b border-[#232B26] bg-[#080A09] text-[#E7EBDD]">
        <div className="mx-auto max-w-[1360px] px-5 py-20 sm:px-10">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <TiltCard3D variant="dark" className="h-full border border-[#232B26] bg-[#0B0E0C]">
              <figure>
                <img
                  src="/media/screens/security.jpg"
                  alt="Security and Telemetry Anomaly Dashboard"
                  loading="lazy"
                  width={1280}
                  height={720}
                  className="aspect-video w-full object-cover"
                />
                <figcaption className="p-4">
                  <p className="font-display text-sm font-semibold">Security, MFA &amp; Anomaly Dashboard</p>
                  <p className="mt-1 text-xs text-[#A7B09F]">Live audit chain status, login events, and IsolationForest telemetry scans.</p>
                </figcaption>
              </figure>
            </TiltCard3D>
            <TiltCard3D variant="dark" className="h-full border border-[#232B26] bg-[#0B0E0C]">
              <figure>
                <img
                  src="/media/screens/reports.jpg"
                  alt="Reports and SHA-256 Audit Exports"
                  loading="lazy"
                  width={1280}
                  height={720}
                  className="aspect-video w-full object-cover"
                />
                <figcaption className="p-4">
                  <p className="font-display text-sm font-semibold">Reports, CSV/PDF Exports &amp; Audit Trail</p>
                  <p className="mt-1 text-xs text-[#A7B09F]">Commander-only audit log exports and operational readiness PDFs.</p>
                </figcaption>
              </figure>
            </TiltCard3D>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
};
