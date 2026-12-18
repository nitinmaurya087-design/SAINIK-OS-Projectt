import React from "react";
import { PublicLayout } from "../../components/PublicLayout";
import { PageHero } from "../../components/PageHero";
import { ShowcaseVideoFrame } from "../../components/ShowcaseVideoFrame";
import { ScrollReveal } from "../../components/MotionPrimitives";

export const GeospatialPage: React.FC = () => {
  return (
    <PublicLayout>
      <PageHero
        index="02"
        eyebrow="GEOSPATIAL INTELLIGENCE · GEOTWIN 3D"
        title="India-Wide Map & Multi-Engine 3D Twin"
        subtitle="Built with MapLibre GL JS, GeoTwin hybrid imagery & Terrarium 3D elevation, CesiumJS Orbital Globe, and Three.js tactical meshes—defaulting to a full India theater view."
        ctaLabel="Explore Media Gallery"
        ctaTo="/media"
      />

      <ShowcaseVideoFrame
        index="02A"
        eyebrow="LIVE CAPTURE · FORCEVIEW GIS"
        title="Interactive India Theater & 3D Globe"
        description="Zoom and pan smoothly across every Indian state and strategic city, switch between OSM, Satellite, GeoTwin Hybrid (roads + boundaries), and Topographic Terrain, or launch CesiumJS 3D."
        videoSrc="/media/geospatial-india.mp4"
        posterSrc="/media/geospatial-india-poster.jpg"
        theme="stone"
        highlights={[
          "India-wide default viewport (22.59°N, 78.96°E) with 14 state/city quick jumps",
          "TerraDraw polygon and bounding-box AOI capture with tactical area analysis",
          "Automatic tile error recovery with OpenStreetMap fallback",
        ]}
        specs={[
          { label: "2D Mapping", value: "MapLibre GL JS + TerraDraw" },
          { label: "3D Engines", value: "CesiumJS Globe + Three.js Mesh" },
          { label: "Elevation DEM", value: "AWS Terrarium Raster-DEM (1.35x)" },
          { label: "Attribution", value: "OpenStreetMap, Esri World Imagery, OpenTopoMap" },
        ]}
      />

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
                <figure className="h-full border border-[#232B26] bg-[#0B0E0C]">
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
              </ScrollReveal>
            ))}
          </div>
        </div>
      </section>
    </PublicLayout>
  );
};
