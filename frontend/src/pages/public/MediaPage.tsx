import React, { useRef, useState } from "react";
import { ArrowUpRight, Lock, Play } from "lucide-react";
import { PublicLayout } from "../../components/PublicLayout";
import { PageHero } from "../../components/PageHero";
import { ScrollReveal } from "../../components/MotionPrimitives";
import { TacticalButton3D, TiltCard3D } from "../../components/Tactical3D";

const SCREENSHOTS = [
  { cat: "Command", src: "/media/screens/dashboard.jpg", title: "Commander Dashboard", desc: "Fleet readiness KPIs, status distribution, and top-risk platforms." },
  { cat: "Geospatial", src: "/media/screens/map-india.jpg", title: "India-Wide MapLibre Theater", desc: "Full-country default view with state/city explorer and legend." },
  { cat: "Geospatial", src: "/media/screens/map-hybrid.jpg", title: "GeoTwin Hybrid Satellite + Roads", desc: "Esri imagery overlaid with transportation & boundary layers." },
  { cat: "Geospatial", src: "/media/screens/map-cesium.jpg", title: "CesiumJS 3D Globe", desc: "Orbital 3D visualization of fleet assets and AOIs." },
  { cat: "Field & Offline", src: "/media/screens/field.jpg", title: "Offline-First Field Reporting", desc: "IndexedDB atomic outbox, QR scan, and local sync status." },
  { cat: "Field & Offline", src: "/media/screens/faults.jpg", title: "Fault Management", desc: "Severity triage and Commander resolution controls." },
  { cat: "Command", src: "/media/screens/assets.jpg", title: "Asset Management", desc: "Versioned fleet registry with unit filtering and QR tags." },
  { cat: "Field & Offline", src: "/media/screens/inventory.jpg", title: "Inventory & Spares", desc: "Depot stock levels, movements, and spare-parts radar." },
  { cat: "Field & Offline", src: "/media/screens/maintenance.jpg", title: "Maintenance Operations", desc: "Authorized depot repairs and fault resolution." },
  { cat: "Intelligence", src: "/media/screens/planner.jpg", title: "Readiness Planner", desc: "Multi-day force requirement modeling with GO/CAUTION/NO-GO verdicts." },
  { cat: "Intelligence", src: "/media/screens/assistant.jpg", title: "Maintenance Assistant & What-If", desc: "Doctrine Q&A and zero-mutation readiness simulation." },
  { cat: "Intelligence", src: "/media/screens/security.jpg", title: "Security & Anomalies", desc: "SHA-256 audit chain, TOTP MFA, and anomaly detection." },
  { cat: "Command", src: "/media/screens/reports.jpg", title: "Reports & Exports", desc: "CSV/PDF operational exports and audit verification." },
];

const CHAPTERS = [
  { code: "01", label: "Command & Fleet KPIs", detail: "Dashboard, Assets, Faults, Maintenance & Inventory" },
  { code: "02", label: "Geospatial 2D & 3D Twin", detail: "MapLibre India View, Hybrid DEM, Cesium 3D & AOI" },
  { code: "03", label: "Field, QR & Offline Sync", detail: "Optical QR Scan, IndexedDB Outbox & FIFO Reconnect" },
  { code: "04", label: "AI, Security & Reports", detail: "Readiness Planner, RAG Assistant, RBAC & CSV/PDF" },
];

