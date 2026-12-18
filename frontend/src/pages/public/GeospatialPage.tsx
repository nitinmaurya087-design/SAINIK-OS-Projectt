import React from "react";
import { Play } from "lucide-react";
import { PublicLayout } from "../../components/PublicLayout";
import { PageHero } from "../../components/PageHero";
import { ScrollReveal } from "../../components/MotionPrimitives";
import { TacticalButton3D, TiltCard3D } from "../../components/Tactical3D";
import { RouteGlobe } from "../../components/ui/route-globe";

export const GeospatialPage: React.FC = () => {
  return (
    <PublicLayout>
      <PageHero
        index="02"
        eyebrow="GEOSPATIAL INTELLIGENCE · GEOTWIN 3D"
        title="India-Wide Map & Multi-Engine 3D Twin"
        subtitle="Built with MapLibre GL JS, GeoTwin hybrid imagery & Terrarium 3D elevation, CesiumJS Orbital Globe, and Three.js tactical meshes—defaulting to a full India theater view."
        ctaLabel="Watch Master Walkthrough"
        ctaTo="/media"
      />

      {/* Interactive RouteGlobe + Specs */}
      <section className="border-b border-[#C8C8C0] bg-[#EAEAE4] text-[#101311]">
        <div className="mx-auto grid max-w-[1360px] grid-cols-1 items-center gap-8 px-5 py-16 sm:px-10 lg:grid-cols-12">
          <div className="lg:col-span-5 space-y-4">
            <p className="font-mono-tech text-xs uppercase tracking-[0.2em] text-[#4D5742]">
              02A · INTERACTIVE 3D GLOBE &amp; FORCEVIEW GIS
            </p>
            <h2 className="font-display text-3xl font-bold">
              Multi-Engine 2D &amp; 3D Spatial Awareness
            </h2>
            <p className="text-sm leading-relaxed text-[#3D433C]">
              Zoom smoothly across every Indian state and strategic city, switch between OSM,
              Satellite, GeoTwin Hybrid, and Topographic Terrain, or launch CesiumJS 3D and
              offline Three.js Tactical Mesh.
            </p>
            <dl className="grid grid-cols-2 gap-3 border-y border-[#C8C8C0] py-4 font-mono-tech text-[11px]">
              <div><dt className="text-[#555B54]">2D MAPPING</dt><dd className="font-semibold">MapLibre + TerraDraw</dd></div>
              <div><dt className="text-[#555B54]">3D ENGINES</dt><dd className="font-semibold">CesiumJS + Three.js</dd></div>
              <div><dt className="text-[#555B54]">ELEVATION DEM</dt><dd className="font-semibold">Terrarium 1.35x</dd></div>
              <div><dt className="text-[#555B54]">GPS LOCATE</dt><dd className="font-semibold">HTTPS Geolocation</dd></div>
            </dl>
            <div className="flex flex-wrap gap-3 pt-2">
              <TacticalButton3D to="/media" variant="olive">
                <Play className="h-3.5 w-3.5" /> Watch Full Demo
              </TacticalButton3D>
              <TacticalButton3D to="/login" variant="ghost">
                Enter Dashboard
              </TacticalButton3D>
            </div>
          </div>
          <div className="lg:col-span-7">
            <TiltCard3D variant="dark" intensity={4} className="border border-[#101311] bg-[#080A09]">
              <div className="h-[360px] w-full sm:h-[420px]">
                <RouteGlobe />
              </div>
            </TiltCard3D>
          </div>
        </div>
      </section>

      <section className="border-b border-[#232B26] bg-[#080A09] text-[#E7EBDD]">
        <div className="mx-auto max-w-[1360px] px-5 py-20 sm:px-10">
          <h2 className="font-display mb-8 text-3xl font-bold">
            Live Geospatial Captures
          </h2>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            {[
              {
                src: "/media/screens/map-india.jpg",
                title: "India-Wide Default Theater",
                caption: "Full-country MapLibre view with asset overlays, legend, and state/city selector.",
              },
              {
                src: "/media/screens/map-hybrid.jpg",
                title: "GeoTwin Hybrid & Roads Layer",
                caption: "Esri World Imagery combined with World Transportation & Boundaries over New Delhi.",
              },
              {
                src: "/media/screens/map-cesium.jpg",
                title: "CesiumJS 3D Orbital Globe",
                caption: "Interactive 3D globe rendering tactical assets and AOI sectors.",
              },
            ].map((shot, i) => (
              <ScrollReveal key={shot.title} delayMs={i * 80}>
                <TiltCard3D variant="dark" className="h-full border border-[#232B26] bg-[#0B0E0C]">
                  <figure>
                    <img
                      src={shot.src}
                      alt={shot.title}
                      loading="lazy"
                      width={1280}
                      height={720}
                      className="aspect-video w-full object-cover"
                    />
                    <figcaption className="p-4">
                      <p className="font-display text-sm font-semibold">{shot.title}</p>
                      <p className="mt-1 text-xs text-[#A7B09F]">{shot.caption}</p>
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
