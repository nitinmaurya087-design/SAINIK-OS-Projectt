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
  Crosshair,
  Eye,
  Globe,
  Layers,
  Map as MapIcon,
  Maximize2,
  Mountain,
  Navigation,
  Pentagon,
  RefreshCw,
  RotateCcw,
  Search,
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
  intelligenceApi,
  maintenanceApi,
  POLL_INTERVAL_MS,
  type AssetRiskResult,
} from "../api/client";
import type { MapBaseStyle } from "../components/CesiumGlobeViewer";
import { StatusBadge } from "../components/StatusBadge";
import { OfflineBanner } from "../components/OfflineBanner";
import { useAuth } from "../context/AuthContext";
import { useNotifications } from "../context/NotificationContext";
import { isOfflineOrNetworkError } from "../db/pageCache";
import { db } from "../db/database";
import type {
  Asset,
  GeoAOI,
  GeoAOIAnalysis,
  MaintenanceRecord,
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
  operational: "#526B45",
  faulty: "#C65B50",
  maintenance: "#D5A441",
};

const DEFAULT_OSM_TILES =
  import.meta.env.VITE_MAP_TILES_URL ||
  "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const SATELLITE_TILES =
  import.meta.env.VITE_SATELLITE_TILES_URL ||
  "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";
const HYBRID_LABEL_TILES =
  import.meta.env.VITE_HYBRID_LABELS_URL ||
  "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}";
const HYBRID_ROADS_TILES =
  import.meta.env.VITE_HYBRID_ROADS_URL ||
  "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}";
const TERRAIN_TILES =
  import.meta.env.VITE_TERRAIN_TILES_URL ||
  "https://tile.opentopomap.org/{z}/{x}/{y}.png";
const TERRAIN_DEM_TILES =
  import.meta.env.VITE_TERRAIN_DEM_URL ||
  "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png";

const INDIA_OVERVIEW = {
  center: [78.9629, 22.5937] as [number, number],
  zoom: 4.3,
};

const INDIA_LOCATIONS: Array<{ label: string; lon: number; lat: number; zoom: number }> = [
  { label: "India (All States)", lon: 78.9629, lat: 22.5937, zoom: 4.3 },
  { label: "New Delhi (NCR)", lon: 77.209, lat: 28.6139, zoom: 10.5 },
  { label: "Mumbai (Maharashtra)", lon: 72.8777, lat: 19.076, zoom: 10.5 },
  { label: "Bengaluru (Karnataka)", lon: 77.5946, lat: 12.9716, zoom: 10.5 },
  { label: "Chennai (Tamil Nadu)", lon: 80.2707, lat: 13.0827, zoom: 10.5 },
  { label: "Hyderabad (Telangana)", lon: 78.4867, lat: 17.385, zoom: 10.5 },
  { label: "Kolkata (West Bengal)", lon: 88.3639, lat: 22.5726, zoom: 10.5 },
  { label: "Leh (Ladakh)", lon: 77.5771, lat: 34.1526, zoom: 10.0 },
  { label: "Srinagar (J&K)", lon: 74.7973, lat: 34.0837, zoom: 10.5 },
  { label: "Jaipur (Rajasthan)", lon: 75.7873, lat: 26.9124, zoom: 10.5 },
  { label: "Jaisalmer (Rajasthan)", lon: 70.9083, lat: 26.9157, zoom: 11.2 },
  { label: "Pune (Maharashtra)", lon: 73.8567, lat: 18.5204, zoom: 10.5 },
  { label: "Guwahati (Assam)", lon: 91.7362, lat: 26.1445, zoom: 10.5 },
  { label: "Ahmedabad (Gujarat)", lon: 72.5714, lat: 23.0225, zoom: 10.5 },
];

function makeMapStyle(style: MapBaseStyle): maplibregl.StyleSpecification {
  if (style === "satellite") {
    return {
      version: 8,
      sources: {
        base: {
          type: "raster",
          tiles: [SATELLITE_TILES],
          tileSize: 256,
          attribution: "Imagery © Esri",
        },
      },
      layers: [{ id: "base-tiles", type: "raster", source: "base", minzoom: 0, maxzoom: 19 }],
    };
  }
  if (style === "hybrid") {
    return {
      version: 8,
      sources: {
        base: {
          type: "raster",
          tiles: [SATELLITE_TILES],
          tileSize: 256,
          attribution: "Imagery, Roads & Labels © Esri",
        },
        roads: {
          type: "raster",
          tiles: [HYBRID_ROADS_TILES],
          tileSize: 256,
        },
        labels: {
          type: "raster",
          tiles: [HYBRID_LABEL_TILES],
          tileSize: 256,
        },
      },
      layers: [
        { id: "base-tiles", type: "raster", source: "base", minzoom: 0, maxzoom: 19 },
        { id: "hybrid-roads", type: "raster", source: "roads", minzoom: 0, maxzoom: 19 },
        { id: "hybrid-labels", type: "raster", source: "labels", minzoom: 0, maxzoom: 19 },
      ],
    };
  }
  if (style === "terrain") {
    return {
      version: 8,
      sources: {
        base: {
          type: "raster",
          tiles: [TERRAIN_TILES],
          tileSize: 256,
          attribution: "Map data © OpenStreetMap, SRTM | Style © OpenTopoMap",
        },
      },
      layers: [{ id: "base-tiles", type: "raster", source: "base", minzoom: 0, maxzoom: 17 }],
    };
  }
  return {
    version: 8,
    sources: {
      base: {
        type: "raster",
        tiles: [DEFAULT_OSM_TILES],
        tileSize: 256,
        attribution: "© OpenStreetMap contributors",
      },
    },
    layers: [{ id: "base-tiles", type: "raster", source: "base", minzoom: 0, maxzoom: 19 }],
  };
}