export const MediaPage: React.FC = () => {
  const [filter, setFilter] = useState<string>("All");
  const [started, setStarted] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const categories = ["All", "Command", "Geospatial", "Field & Offline", "Intelligence"];
  const visibleShots =
    filter === "All" ? SCREENSHOTS : SCREENSHOTS.filter((s) => s.cat === filter);

  const handlePlay = () => {
    const vid = videoRef.current;
    if (!vid) return;
    vid.play().catch(() => {});
    setStarted(true);
  };

  return (
    <PublicLayout>
      <PageHero
        index="06"
        eyebrow="COMPLETE PRODUCT WALKTHROUGH · 1920×1080"
        title="Media & Master Walkthrough"
        subtitle="Explore the complete SAINIK OS platform in one continuous product walkthrough."
      />

      {/* ONE Master Continuous Product Walkthrough Video */}
      <section className="border-b border-[#232B26] bg-[#080A09] text-[#E7EBDD]">
        <div className="mx-auto max-w-[1360px] px-5 py-16 sm:px-10 sm:py-24">
          <ScrollReveal>
            <div className="mb-8 flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
              <div>
                <p className="font-mono-tech text-xs uppercase tracking-[0.22em] text-[#D6BA82]">
                  MASTER WALKTHROUGH · END-TO-END PLATFORM JOURNEY
                </p>
                <h2 className="font-display mt-2 text-3xl font-bold sm:text-5xl">
                  SAINIK OS Complete Product Walkthrough
                </h2>
                <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#A7B09F]">
                  Explore the complete SAINIK OS platform in one continuous product walkthrough.
                </p>
              </div>
              <TacticalButton3D to="/login" variant="primary">
                <Lock className="h-3.5 w-3.5" /> Enter Dashboard <ArrowUpRight className="h-3.5 w-3.5" />
              </TacticalButton3D>
            </div>
          </ScrollReveal>

          {/* Single Master Video Player */}
          <div className="relative overflow-hidden border border-[#344238] bg-[#050706] shadow-[0_24px_80px_rgba(0,0,0,0.65)]">
            <video
              ref={videoRef}
              src="/media/sainik-os-complete-product-walkthrough.mp4"
              poster="/media/sainik-os-complete-walkthrough-poster.jpg"
              controls
              playsInline
              preload="metadata"
              onPlay={() => setStarted(true)}
              className="aspect-video w-full bg-[#050706] object-contain"
            />
            {!started && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#080A09]/45">
                <button
                  type="button"
                  onClick={handlePlay}
                  aria-label="Play complete SAINIK OS product walkthrough"
                  className="pointer-events-auto inline-flex items-center gap-3 border border-[#C9D0BE] bg-[#E7EBDD] px-7 py-4 font-mono-tech text-xs font-semibold uppercase tracking-widest text-[#080A09] shadow-[0_6px_0_#79845A,0_16px_36px_rgba(0,0,0,0.65)] transition hover:bg-[#D6BA82] active:translate-y-[3px]"
                >
                  <Play className="h-4 w-4 fill-current" />
                  Play Master Walkthrough
                </button>
              </div>
            )}
          </div>

          {/* Walkthrough Chapter Index */}
          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {CHAPTERS.map((ch, idx) => (
              <ScrollReveal key={ch.code} delayMs={idx * 70}>
                <TiltCard3D variant="dark" className="h-full border border-[#232B26] bg-[#0B0E0C] p-5">
                  <span className="font-mono-tech text-xs text-[#D6BA82]">[{ch.code}]</span>
                  <h3 className="font-display mt-2 text-base font-semibold text-[#E7EBDD]">
                    {ch.label}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#A7B09F]">{ch.detail}</p>
                </TiltCard3D>
              </ScrollReveal>
            ))}
          </div>
        </div>
      </section>

      {/* Screenshot Gallery */}
      <section className="border-b border-[#C8C8C0] bg-[#EAEAE4] text-[#101311]">
        <div className="mx-auto max-w-[1360px] px-5 py-20 sm:px-10">
          <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
            <h2 className="font-display text-3xl font-bold">
              Production Screenshot Archive ({visibleShots.length})
            </h2>
            <div className="flex flex-wrap gap-2">
              {categories.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setFilter(c)}
                  className={`font-mono-tech border px-3 py-1.5 text-[11px] uppercase tracking-wider transition ${
                    filter === c
                      ? "border-[#101311] bg-[#101311] text-[#EAEAE4] shadow-[0_3px_0_#4D5742]"
                      : "border-[#B8B8AF] bg-[#F4F4EF] text-[#3D433C] hover:border-[#101311]"
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {visibleShots.map((s, i) => (
              <ScrollReveal key={s.src} delayMs={(i % 3) * 60}>
                <TiltCard3D variant="stone" className="h-full border border-[#B8B8AF] bg-[#F4F4EF]">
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
                      <span className="font-mono-tech text-[10px] uppercase tracking-widest text-[#4D5742]">
                        {s.cat}
                      </span>
                      <p className="font-display mt-1 text-base font-semibold">{s.title}</p>
                      <p className="mt-1 text-xs text-[#3D433C]">{s.desc}</p>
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
