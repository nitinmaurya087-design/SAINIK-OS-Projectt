import React, { useEffect, useRef, useState } from "react";
import * as Cesium from "cesium";
import "cesium/Build/Cesium/Widgets/widgets.css";
import { Compass, Crosshair, Maximize2, RotateCcw, ZoomIn, ZoomOut } from "lucide-react";
import type { Asset, GeoAOI } from "../types";

export type MapBaseStyle = "osm" | "satellite" | "hybrid" | "terrain";

interface CesiumGlobeViewerProps {
  assets: Asset[];
  aois: GeoAOI[];
  baseStyle?: MapBaseStyle;
  selectedAssetId?: number | null;
  riskByAssetId?: Record<number, "LOW" | "MEDIUM" | "HIGH">;
  colorByRisk?: boolean;
  onSelectAsset: (assetId: number) => void;
}

const STATUS_CESIUM: Record<string, Cesium.Color> = {
  operational: Cesium.Color.fromCssColorString("#526B45"),
  faulty: Cesium.Color.fromCssColorString("#C65B50"),
  maintenance: Cesium.Color.fromCssColorString("#D5A441"),
};

const RISK_CESIUM: Record<string, Cesium.Color> = {
  LOW: Cesium.Color.fromCssColorString("#526B45"),
  MEDIUM: Cesium.Color.fromCssColorString("#D5A441"),
  HIGH: Cesium.Color.fromCssColorString("#C65B50"),
};

function createImageryProvider(style: MapBaseStyle): Cesium.ImageryProvider {
  if (style === "satellite" || style === "hybrid") {
    return new Cesium.UrlTemplateImageryProvider({
      url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
      credit: "Imagery © Esri",
      maximumLevel: 18,
    });
  }
  if (style === "terrain") {
    return new Cesium.UrlTemplateImageryProvider({
      url: "https://tile.opentopomap.org/{z}/{x}/{y}.png",
      credit: "Map data © OpenStreetMap, SRTM | Style © OpenTopoMap",
      maximumLevel: 17,
    });
  }
  return new Cesium.OpenStreetMapImageryProvider({
    url: "https://tile.openstreetmap.org/",
  });
}

