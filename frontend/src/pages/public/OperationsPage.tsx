import React from "react";
import { Play } from "lucide-react";
import { PublicLayout } from "../../components/PublicLayout";
import { PageHero } from "../../components/PageHero";
import { ScrollReveal } from "../../components/MotionPrimitives";
import { TacticalButton3D, TiltCard3D } from "../../components/Tactical3D";

export const OperationsPage: React.FC = () => {
  return (
    <PublicLayout>
      <PageHero
        index="03"
        eyebrow="FIELD EDGE · ASSET & MAINTENANCE OPS"
        title="Offline-First Field & Fleet Operations"
        subtitle="Forward technicians report faults, attach compressed photos, and edit unsynced records offline in IndexedDB—synchronizing automatically with idempotent op_id deduplication on reconnect."
        ctaLabel="Enter Dashboard"
        ctaTo="/login"
      />

      <section className="border-b border-[#C8C8C0] bg-[#EAEAE4] text-[#101311]">
        <div className="mx-auto max-w-[1360px] px-5 py-16 sm:px-10">
          <TiltCard3D variant="stone" intensity={4} className="border border-[#B8B8AF] bg-[#F4F4EF] p-8">
            <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
              <div className="lg:col-span-6">
                <p className="font-mono-tech text-xs uppercase tracking-[0.2em] text-[#4D5742]">
                  03A · ZERO-LOSS DISCONNECTED REPORTING
                </p>
                <h2 className="font-display mt-2 text-3xl font-bold">
                  Atomic IndexedDB Outbox &amp; QR Sync
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-[#3D433C]">
                  Every offline fault report is written atomically to IndexedDB (db.faults + db.outbox),
                  survives browser restarts, and clears the pending queue only after UUID op_id server confirmation.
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
                  src="/media/screens/field.jpg"
                  alt="SAINIK OS Offline Field Reporting"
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
          <h2 className="font-display mb-8 text-3xl font-bold">
            Operational Module Captures
          </h2>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {[
              { src: "/media/screens/field.jpg", title: "Technician Field Reporting", desc: "Offline-first fault form, QR scan, voice input, and local outbox." },
              { src: "/media/screens/assets.jpg", title: "Asset Registry", desc: "Fleet inventory, operational status, unit filtering, and QR codes." },
              { src: "/media/screens/faults.jpg", title: "Fault Management", desc: "Severity triage and Commander-authorized resolution workflow." },
              { src: "/media/screens/inventory.jpg", title: "Inventory & Spares", desc: "Depot stock levels, issue/return movements, and spare-parts radar." },
              { src: "/media/screens/maintenance.jpg", title: "Maintenance Operations", desc: "Depot repair authorization linked directly to open faults." },
            ].map((s, i) => (
              <ScrollReveal key={s.title} delayMs={i * 70}>
                <TiltCard3D variant="dark" className="h-full border border-[#232B26] bg-[#0B0E0C]">
                  <figure>
                    <img
                      src={s.src}
                      alt={s.title}
                      loading="lazy"
                      width={1280}
                      height={720}
                      className="aspect-video w-full object-cover"
                    />
                    <figcaption className="p-4">
                      <p className="font-display text-sm font-semibold">{s.title}</p>
                      <p className="mt-1 text-xs text-[#A7B09F]">{s.desc}</p>
                    </figcaption>
                  </figure>
                </TiltCard3D>
              </ScrollReveal>
            ))}
          </div>
        </div>
      </section>
    </PublicLayout>
  );
};
