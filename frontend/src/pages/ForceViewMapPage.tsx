import React, {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import maplibregl from "maplibre-gl";
import {
  TerraDraw,
  TerraDrawPolygonMode,
  TerraDrawRectangleMode,
  TerraDrawSelectMode,
} from "terra-draw";
import { TerraDrawMapLibreGLAdapter } from "terra-draw-maplibre-gl-adapter";
import {
  Box,
  Compass,
  Globe,
  Layers,
  Map as MapIcon,
  Navigation,
  Pentagon,
  RefreshCw,
  Shield,
  Square,
  Trash2,
  X,
} from "lucide-react";
import {
  assetsApi,
  enterpriseApi,
  extractErrorMessage,
  gisApi,
  POLL_INTERVAL_MS,
} from "../api/client";
import { StatusBadge } from "../components/StatusBadge";
import { useAuth } from "../context/AuthContext";
import { useNotifications } from "../context/NotificationContext";
import { db } from "../db/database";
import type {
  Asset,
  GeoAOI,
  GeoAOIAnalysis,
  VisibilityGrant,
} from "../types";

const CesiumGlobeViewer = lazy(() =>
  import("../components/CesiumGlobeViewer").then((m) => ({
    default: m.CesiumGlobeViewer,
  }))
);
const ThreeTacticalViewer = lazy(() =>
  import("../components/ThreeTacticalViewer").then((m) => ({
    default: m.ThreeTacticalViewer,
  }))
);

const STATUS_HEX: Record<string, string> = {
  operational: "#22C55E",
  faulty: "#EF4444",
  maintenance: "#F59E0B",
};

const DEFAULT_OSM_TILES =
  import.meta.env.VITE_MAP_TILES_URL ||
  "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const SATELLITE_TILES =
  import.meta.env.VITE_SATELLITE_TILES_URL ||
  "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";

const makeRasterStyle = (
  tileUrl: string,
  attribution: string
): maplibregl.StyleSpecification => ({
  version: 8,
  sources: {
    base: {
      type: "raster",
      tiles: [tileUrl],
      tileSize: 256,
      attribution,
    },
  },
  layers: [
    {
      id: "base-tiles",
      type: "raster",
      source: "base",
      minzoom: 0,
      maxzoom: 19,
    },
  ],
});

const OSM_STYLE = makeRasterStyle(DEFAULT_OSM_TILES, "© OpenStreetMap contributors");

export const ForceViewMapPage: React.FC = () => {
  const { user } = useAuth();
  const { online, pushToast } = useNotifications();
  const isCommander = user?.role === "commander";

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const drawRef = useRef<TerraDraw | null>(null);
  const mountedRef = useRef(true);
  const markersRef = useRef<
    Map<number, { marker: maplibregl.Marker; root: HTMLButtonElement }>
  >(new Map());

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const [viewMode, setViewMode] = useState<"2d" | "cesium" | "three">("2d");
  const [layer, setLayer] = useState<"osm" | "satellite">("osm");
  const [drawMode, setDrawMode] = useState<"idle" | "polygon" | "rectangle">("idle");

  const [assets, setAssets] = useState<Asset[]>([]);
  const [aois, setAois] = useState<GeoAOI[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [grantsOpen, setGrantsOpen] = useState(false);
  const [grants, setGrants] = useState<VisibilityGrant[]>([]);
  const [grantUnit, setGrantUnit] = useState("Bravo Battery");
  const [grantReason, setGrantReason] = useState(
    "Fictional training exercise visibility"
  );

  const [aoiDrawerOpen, setAoiDrawerOpen] = useState(false);
  const [pendingDrawnGeom, setPendingDrawnGeom] = useState<Record<string, unknown> | null>(null);
  const [aoiName, setAoiName] = useState("");
  const [aoiNotes, setAoiNotes] = useState("");
  const [savingAoi, setSavingAoi] = useState(false);
  const [analysis, setAnalysis] = useState<GeoAOIAnalysis | null>(null);

  const fetchTelemetry = useCallback(async () => {
    if (!online) {
      try {
        const cachedAssets = await db.syncMeta.get("cached_assets");
        const cachedAois = await db.syncMeta.get("cached_aois");
        if (Array.isArray(cachedAssets?.value)) {
          setAssets(cachedAssets.value as Asset[]);
        }
        if (Array.isArray(cachedAois?.value)) {
          setAois(cachedAois.value as GeoAOI[]);
        }
      } catch {
        // Ignore IndexedDB unavailability
      }
      setLoading(false);
      return;
    }

    try {
      const [assetData, aoiData] = await Promise.all([
        assetsApi.list(),
        gisApi.listAois(),
      ]);
      setAssets(assetData);
      setAois(aoiData);
      await db.syncMeta.put({
        key: "cached_assets",
        value: assetData,
        updated_at: new Date().toISOString(),
      });
      await db.syncMeta.put({
        key: "cached_aois",
        value: aoiData,
        updated_at: new Date().toISOString(),
      });
      setError(null);
      setLastUpdated(new Date());
    } catch (err) {
      if (mountedRef.current) {
        setError(extractErrorMessage(err, "Telemetry connection interrupted"));
      }
    } finally {
      if (mountedRef.current) {
        setLoading(false);
      }
    }
  }, [online]);

  useEffect(() => {
    void fetchTelemetry();
    const timer = window.setInterval(
      fetchTelemetry,
      Math.max(POLL_INTERVAL_MS, 3000)
    );
    return () => window.clearInterval(timer);
  }, [fetchTelemetry]);

  const syncAoiLayers = useCallback(
    (map: maplibregl.Map, aoiList: GeoAOI[]) => {
      if (!map.isStyleLoaded()) return;
      const fc: GeoJSON.FeatureCollection = {
        type: "FeatureCollection",
        features: aoiList.map((a) => ({
          type: "Feature",
          id: a.id,
          geometry: a.geometry as GeoJSON.Geometry,
          properties: { name: a.name, unit_name: a.unit_name },
        })),
      };
      const existing = map.getSource("sainik-aois") as maplibregl.GeoJSONSource | undefined;
      if (existing) {
        existing.setData(fc);
        return;
      }
      map.addSource("sainik-aois", { type: "geojson", data: fc });
      map.addLayer({
        id: "sainik-aois-fill",
        type: "fill",
        source: "sainik-aois",
        paint: { "fill-color": "#C8A96B", "fill-opacity": 0.16 },
      });
      map.addLayer({
        id: "sainik-aois-line",
        type: "line",
        source: "sainik-aois",
        paint: { "line-color": "#C8A96B", "line-width": 2 },
      });
    },
    []
  );

  // Initialize MapLibre + TerraDraw when in 2D mode
  useEffect(() => {
    if (viewMode !== "2d") return;
    if (!mapContainerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: mapContainerRef.current,
      style:
        layer === "osm"
          ? OSM_STYLE
          : makeRasterStyle(SATELLITE_TILES, "Imagery © Esri / configured source"),
      center: [70.91, 26.91],
      zoom: 11.4,
    });

    map.addControl(
      new maplibregl.NavigationControl({ showCompass: true }),
      "top-right"
    );

    const draw = new TerraDraw({
      adapter: new TerraDrawMapLibreGLAdapter({ map }),
      modes: [
        new TerraDrawSelectMode({}),
        new TerraDrawPolygonMode(),
        new TerraDrawRectangleMode(),
      ],
    });

    map.on("load", () => {
      syncAoiLayers(map, aois);
      try {
        draw.start();
        draw.on("finish", (id) => {
          const snapshot = draw.getSnapshot();
          const feat = snapshot.find((f) => f.id === id);
          if (feat?.geometry) {
            setPendingDrawnGeom(feat.geometry as unknown as Record<string, unknown>);
            setAoiName(`AOI Sector ${aois.length + 1}`);
            setDrawMode("idle");
            draw.setMode("select");
          }
        });
      } catch {
        // TerraDraw safe fallback in headless browsers without full WebGL
      }
    });

    map.on("styledata", () => {
      syncAoiLayers(map, aois);
    });

    mapRef.current = map;
    drawRef.current = draw;

    return () => {
      try {
        draw.stop();
      } catch {
        // ignore
      }
      drawRef.current = null;
      markersRef.current.forEach(({ marker }) => marker.remove());
      markersRef.current.clear();
      map.remove();
      mapRef.current = null;
    };
  }, [viewMode]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const map = mapRef.current;
    if (map) {
      syncAoiLayers(map, aois);
    }
  }, [aois, syncAoiLayers]);

  const filteredAssets = useMemo(() => {
    if (statusFilter === "all") return assets;
    return assets.filter((a) => a.status === statusFilter);
  }, [assets, statusFilter]);

  const selectedAsset = useMemo(
    () => assets.find((a) => a.id === selectedId) || null,
    [assets, selectedId]
  );

  // Sync markers in-place without duplicating
  useEffect(() => {
    const map = mapRef.current;
    if (!map || viewMode !== "2d") return;

    const visibleIds = new Set(filteredAssets.map((a) => a.id));

    markersRef.current.forEach((entry, id) => {
      if (!visibleIds.has(id)) {
        entry.marker.remove();
        markersRef.current.delete(id);
      }
    });

    filteredAssets.forEach((asset) => {
      const color = STATUS_HEX[asset.status] || "#C8A96B";
      const existing = markersRef.current.get(asset.id);

      if (existing) {
        existing.marker.setLngLat([asset.longitude, asset.latitude]);
        const dot = existing.root.querySelector<HTMLSpanElement>("[data-dot]");
        if (dot) dot.style.backgroundColor = color;
        const typeEl = existing.root.querySelector<HTMLSpanElement>("[data-type]");
        if (typeEl) typeEl.textContent = asset.asset_type;
        existing.root.style.borderColor =
          selectedId === asset.id ? "#C8A96B" : "rgba(255,255,255,0.2)";
        return;
      }

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className =
        "flex items-center gap-1.5 rounded-md border bg-[#0B1220]/95 px-2 py-1 text-left shadow-lg transition hover:scale-105 focus:outline-none";
      btn.style.borderColor =
        selectedId === asset.id ? "#C8A96B" : "rgba(255,255,255,0.2)";

      const dot = document.createElement("span");
      dot.setAttribute("data-dot", "true");
      dot.className = "h-2.5 w-2.5 shrink-0 rounded-full";
      dot.style.backgroundColor = color;

      const textWrap = document.createElement("span");
      textWrap.className = "flex flex-col leading-tight";

      const codeSpan = document.createElement("span");
      codeSpan.className = "font-mono text-[10px] font-bold text-[#F5F2EB]";
      codeSpan.textContent = asset.code;

      const typeSpan = document.createElement("span");
      typeSpan.setAttribute("data-type", "true");
      typeSpan.className = "text-[9px] text-[#94A3B8]";
      typeSpan.textContent = asset.asset_type;

      textWrap.appendChild(codeSpan);
      textWrap.appendChild(typeSpan);
      btn.appendChild(dot);
      btn.appendChild(textWrap);

      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        setSelectedId(asset.id);
      });

      const marker = new maplibregl.Marker({ element: btn, anchor: "center" })
        .setLngLat([asset.longitude, asset.latitude])
        .addTo(map);

      markersRef.current.set(asset.id, { marker, root: btn });
    });
  }, [filteredAssets, selectedId, viewMode]);

  const handleRecenter = () => {
    mapRef.current?.flyTo({ center: [70.91, 26.91], zoom: 11.4 });
  };

  const handleToggleLayer = () => {
    const next = layer === "osm" ? "satellite" : "osm";
    setLayer(next);
    mapRef.current?.setStyle(
      next === "osm"
        ? makeRasterStyle(DEFAULT_OSM_TILES, "© OpenStreetMap contributors")
        : makeRasterStyle(SATELLITE_TILES, "Imagery © Esri / configured source")
    );
  };

  const activateDrawMode = (mode: "polygon" | "rectangle") => {
    const draw = drawRef.current;
    if (!draw) return;
    if (drawMode === mode) {
      setDrawMode("idle");
      draw.setMode("select");
      return;
    }
    setDrawMode(mode);
    draw.setMode(mode);
  };

  const handleSaveAoi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingDrawnGeom) return;
    setSavingAoi(true);
    try {
      const created = await gisApi.createAoi({
        name: aoiName.trim() || "Tactical AOI",
        aoi_type: "polygon",
        unit_name: user?.unit_name || "Alpha Squadron",
        geometry: pendingDrawnGeom,
        notes: aoiNotes.trim(),
      });
      setAois((prev) => [created, ...prev]);
      setPendingDrawnGeom(null);
      setAoiName("");
      setAoiNotes("");
      drawRef.current?.clear();
      pushToast({
        title: "AOI Saved",
        message: `${created.name} (${created.area_sq_km} km²) saved.`,
        variant: "success",
      });
    } catch (err) {
      pushToast({
        title: "AOI Save Failed",
        message: extractErrorMessage(err, "Unable to save AOI"),
        variant: "error",
      });
    } finally {
      setSavingAoi(false);
    }
  };

  const loadGrants = async () => {
    try {
      setGrants(await enterpriseApi.listVisibilityGrants());
    } catch {
      // ignore
    }
  };

  const handleGrantVisibility = async () => {
    await enterpriseApi.createVisibilityGrant({
      unit_name: grantUnit,
      grant_type: "exercise",
      reason: grantReason,
      duration_minutes: 60,
    });
    await loadGrants();
  };

  return (
    <div className="flex h-[calc(100vh-7.5rem)] flex-col gap-3">
      <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-[#F5F2EB]">
            ForceView Live GIS &amp; 3D Twin
          </h1>
          <p className="text-xs text-[#94A3B8]">
            {filteredAssets.length} of {assets.length} assets • {aois.length} AOIs
            {lastUpdated ? ` • Sync ${lastUpdated.toLocaleTimeString()}` : ""}
            {!online ? " • OFFLINE (cached telemetry)" : ""}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* 2D / 3D Mode Switcher */}
          <div className="inline-flex rounded-lg border border-white/10 bg-[#172235] p-0.5">
            <button
              type="button"
              onClick={() => setViewMode("2d")}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium ${
                viewMode === "2d"
                  ? "bg-[#C8A96B] text-[#0B1220]"
                  : "text-[#94A3B8] hover:text-[#F5F2EB]"
              }`}
            >
              <MapIcon className="h-3.5 w-3.5" />
              2D Map
            </button>
            <button
              type="button"
              onClick={() => setViewMode("cesium")}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium ${
                viewMode === "cesium"
                  ? "bg-[#C8A96B] text-[#0B1220]"
                  : "text-[#94A3B8] hover:text-[#F5F2EB]"
              }`}
            >
              <Globe className="h-3.5 w-3.5" />
              3D Globe
            </button>
            <button
              type="button"
              onClick={() => setViewMode("three")}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium ${
                viewMode === "three"
                  ? "bg-[#C8A96B] text-[#0B1220]"
                  : "text-[#94A3B8] hover:text-[#F5F2EB]"
              }`}
            >
              <Box className="h-3.5 w-3.5" />
              3D Mesh
            </button>
          </div>

          {(["all", "operational", "faulty", "maintenance"] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium capitalize transition ${
                statusFilter === st
                  ? "border-[#C8A96B] bg-[#C8A96B]/15 text-[#C8A96B]"
                  : "border-white/10 bg-[#172235] text-[#94A3B8] hover:text-[#F5F2EB]"
              }`}
            >
              {st}
            </button>
          ))}

          {viewMode === "2d" && (
            <>
              <button
                type="button"
                onClick={() => activateDrawMode("polygon")}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs ${
                  drawMode === "polygon"
                    ? "border-[#C8A96B] bg-[#C8A96B]/20 text-[#C8A96B]"
                    : "border-white/10 bg-[#172235] text-[#F5F2EB]"
                }`}
              >
                <Pentagon className="h-3.5 w-3.5" />
                Draw Polygon
              </button>
              <button
                type="button"
                onClick={() => activateDrawMode("rectangle")}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs ${
                  drawMode === "rectangle"
                    ? "border-[#C8A96B] bg-[#C8A96B]/20 text-[#C8A96B]"
                    : "border-white/10 bg-[#172235] text-[#F5F2EB]"
                }`}
              >
                <Square className="h-3.5 w-3.5" />
                Draw Box
              </button>
              <button
                type="button"
                onClick={handleToggleLayer}
                className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#172235] px-2.5 py-1.5 text-xs text-[#F5F2EB]"
              >
                <Layers className="h-3.5 w-3.5 text-[#C8A96B]" />
                {layer === "osm" ? "Satellite" : "OSM"}
              </button>
              <button
                type="button"
                onClick={handleRecenter}
                className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#172235] px-2.5 py-1.5 text-xs text-[#F5F2EB]"
              >
                <Compass className="h-3.5 w-3.5 text-[#C8A96B]" />
                Center
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => setAoiDrawerOpen((o) => !o)}
            className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#172235] px-2.5 py-1.5 text-xs text-[#F5F2EB]"
          >
            AOIs ({aois.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setGrantsOpen((o) => !o);
              void loadGrants();
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#172235] px-2.5 py-1.5 text-xs text-[#F5F2EB]"
          >
            <Shield className="h-3.5 w-3.5 text-[#C8A96B]" />
            Privacy
          </button>
          <button
            type="button"
            onClick={fetchTelemetry}
            className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#172235] px-2.5 py-1.5 text-xs text-[#F5F2EB]"
          >
            <RefreshCw className="h-3.5 w-3.5 text-[#C8A96B]" />
            Sync
          </button>
        </div>
      </div>

      {!online && (
        <div className="rounded-lg border border-[#F59E0B]/40 bg-[#F59E0B]/10 px-4 py-2 text-xs text-[#F59E0B]">
          Offline mode: showing locally cached assets &amp; AOIs. Online OSM/Satellite &amp; CesiumJS imagery require network connectivity; 3D Three.js Mesh remains available offline.
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-[#EF4444]/40 bg-[#EF4444]/10 px-4 py-2 text-xs text-[#EF4444]">
          {error}
        </div>
      )}

      <div className="relative flex-1 overflow-hidden rounded-xl border border-white/10 bg-[#172235]">
        {loading && assets.length === 0 && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-[#0B1220]/70 text-sm text-[#94A3B8]">
            Initializing ForceView sector telemetry...
          </div>
        )}

        {viewMode === "2d" && (
          <div ref={mapContainerRef} className="h-full w-full min-h-[360px]" />
        )}
        {viewMode === "cesium" && (
          <Suspense
            fallback={
              <div className="flex h-full items-center justify-center text-sm text-[#94A3B8]">
                Loading CesiumJS 3D Globe...
              </div>
            }
          >
            <CesiumGlobeViewer
              assets={filteredAssets}
              aois={aois}
              onSelectAsset={(id) => setSelectedId(id)}
            />
          </Suspense>
        )}
        {viewMode === "three" && (
          <Suspense
            fallback={
              <div className="flex h-full items-center justify-center text-sm text-[#94A3B8]">
                Loading Three.js Tactical Mesh...
              </div>
            }
          >
            <ThreeTacticalViewer
              assets={filteredAssets}
              aois={aois}
              onSelectAsset={(id) => setSelectedId(id)}
            />
          </Suspense>
        )}

        {/* AOI List & GeoTwin Analysis Drawer */}
        {aoiDrawerOpen && (
          <div className="absolute left-3 top-3 z-20 w-80 rounded-xl border border-white/15 bg-[#0B1220]/95 p-4 text-xs shadow-2xl backdrop-blur">
            <div className="mb-2 flex items-center justify-between">
              <span className="font-semibold uppercase tracking-wider text-[#C8A96B]">
                AOIs &amp; Tactical Analysis
              </span>
              <button
                type="button"
                onClick={() => setAoiDrawerOpen(false)}
                className="text-[#94A3B8]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <ul className="max-h-48 space-y-2 overflow-y-auto">
              {aois.map((a) => (
                <li key={a.id} className="rounded-lg bg-[#172235] p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#F5F2EB]">{a.name}</span>
                    <span className="font-mono text-[10px] text-[#C8A96B]">
                      {a.area_sq_km} km²
                    </span>
                  </div>
                  <p className="mt-0.5 text-[10px] text-[#94A3B8]">
                    {a.unit_name} • {a.created_by_name}
                  </p>
                  <div className="mt-2 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        setAnalysis(await gisApi.analyzeAoi(a.id));
                      }}
                      className="rounded border border-[#C8A96B]/40 bg-[#C8A96B]/10 px-2 py-0.5 text-[10px] font-semibold text-[#C8A96B]"
                    >
                      Analyze AOI
                    </button>
                    {isCommander && (
                      <button
                        type="button"
                        onClick={async () => {
                          await gisApi.deleteAoi(a.id);
                          setAois((prev) => prev.filter((x) => x.id !== a.id));
                        }}
                        className="rounded p-0.5 text-[#EF4444] hover:bg-[#EF4444]/10"
                        aria-label={`Delete AOI ${a.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
            {analysis && (
              <div className="mt-3 rounded-lg border border-[#C8A96B]/30 bg-[#172235] p-2.5">
                <p className="font-semibold text-[#C8A96B]">{analysis.name}</p>
                <p className="mt-1 text-[#F5F2EB]">
                  Assets inside: {analysis.assets_inside} (Op:{" "}
                  {analysis.operational_inside}, Faulty: {analysis.faulty_inside})
                </p>
                <p className="mt-0.5 text-[10px] text-[#94A3B8]">
                  Codes: {analysis.asset_codes.join(", ") || "None"}
                </p>
                <p className="mt-0.5 text-[10px] text-[#94A3B8]">
                  ML Worker: {analysis.ml_worker.status}
                </p>
              </div>
            )}
          </div>
        )}

        {/* Privacy Grants Drawer */}
        {grantsOpen && (
          <div className="absolute right-3 top-3 z-20 w-72 rounded-xl border border-white/15 bg-[#0B1220]/95 p-4 text-xs shadow-2xl backdrop-blur">
            <div className="mb-2 flex items-center justify-between">
              <span className="font-semibold uppercase tracking-wider text-[#C8A96B]">
                Unit Privacy &amp; Grants
              </span>
              <button
                type="button"
                onClick={() => setGrantsOpen(false)}
                className="text-[#94A3B8]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {isCommander && (
              <div className="mb-3 space-y-2 border-b border-white/10 pb-3">
                <input
                  value={grantUnit}
                  onChange={(e) => setGrantUnit(e.target.value)}
                  placeholder="Unit name"
                  className="w-full rounded border border-white/10 bg-[#172235] px-2 py-1 text-[#F5F2EB]"
                />
                <input
                  value={grantReason}
                  onChange={(e) => setGrantReason(e.target.value)}
                  placeholder="Reason"
                  className="w-full rounded border border-white/10 bg-[#172235] px-2 py-1 text-[#F5F2EB]"
                />
                <button
                  type="button"
                  onClick={handleGrantVisibility}
                  className="w-full rounded bg-[#C8A96B] px-2 py-1 font-semibold text-[#0B1220]"
                >
                  Grant 60m Exercise Visibility
                </button>
              </div>
            )}
            <ul className="max-h-40 space-y-1.5 overflow-y-auto">
              {grants.length === 0 ? (
                <li className="text-[#94A3B8]">No temporary grants issued.</li>
              ) : (
                grants.map((g) => (
                  <li key={g.id} className="rounded bg-[#172235] p-2">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[#F5F2EB]">
                        {g.unit_name}
                      </span>
                      <span
                        className={g.is_active ? "text-[#22C55E]" : "text-[#94A3B8]"}
                      >
                        {g.is_active ? "ACTIVE" : "REVOKED"}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[10px] text-[#94A3B8]">{g.reason}</p>
                    {isCommander && g.is_active && (
                      <button
                        type="button"
                        onClick={async () => {
                          await enterpriseApi.revokeVisibilityGrant(g.id);
                          await loadGrants();
                        }}
                        className="mt-1 text-[10px] text-[#EF4444] hover:underline"
                      >
                        Revoke
                      </button>
                    )}
                  </li>
                ))
              )}
            </ul>
          </div>
        )}

        {/* Save Drawn AOI Modal */}
        {pendingDrawnGeom && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
            <form
              onSubmit={handleSaveAoi}
              className="w-full max-w-sm space-y-3 rounded-2xl border border-white/10 bg-[#172235] p-5 shadow-2xl"
            >
              <h2 className="text-base font-semibold text-[#F5F2EB]">
                Save Drawn AOI
              </h2>
              <input
                type="text"
                required
                minLength={2}
                value={aoiName}
                onChange={(e) => setAoiName(e.target.value)}
                placeholder="AOI Name"
                className="w-full rounded-lg border border-white/10 bg-[#0B1220] px-3 py-2 text-sm text-[#F5F2EB]"
              />
              <textarea
                rows={2}
                value={aoiNotes}
                onChange={(e) => setAoiNotes(e.target.value)}
                placeholder="Notes (optional)"
                className="w-full rounded-lg border border-white/10 bg-[#0B1220] px-3 py-2 text-sm text-[#F5F2EB]"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setPendingDrawnGeom(null);
                    drawRef.current?.clear();
                  }}
                  className="rounded-lg border border-white/10 px-3 py-1.5 text-xs text-[#94A3B8]"
                >
                  Discard
                </button>
                <button
                  type="submit"
                  disabled={savingAoi}
                  className="rounded-lg bg-[#C8A96B] px-3 py-1.5 text-xs font-semibold text-[#0B1220]"
                >
                  {savingAoi ? "Saving..." : "Save AOI"}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Selected Asset Slide-over Panel */}
        {selectedAsset && (
          <div className="absolute bottom-3 left-3 right-3 z-20 rounded-xl border border-white/15 bg-[#0B1220]/95 p-4 shadow-2xl backdrop-blur sm:bottom-4 sm:left-4 sm:right-auto sm:w-80">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="font-mono text-xs font-semibold text-[#C8A96B]">
                  {selectedAsset.code}
                </span>
                <h3 className="text-base font-semibold text-[#F5F2EB]">
                  {selectedAsset.name}
                </h3>
                <p className="text-xs text-[#94A3B8]">
                  {selectedAsset.asset_type} • {selectedAsset.unit_name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="rounded p-1 text-[#94A3B8] hover:bg-white/10 hover:text-[#F5F2EB]"
                aria-label="Close asset details"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 flex items-center justify-between border-t border-white/10 pt-3">
              <span className="text-xs text-[#94A3B8]">Status</span>
              <StatusBadge value={selectedAsset.status} />
            </div>

            <dl className="mt-3 grid grid-cols-2 gap-2.5 text-xs">
              <div className="rounded-lg bg-[#172235] p-2.5">
                <dt className="text-[#94A3B8]">Coordinates</dt>
                <dd className="mt-0.5 font-mono text-[#F5F2EB]">
                  {selectedAsset.latitude.toFixed(4)},{" "}
                  {selectedAsset.longitude.toFixed(4)}
                </dd>
              </div>
              <div className="rounded-lg bg-[#172235] p-2.5">
                <dt className="text-[#94A3B8]">Speed / Heading</dt>
                <dd className="mt-0.5 flex items-center gap-1 font-mono text-[#F5F2EB]">
                  <Navigation className="h-3 w-3 text-[#C8A96B]" />
                  {selectedAsset.speed_kmh} km/h ({selectedAsset.heading}°)
                </dd>
              </div>
            </dl>

            <p className="mt-3 text-[11px] text-[#94A3B8]">
              Last updated:{" "}
              {new Date(selectedAsset.last_updated).toLocaleString()}
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