export const CesiumGlobeViewer: React.FC<CesiumGlobeViewerProps> = ({
  assets,
  aois,
  baseStyle = "osm",
  selectedAssetId,
  riskByAssetId,
  colorByRisk = false,
  onSelectAsset,
}) => {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const viewerRef = useRef<Cesium.Viewer | null>(null);
  const onSelectRef = useRef(onSelectAsset);
  onSelectRef.current = onSelectAsset;

  const [webglError, setWebglError] = useState<string | null>(null);
  const [tilesLoading, setTilesLoading] = useState(true);
  const [tileStatus, setTileStatus] = useState<string>("Initializing 3D Globe...");
  const [cameraInfo, setCameraInfo] = useState({
    lat: 26.91,
    lon: 70.91,
    altKm: 18.0,
    headingDeg: 0,
    pitchDeg: -45,
  });

  // Create Cesium.Viewer ONCE per mount — never destroy on telemetry polls
  useEffect(() => {
    const el = containerRef.current;
    if (!el || viewerRef.current) return;

    try {
      Cesium.Ion.defaultAccessToken = "";
      const imageryProvider = createImageryProvider(baseStyle);

      const viewer = new Cesium.Viewer(el, {
        baseLayer: new Cesium.ImageryLayer(imageryProvider),
        terrainProvider: new Cesium.EllipsoidTerrainProvider(),
        baseLayerPicker: false,
        geocoder: false,
        homeButton: false,
        sceneModePicker: true,
        navigationHelpButton: false,
        animation: false,
        timeline: false,
        fullscreenButton: false,
        infoBox: false,
        selectionIndicator: false,
        requestRenderMode: false,
      });

      viewer.scene.backgroundColor = Cesium.Color.fromCssColorString("#101713");
      viewer.scene.globe.baseColor = Cesium.Color.fromCssColorString("#19231D");
      viewer.scene.globe.enableLighting = false;
      if (viewer.scene.skyAtmosphere) {
        viewer.scene.skyAtmosphere.show = true;
      }

      viewer.camera.setView({
        destination: Cesium.Cartesian3.fromDegrees(70.91, 26.79, 26000),
        orientation: {
          heading: Cesium.Math.toRadians(0),
          pitch: Cesium.Math.toRadians(-42),
          roll: 0,
        },
      });

      const removeTileProgress = viewer.scene.globe.tileLoadProgressEvent.addEventListener(
        (queued: number) => {
          if (queued === 0) {
            setTilesLoading(false);
            setTileStatus("3D Globe Ready");
          } else {
            setTilesLoading(true);
            setTileStatus(`Streaming imagery tiles (${queued})...`);
          }
        }
      );

      const removeRenderErr = viewer.scene.renderError.addEventListener(
        (_scene: Cesium.Scene, err: unknown) => {
          setWebglError(
            err instanceof Error ? err.message : "CesiumJS WebGL render error"
          );
        }
      );

      const updateCamTelemetry = () => {
        try {
          const carto = viewer.camera.positionCartographic;
          if (!carto) return;
          setCameraInfo({
            lat: Number(Cesium.Math.toDegrees(carto.latitude).toFixed(4)),
            lon: Number(Cesium.Math.toDegrees(carto.longitude).toFixed(4)),
            altKm: Number((carto.height / 1000).toFixed(2)),
            headingDeg: Math.round(Cesium.Math.toDegrees(viewer.camera.heading)),
            pitchDeg: Math.round(Cesium.Math.toDegrees(viewer.camera.pitch)),
          });
        } catch {
          // Ignore transient camera read during morph
        }
      };
      const removeCamChanged = viewer.camera.changed.addEventListener(updateCamTelemetry);
      viewer.camera.percentageChanged = 0.05;

      const handler = new Cesium.ScreenSpaceEventHandler(viewer.scene.canvas);
      handler.setInputAction((click: { position: Cesium.Cartesian2 }) => {
        const picked = viewer.scene.pick(click.position);
        if (Cesium.defined(picked) && picked.id?.properties?.assetId) {
          const val = picked.id.properties.assetId.getValue();
          if (typeof val === "number") {
            onSelectRef.current(val);
          }
        }
      }, Cesium.ScreenSpaceEventType.LEFT_CLICK);

      const ro = new ResizeObserver(() => {
        if (!viewer.isDestroyed()) {
          viewer.resize();
        }
      });
      ro.observe(el);

      viewerRef.current = viewer;

      // Clear initial loading banner after short fallback if tiles cached
      const timer = window.setTimeout(() => {
        setTilesLoading(false);
      }, 2500);

      return () => {
        window.clearTimeout(timer);
        ro.disconnect();
        removeTileProgress();
        removeRenderErr();
        removeCamChanged();
        handler.destroy();
        if (!viewer.isDestroyed()) {
          viewer.destroy();
        }
        viewerRef.current = null;
      };
    } catch (err) {
      setWebglError(
        err instanceof Error
          ? err.message
          : "WebGL unavailable for CesiumJS 3D Globe"
      );
      setTilesLoading(false);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Swap imagery layer cleanly without destroying the Viewer
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer || viewer.isDestroyed()) return;
    try {
      viewer.imageryLayers.removeAll();
      viewer.imageryLayers.addImageryProvider(createImageryProvider(baseStyle));
      if (baseStyle === "hybrid") {
        viewer.imageryLayers.addImageryProvider(
          new Cesium.UrlTemplateImageryProvider({
            url: "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}",
            credit: "Labels © Esri",
            maximumLevel: 18,
          })
        );
      }
    } catch {
      // Keep current imagery if swap fails
    }
  }, [baseStyle]);

  // Sync entities without resetting camera
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer || viewer.isDestroyed()) return;

    viewer.entities.removeAll();

    for (const aoi of aois) {
      if (aoi.geometry.type !== "Polygon") continue;
      const ring = (aoi.geometry.coordinates as number[][][])[0] || [];
      if (ring.length < 4) continue;
      const flatCoords: number[] = [];
      for (const pt of ring) {
        flatCoords.push(pt[0], pt[1]);
      }
      viewer.entities.add({
        id: `aoi-${aoi.id}`,
        name: aoi.name,
        polygon: {
          hierarchy: Cesium.Cartesian3.fromDegreesArray(flatCoords),
          material: Cesium.Color.fromCssColorString("#79845A").withAlpha(0.24),
          outline: true,
          outlineColor: Cesium.Color.fromCssColorString("#D5A441"),
          height: 0,
          extrudedHeight: 90,
        },
      });
    }

    for (const asset of assets) {
      const riskLvl = riskByAssetId?.[asset.id];
      const color =
        colorByRisk && riskLvl
          ? RISK_CESIUM[riskLvl] || Cesium.Color.fromCssColorString("#79845A")
          : STATUS_CESIUM[asset.status] || Cesium.Color.fromCssColorString("#79845A");
      const isSelected = asset.id === selectedAssetId;
      viewer.entities.add({
        id: `asset-${asset.id}`,
        name: `${asset.code} — ${asset.name}`,
        position: Cesium.Cartesian3.fromDegrees(asset.longitude, asset.latitude, 260),
        properties: { assetId: asset.id },
        polyline: {
          positions: Cesium.Cartesian3.fromDegreesArrayHeights([
            asset.longitude,
            asset.latitude,
            0,
            asset.longitude,
            asset.latitude,
            260,
          ]),
          width: 2,
          material: color.withAlpha(0.75),
        },
        point: {
          pixelSize: isSelected ? 16 : 12,
          color,
          outlineColor: isSelected
            ? Cesium.Color.fromCssColorString("#E7EBDD")
            : Cesium.Color.BLACK,
          outlineWidth: isSelected ? 3 : 2,
        },
        label: {
          text: asset.code,
          font: "11px monospace",
          fillColor: Cesium.Color.fromCssColorString("#E7EBDD"),
          outlineColor: Cesium.Color.BLACK,
          outlineWidth: 2,
          style: Cesium.LabelStyle.FILL_AND_OUTLINE,
          verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
          pixelOffset: new Cesium.Cartesian2(0, -14),
        },
      });
    }
  }, [assets, aois, selectedAssetId, riskByAssetId, colorByRisk]);

  const handleZoom = (direction: "in" | "out") => {
    const v = viewerRef.current;
    if (!v || v.isDestroyed()) return;
    const height = v.camera.positionCartographic?.height || 10000;
    const step = Math.max(300, height * 0.35);
    if (direction === "in") v.camera.zoomIn(step);
    else v.camera.zoomOut(step);
  };

  const handleResetNorth = () => {
    const v = viewerRef.current;
    if (!v || v.isDestroyed()) return;
    const c = v.camera.positionCartographic;
    v.camera.flyTo({
      destination: Cesium.Cartesian3.fromRadians(c.longitude, c.latitude, c.height),
      orientation: { heading: 0, pitch: Cesium.Math.toRadians(-90), roll: 0 },
      duration: 0.5,
    });
  };

  const handleResetSector = () => {
    const v = viewerRef.current;
    if (!v || v.isDestroyed()) return;
    v.camera.flyTo({
      destination: Cesium.Cartesian3.fromDegrees(70.91, 26.79, 26000),
      orientation: { heading: 0, pitch: Cesium.Math.toRadians(-42), roll: 0 },
      duration: 0.6,
    });
  };

  const handleRotate = (dir: "left" | "right") => {
    const v = viewerRef.current;
    if (!v || v.isDestroyed()) return;
    if (dir === "left") v.camera.rotateLeft(0.3);
    else v.camera.rotateRight(0.3);
  };

  const handleFullscreen = () => {
    if (!wrapperRef.current) return;
    if (!document.fullscreenElement) {
      void wrapperRef.current.requestFullscreen?.();
    } else {
      void document.exitFullscreen?.();
    }
  };

  if (webglError) {
    return (
      <div className="flex h-full min-h-[380px] flex-col items-center justify-center bg-[#101713] p-6 text-center">
        <p className="text-sm font-semibold text-[#D5A441]">
          CesiumJS 3D Globe Fallback
        </p>
        <p className="mt-1 max-w-md text-xs text-[#A7B09F]">{webglError}</p>
      </div>
    );
  }

  return (
    <div ref={wrapperRef} className="relative h-full w-full min-h-[380px] bg-[#101713]">
      <div ref={containerRef} className="h-full w-full min-h-[380px]" />

      {/* 3D Camera & Navigation Toolbar */}
      <div className="absolute bottom-8 left-3 z-10 flex flex-wrap items-center gap-1 rounded border border-[#344238] bg-[#19231D]/95 p-1 text-[11px] text-[#E7EBDD] shadow-lg">
        <button
          type="button"
          onClick={() => handleZoom("in")}
          className="rounded p-1.5 hover:bg-[#526B45]/30"
          title="Zoom In"
          aria-label="3D Zoom In"
        >
          <ZoomIn className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => handleZoom("out")}
          className="rounded p-1.5 hover:bg-[#526B45]/30"
          title="Zoom Out"
          aria-label="3D Zoom Out"
        >
          <ZoomOut className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => handleRotate("left")}
          className="rounded px-2 py-1 hover:bg-[#526B45]/30"
          title="Rotate Left"
        >
          ↺
        </button>
        <button
          type="button"
          onClick={() => handleRotate("right")}
          className="rounded px-2 py-1 hover:bg-[#526B45]/30"
          title="Rotate Right"
        >
          ↻
        </button>
        <button
          type="button"
          onClick={handleResetNorth}
          className="inline-flex items-center gap-1 rounded px-2 py-1 hover:bg-[#526B45]/30"
          title="Reset North Top-Down"
        >
          <Compass className="h-3.5 w-3.5 text-[#79845A]" />
          North
        </button>
        <button
          type="button"
          onClick={handleResetSector}
          className="inline-flex items-center gap-1 rounded px-2 py-1 hover:bg-[#526B45]/30"
          title="Reset 3D Sector View"
        >
          <RotateCcw className="h-3.5 w-3.5 text-[#79845A]" />
          Reset 3D
        </button>
        <button
          type="button"
          onClick={handleFullscreen}
          className="rounded p-1.5 hover:bg-[#526B45]/30"
          title="Fullscreen"
          aria-label="3D Fullscreen"
        >
          <Maximize2 className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Live Camera Telemetry Readout */}
      <div className="absolute bottom-8 right-3 z-10 flex items-center gap-2 rounded border border-[#344238] bg-[#19231D]/90 px-2.5 py-1 font-mono text-[10px] text-[#A7B09F]">
        <Crosshair className="h-3 w-3 text-[#79845A]" />
        <span>
          {cameraInfo.lat.toFixed(4)}°, {cameraInfo.lon.toFixed(4)}° · ALT {cameraInfo.altKm}km · HDG {cameraInfo.headingDeg}° · PITCH {cameraInfo.pitchDeg}°
        </span>
      </div>

      {tilesLoading && (
        <div className="pointer-events-none absolute left-1/2 top-3 z-10 -translate-x-1/2 rounded border border-[#344238] bg-[#19231D]/90 px-3 py-1 text-[11px] text-[#E7EBDD]">
          {tileStatus}
        </div>
      )}
    </div>
  );
};