export const ForceViewMapPage: React.FC = () => {
  const { user } = useAuth();
  const { online, pushToast } = useNotifications();
  const isCommander = user?.role === "commander";

  const mapShellRef = useRef<HTMLDivElement | null>(null);
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const drawRef = useRef<TerraDraw | null>(null);
  const mountedRef = useRef(true);
  const markersRef = useRef<
    Map<number, { marker: maplibregl.Marker; root: HTMLButtonElement }>
  >(new Map());
  const gpsMarkerRef = useRef<maplibregl.Marker | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const [viewMode, setViewMode] = useState<"2d" | "cesium" | "three">("2d");
  const [baseStyle, setBaseStyle] = useState<MapBaseStyle>("osm");
  const [drawMode, setDrawMode] = useState<"idle" | "polygon" | "rectangle">("idle");
  const [isTilted, setIsTilted] = useState(false);
  const [terrain3d, setTerrain3d] = useState(false);
  const [legendOpen, setLegendOpen] = useState(true);
  const [mapLoading, setMapLoading] = useState(true);
  const [tileError, setTileError] = useState<string | null>(null);
  const [selectedRegion, setSelectedRegion] = useState("India (All States)");

  const [layersOpen, setLayersOpen] = useState(false);
  const [showAssetsLayer, setShowAssetsLayer] = useState(true);
  const [showAoisLayer, setShowAoisLayer] = useState(true);

  const [searchQuery, setSearchQuery] = useState("");
  const [mouseCoords, setMouseCoords] = useState<{
    lat: number;
    lon: number;
    zoom: number;
    pitch: number;
  } | null>(null);

  const [assets, setAssets] = useState<Asset[]>([]);
  const [aois, setAois] = useState<GeoAOI[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [colorByRisk, setColorByRisk] = useState(false);
  const [riskByAssetId, setRiskByAssetId] = useState<Record<number, "LOW" | "MEDIUM" | "HIGH">>({});
  const [selectedRisk, setSelectedRisk] = useState<AssetRiskResult | null>(null);
  const [selectedMaint, setSelectedMaint] = useState<MaintenanceRecord[]>([]);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [locating, setLocating] = useState(false);
  const [gpsFix, setGpsFix] = useState<{
    lat: number;
    lon: number;
    accuracy: number;
    timestamp: string;
  } | null>(null);
  const [gpsError, setGpsError] = useState<string | null>(null);

  const [grantsOpen, setGrantsOpen] = useState(false);
  const [grants, setGrants] = useState<VisibilityGrant[]>([]);
  const [grantUnit, setGrantUnit] = useState("Bravo Battery");
  const [grantReason, setGrantReason] = useState(
    "Fictional training exercise visibility"
  );

  const [aoiDrawerOpen, setAoiDrawerOpen] = useState(false);
  const [confirmDeleteAoiId, setConfirmDeleteAoiId] = useState<number | null>(null);
  const [pendingDrawnGeom, setPendingDrawnGeom] = useState<Record<string, unknown> | null>(null);
  const [aoiName, setAoiName] = useState("");
  const [aoiNotes, setAoiNotes] = useState("");
  const [savingAoi, setSavingAoi] = useState(false);
  const [analysis, setAnalysis] = useState<GeoAOIAnalysis | null>(null);

  const handleSelectAsset = useCallback((id: number) => {
    setSelectedId(id);
  }, []);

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
      intelligenceApi
        .getTopRiskyAssets(20)
        .then((list) => {
          const map: Record<number, "LOW" | "MEDIUM" | "HIGH"> = {};
          for (const item of list) map[item.asset_id] = item.risk_level;
          setRiskByAssetId(map);
        })
        .catch(() => {});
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
        if (isOfflineOrNetworkError(err)) {
          try {
            const cachedAssets = await db.syncMeta.get("cached_assets");
            const cachedAois = await db.syncMeta.get("cached_aois");
            if (Array.isArray(cachedAssets?.value)) setAssets(cachedAssets.value as Asset[]);
            if (Array.isArray(cachedAois?.value)) setAois(cachedAois.value as GeoAOI[]);
          } catch {
            // Ignore
          }
          setError(null);
        } else {
          setError(extractErrorMessage(err, "Telemetry connection interrupted"));
        }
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
    (map: maplibregl.Map, aoiList: GeoAOI[], visible: boolean) => {
      if (!map.isStyleLoaded()) return;
      const fc: GeoJSON.FeatureCollection = {
        type: "FeatureCollection",
        features: visible
          ? aoiList.map((a) => ({
              type: "Feature",
              id: a.id,
              geometry: a.geometry as GeoJSON.Geometry,
              properties: { name: a.name, unit_name: a.unit_name },
            }))
          : [],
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
        paint: { "fill-color": "#79845A", "fill-opacity": 0.2 },
      });
      map.addLayer({
        id: "sainik-aois-line",
        type: "line",
        source: "sainik-aois",
        paint: { "line-color": "#D5A441", "line-width": 2 },
      });
    },
    []
  );

  // Initialize MapLibre + TerraDraw when in 2D mode
  useEffect(() => {
    if (viewMode !== "2d") return;
    const container = mapContainerRef.current;
    if (!container || mapRef.current) return;

    const map = new maplibregl.Map({
      container,
      style: makeMapStyle(baseStyle),
      center: INDIA_OVERVIEW.center,
      zoom: INDIA_OVERVIEW.zoom,
      pitch: isTilted ? 52 : 0,
      maxPitch: 75,
    });

    map.addControl(
      new maplibregl.NavigationControl({ showCompass: true, visualizePitch: true }),
      "top-right"
    );
    if (typeof maplibregl.ScaleControl === "function") {
      map.addControl(
        new maplibregl.ScaleControl({ maxWidth: 120, unit: "metric" }),
        "bottom-right"
      );
    }

    map.on("mousemove", (e) => {
      setMouseCoords({
        lat: Number(e.lngLat.lat.toFixed(5)),
        lon: Number(e.lngLat.lng.toFixed(5)),
        zoom: Number((map.getZoom?.() ?? INDIA_OVERVIEW.zoom).toFixed(1)),
        pitch: Math.round(map.getPitch?.() ?? 0),
      });
    });

    const draw = new TerraDraw({
      adapter: new TerraDrawMapLibreGLAdapter({ map }),
      modes: [
        new TerraDrawSelectMode({}),
        new TerraDrawPolygonMode(),
        new TerraDrawRectangleMode(),
      ],
    });

    map.on("load", () => {
      setMapLoading(false);
      setTileError(null);
      syncAoiLayers(map, aois, showAoisLayer);
      try {
        if (!map.getSource?.("terrarium-dem")) {
          map.addSource?.("terrarium-dem", {
            type: "raster-dem",
            tiles: [TERRAIN_DEM_TILES],
            tileSize: 256,
            encoding: "terrarium",
            maxzoom: 15,
          });
        }
      } catch {
        // Ignore in headless/mocked environments
      }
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
      syncAoiLayers(map, aois, showAoisLayer);
    });

    map.on("error", () => {
      if (mountedRef.current) {
        setMapLoading(false);
        setTileError("Map tile request failed or was interrupted.");
      }
    });

    const ro = new ResizeObserver(() => {
      map.resize();
    });
    ro.observe(container);

    mapRef.current = map;
    drawRef.current = draw;

    return () => {
      ro.disconnect();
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
      syncAoiLayers(map, aois, showAoisLayer);
    }
  }, [aois, showAoisLayer, syncAoiLayers]);

  const filteredAssets = useMemo(() => {
    if (statusFilter === "all") return assets;
    return assets.filter((a) => a.status === statusFilter);
  }, [assets, statusFilter]);

  const selectedAsset = useMemo(
    () => assets.find((a) => a.id === selectedId) || null,
    [assets, selectedId]
  );

  useEffect(() => {
    if (!selectedId) {
      setSelectedRisk(null);
      setSelectedMaint([]);
      return;
    }
    let cancelled = false;
    intelligenceApi
      .getAssetRisk(selectedId)
      .then((d) => {
        if (!cancelled) setSelectedRisk(d);
      })
      .catch(() => {});
    maintenanceApi
      .list({ asset_id: selectedId })
      .then((rows) => {
        if (!cancelled) setSelectedMaint(rows.slice(0, 3));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [selectedId]);

  // Sync markers in-place without duplicating
  useEffect(() => {
    const map = mapRef.current;
    if (!map || viewMode !== "2d") return;

    const visibleList = showAssetsLayer ? filteredAssets : [];
    const visibleIds = new Set(visibleList.map((a) => a.id));

    markersRef.current.forEach((entry, id) => {
      if (!visibleIds.has(id)) {
        entry.marker.remove();
        markersRef.current.delete(id);
      }
    });

    visibleList.forEach((asset) => {
      if (
        !Number.isFinite(asset.latitude) ||
        !Number.isFinite(asset.longitude) ||
        Math.abs(asset.latitude) > 90 ||
        Math.abs(asset.longitude) > 180
      ) {
        return;
      }

      const color = STATUS_HEX[asset.status] || "#79845A";
      const existing = markersRef.current.get(asset.id);

      if (existing) {
        existing.marker.setLngLat([asset.longitude, asset.latitude]);
        const dot = existing.root.querySelector<HTMLSpanElement>("[data-dot]");
        if (dot) dot.style.backgroundColor = color;
        const typeEl = existing.root.querySelector<HTMLSpanElement>("[data-type]");
        if (typeEl) typeEl.textContent = asset.asset_type;
        existing.root.style.borderColor =
          selectedId === asset.id ? "#D5A441" : "#344238";
        return;
      }

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className =
        "flex items-center gap-1.5 rounded border bg-[#101713]/95 px-2 py-1 text-left shadow-lg transition hover:border-[#79845A] focus:outline-none";
      btn.style.borderColor = selectedId === asset.id ? "#D5A441" : "#344238";

      const dot = document.createElement("span");
      dot.setAttribute("data-dot", "true");
      dot.className = "h-2.5 w-2.5 shrink-0 rounded-full";
      dot.style.backgroundColor = color;

      const textWrap = document.createElement("span");
      textWrap.className = "flex flex-col leading-tight";

      const codeSpan = document.createElement("span");
      codeSpan.className = "font-mono text-[10px] font-bold text-[#E7EBDD]";
      codeSpan.textContent = asset.code;

      const typeSpan = document.createElement("span");
      typeSpan.setAttribute("data-type", "true");
      typeSpan.className = "text-[9px] text-[#A7B09F]";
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
  }, [filteredAssets, selectedId, viewMode, showAssetsLayer]);

  const handleStyleChange = (next: MapBaseStyle) => {
    setBaseStyle(next);
    if (viewMode === "2d") {
      mapRef.current?.setStyle(makeMapStyle(next));
    }
  };

  const handleRecenter = () => {
    setIsTilted(false);
    setSelectedRegion("India (All States)");
    mapRef.current?.flyTo({
      center: INDIA_OVERVIEW.center,
      zoom: INDIA_OVERVIEW.zoom,
      bearing: 0,
      pitch: 0,
    });
  };

  const clearGpsMarker = () => {
    gpsMarkerRef.current?.remove();
    gpsMarkerRef.current = null;
    setGpsFix(null);
    setGpsError(null);
  };

  const handleLocateMe = () => {
    if (locating) return;
    setGpsError(null);
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      const msg = "Browser geolocation API is not supported on this device.";
      setGpsError(msg);
      pushToast({
        title: "GPS Unavailable",
        message: msg,
        variant: "warning",
      });
      return;
    }
    const isLocalHost =
      typeof window !== "undefined" &&
      (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1");
    if (typeof window !== "undefined" && window.isSecureContext === false && !isLocalHost) {
      const msg = "Device geolocation requires an HTTPS connection.";
      setGpsError(msg);
      pushToast({
        title: "HTTPS Required for GPS",
        message: msg,
        variant: "warning",
      });
      return;
    }

    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (!mountedRef.current) return;
        setLocating(false);
        const { latitude, longitude, accuracy } = pos.coords;
        if (
          !Number.isFinite(latitude) ||
          !Number.isFinite(longitude) ||
          Math.abs(latitude) > 90 ||
          Math.abs(longitude) > 180
        ) {
          const msg = "Received invalid GPS coordinates from device.";
          setGpsError(msg);
          pushToast({
            title: "Invalid GPS Coordinates",
            message: msg,
            variant: "warning",
          });
          return;
        }
        const fix = {
          lat: latitude,
          lon: longitude,
          accuracy: Math.round(accuracy || 0),
          timestamp: new Date(pos.timestamp || Date.now()).toLocaleTimeString(),
        };
        setGpsFix(fix);
        setGpsError(null);

        if (mapRef.current) {
          gpsMarkerRef.current?.remove();
          const el = document.createElement("div");
          el.className = "sainik-gps-marker";
          el.setAttribute("aria-label", "Your device GPS position");
          el.style.width = "18px";
          el.style.height = "18px";
          el.style.borderRadius = "9999px";
          el.style.background = "#38bdf8";
          el.style.border = "3px solid #ffffff";
          el.style.boxShadow = "0 0 0 6px rgba(56, 189, 248, 0.28)";

          const popup = new maplibregl.Popup({ offset: 14 }).setHTML(
            `<div style="font-family:monospace;font-size:11px;color:#101713"><strong>Device GPS Fix</strong><br/>Lat: ${latitude.toFixed(5)}, Lon: ${longitude.toFixed(5)}<br/>Accuracy: ±${fix.accuracy}m · ${fix.timestamp}</div>`
          );

          gpsMarkerRef.current = new maplibregl.Marker({ element: el })
            .setLngLat([longitude, latitude])
            .setPopup(popup)
            .addTo(mapRef.current);

          mapRef.current.flyTo({
            center: [longitude, latitude],
            zoom: 13.5,
            essential: true,
          });
        }

        pushToast({
          title: "Device GPS Fix",
          message: `Centered at ${latitude.toFixed(4)}, ${longitude.toFixed(4)} (±${fix.accuracy}m)`,
          variant: "success",
        });
      },
      (err) => {
        if (!mountedRef.current) return;
        setLocating(false);
        gpsMarkerRef.current?.remove();
        gpsMarkerRef.current = null;
        setGpsFix(null);
        let msg = err.message || "Location permission denied or unavailable.";
        if (err.code === 1) {
          msg = "Location permission denied. Allow location access in browser site settings.";
        } else if (err.code === 2) {
          msg = "Device GPS position is currently unavailable.";
        } else if (err.code === 3) {
          msg = "GPS fix timed out after 15 seconds. Retry in an open area.";
        }
        setGpsError(msg);
        pushToast({
          title: "GPS Permission / Fix Failed",
          message: msg,
          variant: "warning",
        });
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  };

  const handleIndiaJump = (label: string) => {
    setSelectedRegion(label);
    const target = INDIA_LOCATIONS.find((l) => l.label === label);
    if (!target) return;
    mapRef.current?.flyTo({
      center: [target.lon, target.lat],
      zoom: target.zoom,
      essential: true,
      duration: 1200,
    });
  };

  const handleToggleTerrain3d = (enabled: boolean) => {
    setTerrain3d(enabled);
    const map = mapRef.current;
    if (!map || typeof map.setTerrain !== "function") return;
    try {
      if (enabled) {
        if (!map.getSource?.("terrarium-dem")) {
          map.addSource?.("terrarium-dem", {
            type: "raster-dem",
            tiles: [TERRAIN_DEM_TILES],
            tileSize: 256,
            encoding: "terrarium",
            maxzoom: 15,
          });
        }
        map.setTerrain({ source: "terrarium-dem", exaggeration: 1.35 });
        if (!isTilted) {
          setIsTilted(true);
          map.easeTo?.({ pitch: 48, duration: 500 });
        }
      } else {
        map.setTerrain(null);
      }
    } catch {
      // Safe fallback
    }
  };

  const handleResetNorth = () => {
    mapRef.current?.easeTo({ bearing: 0, pitch: 0, duration: 400 });
    setIsTilted(false);
  };

  const handleToggleTilt = () => {
    const next = !isTilted;
    setIsTilted(next);
    mapRef.current?.easeTo({ pitch: next ? 52 : 0, duration: 450 });
  };

  const handleFitAssets = () => {
    const map = mapRef.current;
    if (!map || filteredAssets.length === 0) return;
    const bounds = new maplibregl.LngLatBounds();
    filteredAssets.forEach((a) => bounds.extend([a.longitude, a.latitude]));
    map.fitBounds(bounds, { padding: 60, maxZoom: 14 });
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;

    // Coordinate pair check: "26.9124, 70.9083"
    const coordMatch = q.match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
    if (coordMatch) {
      const lat = Number(coordMatch[1]);
      const lon = Number(coordMatch[2]);
      if (Math.abs(lat) <= 90 && Math.abs(lon) <= 180) {
        mapRef.current?.flyTo({ center: [lon, lat], zoom: 14 });
        pushToast({
          title: "Sector Focus",
          message: `Moved to ${lat.toFixed(4)}, ${lon.toFixed(4)}`,
          variant: "info",
        });
        return;
      }
    }

    const lower = q.toLowerCase();
    const match = assets.find(
      (a) =>
        a.code.toLowerCase().includes(lower) ||
        a.name.toLowerCase().includes(lower) ||
        a.unit_name.toLowerCase().includes(lower)
    );
    if (match) {
      setSelectedId(match.id);
      mapRef.current?.flyTo({ center: [match.longitude, match.latitude], zoom: 14 });
    } else {
      pushToast({
        title: "Not Found",
        message: "No matching asset or valid lat, lon coordinate.",
        variant: "warning",
      });
    }
  };

  const handleFullscreen = () => {
    if (!mapShellRef.current) return;
    if (!document.fullscreenElement) {
      void mapShellRef.current.requestFullscreen?.();
    } else {
      void document.exitFullscreen?.();
    }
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
    <div className="flex h-[calc(100vh-7.5rem)] flex-col gap-2.5">
      <OfflineBanner
        online={online}
        cachedAt={lastUpdated?.toISOString() ?? null}
        hasCachedData={assets.length > 0}
        moduleName="ForceView Live Map (External map tiles & live telemetry require internet)"
      />
      {/* Command Map Toolbar */}
      <div className="flex flex-col gap-2 rounded border border-[#344238] bg-[#19231D] p-2.5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <h1 className="text-base font-semibold tracking-wide text-[#E7EBDD]">
              ForceView Live GIS &amp; 3D Twin
            </h1>
            <p className="font-mono text-[11px] text-[#A7B09F]">
              {filteredAssets.length}/{assets.length} ASSETS · {aois.length} AOIs
              {lastUpdated ? ` · SYNC ${lastUpdated.toLocaleTimeString()}` : ""}
              {!online ? " · OFFLINE CACHE" : ""}
            </p>
          </div>

          <form onSubmit={handleSearchSubmit} className="relative flex items-center">
            <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[#A7B09F]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search code or lat, lon..."
              aria-label="Search asset or coordinates"
              className="w-48 rounded border border-[#344238] bg-[#101713] py-1 pl-8 pr-2 text-xs text-[#E7EBDD] placeholder-[#A7B09F]/60 focus:border-[#79845A] focus:outline-none"
            />
          </form>

          {viewMode === "2d" && (
            <select
              aria-label="Explore India region"
              value={selectedRegion}
              onChange={(e) => handleIndiaJump(e.target.value)}
              className="rounded border border-[#344238] bg-[#101713] px-2.5 py-1 text-xs text-[#E7EBDD] focus:border-[#79845A] focus:outline-none"
            >
              {INDIA_LOCATIONS.map((loc) => (
                <option key={loc.label} value={loc.label}>
                  {loc.label}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* 2D / 3D Mode Switcher */}
          <div className="inline-flex rounded border border-[#344238] bg-[#101713] p-0.5">
            <button
              type="button"
              onClick={() => setViewMode("2d")}
              className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-medium ${
                viewMode === "2d"
                  ? "bg-[#526B45] text-[#E7EBDD]"
                  : "text-[#A7B09F] hover:text-[#E7EBDD]"
              }`}
            >
              <MapIcon className="h-3.5 w-3.5" />
              2D Map
            </button>
            <button
              type="button"
              onClick={() => setViewMode("cesium")}
              className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-medium ${
                viewMode === "cesium"
                  ? "bg-[#526B45] text-[#E7EBDD]"
                  : "text-[#A7B09F] hover:text-[#E7EBDD]"
              }`}
            >
              <Globe className="h-3.5 w-3.5" />
              3D Globe
            </button>
            <button
              type="button"
              onClick={() => setViewMode("three")}
              className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-medium ${
                viewMode === "three"
                  ? "bg-[#526B45] text-[#E7EBDD]"
                  : "text-[#A7B09F] hover:text-[#E7EBDD]"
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
              className={`rounded border px-2 py-1 text-[11px] font-medium uppercase tracking-wide transition ${
                statusFilter === st
                  ? "border-[#79845A] bg-[#526B45]/30 text-[#E7EBDD]"
                  : "border-[#344238] bg-[#202C24] text-[#A7B09F] hover:text-[#E7EBDD]"
              }`}
            >
              {st}
            </button>
          ))}

          {viewMode !== "2d" && (
            <button
              type="button"
              onClick={() => setColorByRisk((v) => !v)}
              className={`rounded border px-2 py-1 text-[11px] font-medium uppercase tracking-wide ${
                colorByRisk
                  ? "border-[#D5A441] bg-[#D5A441]/20 text-[#D5A441]"
                  : "border-[#344238] bg-[#202C24] text-[#A7B09F] hover:text-[#E7EBDD]"
              }`}
              title="Color 3D assets by Predictive Risk (Synthetic/Demo)"
            >
              Risk View
            </button>
          )}

          {viewMode === "2d" && (
            <>
              <button
                type="button"
                onClick={() => activateDrawMode("polygon")}
                className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] ${
                  drawMode === "polygon"
                    ? "border-[#D5A441] bg-[#D5A441]/15 text-[#D5A441]"
                    : "border-[#344238] bg-[#202C24] text-[#E7EBDD]"
                }`}
              >
                <Pentagon className="h-3.5 w-3.5" />
                Draw Polygon
              </button>
              <button
                type="button"
                onClick={() => activateDrawMode("rectangle")}
                className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] ${
                  drawMode === "rectangle"
                    ? "border-[#D5A441] bg-[#D5A441]/15 text-[#D5A441]"
                    : "border-[#344238] bg-[#202C24] text-[#E7EBDD]"
                }`}
              >
                <Square className="h-3.5 w-3.5" />
                Draw Box
              </button>
              <button
                type="button"
                onClick={handleToggleTilt}
                className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] ${
                  isTilted
                    ? "border-[#79845A] bg-[#526B45]/30 text-[#E7EBDD]"
                    : "border-[#344238] bg-[#202C24] text-[#E7EBDD]"
                }`}
                title="Toggle 2D Top-Down / 3D Tilt"
              >
                {isTilted ? "2D Top" : "3D Tilt"}
              </button>
              <button
                type="button"
                onClick={handleResetNorth}
                className="inline-flex items-center gap-1 rounded border border-[#344238] bg-[#202C24] px-2 py-1 text-[11px] text-[#E7EBDD]"
                title="Reset North"
              >
                <Compass className="h-3.5 w-3.5 text-[#79845A]" />
                North
              </button>
              <button
                type="button"
                onClick={handleFitAssets}
                className="inline-flex items-center gap-1 rounded border border-[#344238] bg-[#202C24] px-2 py-1 text-[11px] text-[#E7EBDD]"
                title="Fit Visible Assets"
              >
                Fit
              </button>
              <button
                type="button"
                onClick={handleRecenter}
                className="inline-flex items-center gap-1 rounded border border-[#344238] bg-[#202C24] px-2 py-1 text-[11px] text-[#E7EBDD]"
              >
                <RotateCcw className="h-3.5 w-3.5 text-[#79845A]" />
                Center
              </button>
              <button
                type="button"
                onClick={handleLocateMe}
                disabled={locating}
                className="inline-flex items-center gap-1 rounded border border-[#344238] bg-[#202C24] px-2 py-1 text-[11px] text-[#E7EBDD] disabled:opacity-60"
                title="Center on device GPS (requires browser permission)"
              >
                <Navigation className={`h-3.5 w-3.5 text-[#38bdf8] ${locating ? "animate-pulse" : ""}`} />
                {locating ? "Locating..." : "Locate"}
              </button>
            </>
          )}

          {viewMode !== "three" && (
            <button
              type="button"
              onClick={() => setLayersOpen((o) => !o)}
              className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] ${
                layersOpen
                  ? "border-[#79845A] bg-[#526B45]/30 text-[#E7EBDD]"
                  : "border-[#344238] bg-[#202C24] text-[#E7EBDD]"
              }`}
            >
              <Layers className="h-3.5 w-3.5 text-[#79845A]" />
              Layers
            </button>
          )}

          <button
            type="button"
            onClick={() => setAoiDrawerOpen((o) => !o)}
            className="inline-flex items-center gap-1 rounded border border-[#344238] bg-[#202C24] px-2 py-1 text-[11px] text-[#E7EBDD]"
          >
            AOIs ({aois.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setGrantsOpen((o) => !o);
              void loadGrants();
            }}
            className="inline-flex items-center gap-1 rounded border border-[#344238] bg-[#202C24] px-2 py-1 text-[11px] text-[#E7EBDD]"
          >
            <Shield className="h-3.5 w-3.5 text-[#79845A]" />
            Privacy
          </button>
          <button
            type="button"
            onClick={fetchTelemetry}
            className="inline-flex items-center gap-1 rounded border border-[#344238] bg-[#202C24] px-2 py-1 text-[11px] text-[#E7EBDD]"
          >
            <RefreshCw className="h-3.5 w-3.5 text-[#79845A]" />
            Sync
          </button>
          <button
            type="button"
            onClick={handleFullscreen}
            className="inline-flex items-center rounded border border-[#344238] bg-[#202C24] p-1.5 text-[#E7EBDD]"
            title="Fullscreen Map"
            aria-label="Fullscreen Map"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {!online && (
        <div className="rounded border border-[#D5A441]/50 bg-[#D5A441]/10 px-3 py-1.5 text-xs text-[#D5A441]">
          Offline mode: showing locally cached assets &amp; AOIs. Online OSM/Satellite/Terrain &amp; CesiumJS imagery require network connectivity; 3D Three.js Mesh remains available offline.
        </div>
      )}

      {gpsFix && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-sky-500/40 bg-sky-500/10 px-3 py-1.5 text-xs text-sky-200">
          <span>
            GPS Fix: {gpsFix.lat.toFixed(5)}, {gpsFix.lon.toFixed(5)} (±{gpsFix.accuracy}m · {gpsFix.timestamp})
          </span>
          <button
            type="button"
            onClick={clearGpsMarker}
            className="rounded border border-sky-400/40 px-2 py-0.5 text-[10px] hover:bg-sky-400/15"
          >
            Clear GPS Pin
          </button>
        </div>
      )}

      {gpsError && (
        <div className="rounded border border-[#D5A441]/50 bg-[#D5A441]/10 px-3 py-1.5 text-xs text-[#D5A441]">
          GPS Status: {gpsError}
        </div>
      )}

      {error && (
        <div className="rounded border border-[#C65B50]/50 bg-[#C65B50]/10 px-3 py-1.5 text-xs text-[#C65B50]">
          {error}
        </div>
      )}

      {/* Map Viewport */}
      <div
        ref={mapShellRef}
        className="relative flex-1 overflow-hidden rounded border border-[#344238] bg-[#19231D]"
      >
        {loading && assets.length === 0 && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-[#101713]/80 text-sm text-[#A7B09F]">
            Initializing ForceView sector telemetry...
          </div>
        )}

        {tileError && online && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#C65B50]/40 bg-[#C65B50]/15 px-3 py-1.5 text-xs text-[#E7EBDD]">
            <span>{tileError}</span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setTileError(null);
                  setMapLoading(true);
                  mapRef.current?.setStyle(makeMapStyle(baseStyle));
                }}
                className="rounded border border-[#344238] bg-[#202C24] px-2 py-0.5 text-[11px] font-medium hover:bg-white/10"
              >
                Retry Tiles
              </button>
              {baseStyle !== "osm" && (
                <button
                  type="button"
                  onClick={() => {
                    setTileError(null);
                    handleStyleChange("osm");
                  }}
                  className="rounded bg-[#79845A] px-2 py-0.5 text-[11px] font-semibold text-[#101713]"
                >
                  Switch to OpenStreetMap
                </button>
              )}
            </div>
          </div>
        )}

        {viewMode === "2d" && (
          <>
            <div ref={mapContainerRef} className="h-full w-full min-h-[420px]" />
            {mapLoading && online && (
              <div className="pointer-events-none absolute left-3 top-3 z-10 rounded border border-[#344238] bg-[#101713]/90 px-2.5 py-1 text-[11px] text-[#A7B09F]">
                Loading map tiles...
              </div>
            )}

            {/* Map Legend */}
            <div className="absolute bottom-9 left-2 z-10 rounded border border-[#344238] bg-[#101713]/90 px-2.5 py-2 text-[11px] text-[#E7EBDD] shadow-lg">
              <div className="flex items-center justify-between gap-3">
                <span className="font-semibold uppercase tracking-wider text-[#79845A]">
                  Map Legend
                </span>
                <button
                  type="button"
                  onClick={() => setLegendOpen((v) => !v)}
                  className="text-[10px] text-[#A7B09F] hover:text-[#E7EBDD]"
                >
                  {legendOpen ? "Hide" : "Show"}
                </button>
              </div>
              {legendOpen && (
                <div className="mt-1.5 space-y-1 text-[10px] text-[#A7B09F]">
                  <div className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#526B45]" />
                    <span>Operational Asset</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#C65B50]" />
                    <span>Faulty Asset</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#D5A441]" />
                    <span>Maintenance</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm border border-[#D5A441] bg-[#79845A]/30" />
                    <span>Sector AOI</span>
                  </div>
                </div>
              )}
            </div>

            {mouseCoords && (
              <div className="pointer-events-none absolute bottom-2 left-2 z-10 flex items-center gap-1.5 rounded border border-[#344238] bg-[#101713]/90 px-2 py-0.5 font-mono text-[10px] text-[#A7B09F]">
                <Crosshair className="h-3 w-3 text-[#79845A]" />
                {mouseCoords.lat.toFixed(5)}, {mouseCoords.lon.toFixed(5)} · z{mouseCoords.zoom} · {mouseCoords.pitch}°
              </div>
            )}
          </>
        )}

        {viewMode === "cesium" && (
          <Suspense
            fallback={
              <div className="flex h-full min-h-[380px] items-center justify-center text-sm text-[#A7B09F]">
                Loading CesiumJS 3D Globe...
              </div>
            }
          >
            <CesiumGlobeViewer
              assets={showAssetsLayer ? filteredAssets : []}
              aois={showAoisLayer ? aois : []}
              baseStyle={baseStyle}
              selectedAssetId={selectedId}
              riskByAssetId={riskByAssetId}
              colorByRisk={colorByRisk}
              onSelectAsset={handleSelectAsset}
            />
          </Suspense>
        )}

        {viewMode === "three" && (
          <Suspense
            fallback={
              <div className="flex h-full min-h-[380px] items-center justify-center text-sm text-[#A7B09F]">
                Loading Three.js Tactical Mesh...
              </div>
            }
          >
            <ThreeTacticalViewer
              assets={showAssetsLayer ? filteredAssets : []}
              aois={showAoisLayer ? aois : []}
              selectedAssetId={selectedId}
              riskByAssetId={riskByAssetId}
              colorByRisk={colorByRisk}
              onSelectAsset={handleSelectAsset}
            />
          </Suspense>
        )}

        {/* Layer Control Panel */}
        {layersOpen && (
          <div className="absolute right-3 top-14 z-20 w-60 rounded border border-[#344238] bg-[#19231D]/95 p-3 text-xs shadow-2xl">
            <div className="mb-2 flex items-center justify-between">
              <span className="font-semibold uppercase tracking-wider text-[#79845A]">
                Map Layers &amp; Style
              </span>
              <button
                type="button"
                onClick={() => setLayersOpen(false)}
                className="text-[#A7B09F]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="mb-3 grid grid-cols-2 gap-1.5">
              {(
                [
                  ["osm", "Street (OSM)"],
                  ["satellite", "Satellite"],
                  ["hybrid", "Hybrid"],
                  ["terrain", "Terrain"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleStyleChange(key)}
                  className={`rounded border px-2 py-1 text-[11px] font-medium ${
                    baseStyle === key
                      ? "border-[#79845A] bg-[#526B45] text-[#E7EBDD]"
                      : "border-[#344238] bg-[#202C24] text-[#A7B09F] hover:text-[#E7EBDD]"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="space-y-1.5 border-t border-[#344238] pt-2">
              <label className="flex cursor-pointer items-center justify-between text-[#E7EBDD]">
                <span className="flex items-center gap-1.5">
                  <Eye className="h-3.5 w-3.5 text-[#79845A]" />
                  Fleet Assets ({filteredAssets.length})
                </span>
                <input
                  type="checkbox"
                  checked={showAssetsLayer}
                  onChange={(e) => setShowAssetsLayer(e.target.checked)}
                />
              </label>
              <label className="flex cursor-pointer items-center justify-between text-[#E7EBDD]">
                <span className="flex items-center gap-1.5">
                  <Eye className="h-3.5 w-3.5 text-[#D5A441]" />
                  Sector AOIs ({aois.length})
                </span>
                <input
                  type="checkbox"
                  checked={showAoisLayer}
                  onChange={(e) => setShowAoisLayer(e.target.checked)}
                />
              </label>
              {viewMode === "2d" && (
                <label className="flex cursor-pointer items-center justify-between text-[#E7EBDD]">
                  <span className="flex items-center gap-1.5">
                    <Mountain className="h-3.5 w-3.5 text-[#79845A]" />
                    3D Terrain Elevation
                  </span>
                  <input
                    type="checkbox"
                    checked={terrain3d}
                    onChange={(e) => handleToggleTerrain3d(e.target.checked)}
                  />
                </label>
              )}
            </div>
          </div>
        )}

        {/* AOI List & GeoTwin Analysis Drawer */}
        {aoiDrawerOpen && (
          <div className="absolute left-3 top-3 z-20 w-80 rounded border border-[#344238] bg-[#19231D]/95 p-4 text-xs shadow-2xl">
            <div className="mb-2 flex items-center justify-between">
              <span className="font-semibold uppercase tracking-wider text-[#79845A]">
                AOIs &amp; Tactical Analysis
              </span>
              <button
                type="button"
                onClick={() => setAoiDrawerOpen(false)}
                className="text-[#A7B09F]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <ul className="max-h-48 space-y-2 overflow-y-auto">
              {aois.map((a) => (
                <li key={a.id} className="rounded border border-[#344238] bg-[#202C24] p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#E7EBDD]">{a.name}</span>
                    <span className="font-mono text-[10px] text-[#79845A]">
                      {a.area_sq_km} km²
                    </span>
                  </div>
                  <p className="mt-0.5 text-[10px] text-[#A7B09F]">
                    {a.unit_name} • {a.created_by_name}
                  </p>
                  <div className="mt-2 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        setAnalysis(await gisApi.analyzeAoi(a.id));
                      }}
                      className="rounded border border-[#79845A]/50 bg-[#526B45]/25 px-2 py-0.5 text-[10px] font-semibold text-[#E7EBDD]"
                    >
                      Analyze AOI
                    </button>
                    {isCommander && confirmDeleteAoiId !== a.id && (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteAoiId(a.id)}
                        className="rounded p-0.5 text-[#C65B50] hover:bg-[#C65B50]/10"
                        aria-label={`Delete AOI ${a.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                    {isCommander && confirmDeleteAoiId === a.id && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={async () => {
                            await gisApi.deleteAoi(a.id);
                            setAois((prev) => prev.filter((x) => x.id !== a.id));
                            setConfirmDeleteAoiId(null);
                          }}
                          className="rounded bg-[#C65B50] px-1.5 py-0.5 text-[10px] font-semibold text-[#E7EBDD]"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteAoiId(null)}
                          className="text-[10px] text-[#A7B09F]"
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                  </div>
                </li>
              ))}
            </ul>
            {analysis && (
              <div className="mt-3 rounded border border-[#79845A]/50 bg-[#202C24] p-2.5">
                <p className="font-semibold text-[#79845A]">{analysis.name}</p>
                <p className="mt-1 text-[#E7EBDD]">
                  Assets inside: {analysis.assets_inside} (Op:{" "}
                  {analysis.operational_inside}, Faulty: {analysis.faulty_inside})
                </p>
                <p className="mt-0.5 text-[10px] text-[#A7B09F]">
                  Codes: {analysis.asset_codes.join(", ") || "None"}
                </p>
                <p className="mt-0.5 text-[10px] text-[#A7B09F]">
                  ML Worker: {analysis.ml_worker.status}
                </p>
              </div>
            )}
          </div>
        )}

        {/* Privacy Grants Drawer */}
        {grantsOpen && (
          <div className="absolute right-3 top-3 z-20 w-72 rounded border border-[#344238] bg-[#19231D]/95 p-4 text-xs shadow-2xl">
            <div className="mb-2 flex items-center justify-between">
              <span className="font-semibold uppercase tracking-wider text-[#79845A]">
                Unit Privacy &amp; Grants
              </span>
              <button
                type="button"
                onClick={() => setGrantsOpen(false)}
                className="text-[#A7B09F]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {isCommander && (
              <div className="mb-3 space-y-2 border-b border-[#344238] pb-3">
                <input
                  value={grantUnit}
                  onChange={(e) => setGrantUnit(e.target.value)}
                  placeholder="Unit name"
                  className="w-full rounded border border-[#344238] bg-[#202C24] px-2 py-1 text-[#E7EBDD]"
                />
                <input
                  value={grantReason}
                  onChange={(e) => setGrantReason(e.target.value)}
                  placeholder="Reason"
                  className="w-full rounded border border-[#344238] bg-[#202C24] px-2 py-1 text-[#E7EBDD]"
                />
                <button
                  type="button"
                  onClick={handleGrantVisibility}
                  className="w-full rounded bg-[#526B45] px-2 py-1 font-semibold text-[#E7EBDD]"
                >
                  Grant 60m Exercise Visibility
                </button>
              </div>
            )}
            <ul className="max-h-40 space-y-1.5 overflow-y-auto">
              {grants.length === 0 ? (
                <li className="text-[#A7B09F]">No temporary grants issued.</li>
              ) : (
                grants.map((g) => (
                  <li key={g.id} className="rounded border border-[#344238] bg-[#202C24] p-2">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[#E7EBDD]">
                        {g.unit_name}
                      </span>
                      <span
                        className={g.is_active ? "text-[#526B45]" : "text-[#A7B09F]"}
                      >
                        {g.is_active ? "ACTIVE" : "REVOKED"}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[10px] text-[#A7B09F]">{g.reason}</p>
                    {isCommander && g.is_active && (
                      <button
                        type="button"
                        onClick={async () => {
                          await enterpriseApi.revokeVisibilityGrant(g.id);
                          await loadGrants();
                        }}
                        className="mt-1 text-[10px] text-[#C65B50] hover:underline"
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
              className="w-full max-w-sm space-y-3 rounded border border-[#344238] bg-[#202C24] p-5 shadow-2xl"
            >
              <h2 className="text-base font-semibold text-[#E7EBDD]">
                Save Drawn AOI
              </h2>
              <input
                type="text"
                required
                minLength={2}
                value={aoiName}
                onChange={(e) => setAoiName(e.target.value)}
                placeholder="AOI Name"
                className="w-full rounded border border-[#344238] bg-[#101713] px-3 py-2 text-sm text-[#E7EBDD]"
              />
              <textarea
                rows={2}
                value={aoiNotes}
                onChange={(e) => setAoiNotes(e.target.value)}
                placeholder="Notes (optional)"
                className="w-full rounded border border-[#344238] bg-[#101713] px-3 py-2 text-sm text-[#E7EBDD]"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setPendingDrawnGeom(null);
                    drawRef.current?.clear();
                  }}
                  className="rounded border border-[#344238] px-3 py-1.5 text-xs text-[#A7B09F]"
                >
                  Discard
                </button>
                <button
                  type="submit"
                  disabled={savingAoi}
                  className="rounded bg-[#526B45] px-3 py-1.5 text-xs font-semibold text-[#E7EBDD]"
                >
                  {savingAoi ? "Saving..." : "Save AOI"}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Selected Asset Slide-over Panel */}
        {selectedAsset && (
          <div className="absolute bottom-3 left-3 right-3 z-20 rounded border border-[#344238] bg-[#19231D]/95 p-4 shadow-2xl sm:bottom-4 sm:left-4 sm:right-auto sm:w-80">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="font-mono text-xs font-semibold text-[#79845A]">
                  {selectedAsset.code}
                </span>
                <h3 className="text-base font-semibold text-[#E7EBDD]">
                  {selectedAsset.name}
                </h3>
                <p className="text-xs text-[#A7B09F]">
                  {selectedAsset.asset_type} • {selectedAsset.unit_name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="rounded p-1 text-[#A7B09F] hover:bg-[#202C24] hover:text-[#E7EBDD]"
                aria-label="Close asset details"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 flex items-center justify-between border-t border-[#344238] pt-3">
              <span className="text-xs text-[#A7B09F]">Status</span>
              <StatusBadge value={selectedAsset.status} />
            </div>

            <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
              <div className="rounded border border-[#344238] bg-[#202C24] p-2">
                <dt className="text-[#A7B09F]">Coordinates</dt>
                <dd className="mt-0.5 font-mono text-[#E7EBDD]">
                  {selectedAsset.latitude.toFixed(4)},{" "}
                  {selectedAsset.longitude.toFixed(4)}
                </dd>
              </div>
              <div className="rounded border border-[#344238] bg-[#202C24] p-2">
                <dt className="text-[#A7B09F]">Speed / Heading</dt>
                <dd className="mt-0.5 flex items-center gap-1 font-mono text-[#E7EBDD]">
                  <Navigation className="h-3 w-3 text-[#79845A]" />
                  {selectedAsset.speed_kmh} km/h ({selectedAsset.heading}°)
                </dd>
              </div>
            </dl>

            {selectedRisk && (
              <div className="mt-2.5 rounded border border-[#344238] bg-[#202C24] p-2.5 text-[11px]">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[#79845A]">Risk (Demo ML)</span>
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                      selectedRisk.risk_level === "HIGH"
                        ? "bg-[#C65B50]/20 text-[#C65B50]"
                        : selectedRisk.risk_level === "MEDIUM"
                        ? "bg-[#D5A441]/20 text-[#D5A441]"
                        : "bg-[#526B45]/25 text-[#E7EBDD]"
                    }`}
                  >
                    {selectedRisk.risk_level} ({Math.round(selectedRisk.risk_probability * 100)}%)
                  </span>
                </div>
                <ul className="mt-1 space-y-0.5 text-[10px] text-[#A7B09F]">
                  {selectedRisk.top_reasons.slice(0, 3).map((r) => (
                    <li key={r.feature}>• {r.label}: {r.value}</li>
                  ))}
                </ul>
              </div>
            )}

            {selectedMaint.length > 0 && (
              <div className="mt-2 rounded border border-[#344238] bg-[#202C24] p-2.5 text-[10px]">
                <p className="font-semibold text-[#79845A]">Maintenance History</p>
                {selectedMaint.map((m) => (
                  <p key={m.id} className="mt-0.5 truncate text-[#A7B09F]">
                    • {m.title} ({m.status})
                  </p>
                ))}
              </div>
            )}

            <p className="mt-3 text-[11px] text-[#A7B09F]">
              Last updated:{" "}
              {new Date(selectedAsset.last_updated).toLocaleString()}
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
