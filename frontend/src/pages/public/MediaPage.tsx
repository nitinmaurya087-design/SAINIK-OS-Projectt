import React, { useState } from "react";
import { PublicLayout } from "../../components/PublicLayout";
import { PageHero } from "../../components/PageHero";
import { ShowcaseVideoFrame } from "../../components/ShowcaseVideoFrame";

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

export const MediaPage: React.FC = () => {
  const [filter, setFilter] = useState<string>("All");
  const categories = ["All", "Command", "Geospatial", "Field & Offline", "Intelligence"];
  const visibleShots =
    filter === "All" ? SCREENSHOTS : SCREENSHOTS.filter((s) => s.cat === filter);

  return (
    <PublicLayout>
      <PageHero
        index="06"
        eyebrow="REAL SYSTEM RECORDINGS & CAPTURES"
        title="Media & Demonstrations"
        subtitle="Every video and screenshot below was captured directly from the running SAINIK OS production application—zero stock footage or fabricated mockups."
      />

      <ShowcaseVideoFrame
        index="V1"
        eyebrow="COMMAND & REPORTING"
        title="Commander Operations Walkthrough"
        description="Live capture of Commander Dashboard KPIs, Asset Management registry, and Reports & Exports."
        videoSrc="/media/commander-ops.mp4"
        posterSrc="/media/commander-ops-poster.jpg"
        theme="stone"
        highlights={["Real production telemetry", "Instant KPI breakdown", "CSV/PDF export pipeline"]}
        specs={[
          { label: "Format", value: "H.264 MP4 (1280×720, 189 KB)" },
          { label: "Loading", value: "Lazy + metadata preload" },
        ]}
      />

      <ShowcaseVideoFrame
        index="V2"
        eyebrow="GEOSPATIAL & 3D"
        title="India Map & CesiumJS 3D Globe"
        description="Live capture of India-wide MapLibre view, New Delhi city jump, GeoTwin Hybrid layer, and CesiumJS 3D Globe."
        videoSrc="/media/geospatial-india.mp4"
        posterSrc="/media/geospatial-india-poster.jpg"
        theme="dark"
        highlights={["India theater default", "Esri Hybrid + Roads", "CesiumJS 3D switch"]}
        specs={[
          { label: "Format", value: "H.264 MP4 (1280×720, 659 KB)" },
          { label: "Engines", value: "MapLibre GL JS + CesiumJS" },
        ]}
      />

      <ShowcaseVideoFrame
        index="V3"
        eyebrow="OFFLINE EDGE"
        title="Field Reporting, Faults & Maintenance"
        description="Live capture of Technician Field Reporting, Fault Management, and Maintenance Operations."
        videoSrc="/media/field-offline.mp4"
        posterSrc="/media/field-offline-poster.jpg"
        theme="stone"
        highlights={["IndexedDB outbox", "Severity triage", "Maintenance authorization"]}
        specs={[
          { label: "Format", value: "H.264 MP4 (1280×720, 148 KB)" },
          { label: "Persistence", value: "Dexie IndexedDB" },
        ]}
      />

      <ShowcaseVideoFrame
        index="V4"
        eyebrow="INTELLIGENCE & SECURITY"
        title="Readiness Planner, Assistant & Security"
        description="Live capture of Readiness Planner, Maintenance Assistant, and Security & Anomaly Dashboard."
        videoSrc="/media/intelligence-security.mp4"
        posterSrc="/media/intelligence-security-poster.jpg"
        theme="dark"
        highlights={["GO/CAUTION/NO-GO verdicts", "What-If simulation", "SHA-256 audit chain"]}
        specs={[
          { label: "Format", value: "H.264 MP4 (1280×720, 149 KB)" },
          { label: "RBAC", value: "Commander-only routes" },
        ]}
      />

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
                      ? "border-[#101311] bg-[#101311] text-[#EAEAE4]"
                      : "border-[#B8B8AF] bg-[#F4F4EF] text-[#3D433C] hover:border-[#101311]"
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {visibleShots.map((s) => (
              <figure key={s.src} className="border border-[#B8B8AF] bg-[#F4F4EF]">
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
            ))}
          </div>
        </div>
      </section>
    </PublicLayout>
  );
};
