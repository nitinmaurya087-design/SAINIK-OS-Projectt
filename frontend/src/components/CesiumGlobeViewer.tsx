import React, { useEffect, useRef, useState } from "react";
import * as Cesium from "cesium";
import "cesium/Build/Cesium/Widgets/widgets.css";
import type { Asset, GeoAOI } from "../types";

interface CesiumGlobeViewerProps {
  assets: Asset[];
  aois: GeoAOI[];
  onSelectAsset: (assetId: number) => void;
}

const STATUS_CESIUM: Record<string, Cesium.Color> = {
  operational: Cesium.Color.fromCssColorString("#22C55E"),
  faulty: Cesium.Color.fromCssColorString("#EF4444"),
  maintenance: Cesium.Color.fromCssColorString("#F59E0B"),
};

export const CesiumGlobeViewer: React.FC<CesiumGlobeViewerProps> = ({
  assets,
  aois,
  onSelectAsset,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const viewerRef = useRef<Cesium.Viewer | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);

  useEffect(() => {
    if (!containerRef.current || viewerRef.current) return;
    try {
      const osmProvider = new Cesium.OpenStreetMapImageryProvider({
        url: "https://tile.openstreetmap.org/",
      });
      const viewer = new Cesium.Viewer(containerRef.current, {
        baseLayer: new Cesium.ImageryLayer(osmProvider),
        baseLayerPicker: false,
        geocoder: false,
        homeButton: true,
        sceneModePicker: true,
        navigationHelpButton: false,
        animation: false,
        timeline: false,
        fullscreenButton: false,
        infoBox: false,
        selectionIndicator: false,
      });

      viewer.camera.flyTo({
        destination: Cesium.Cartesian3.fromDegrees(70.91, 26.86, 22000),
        orientation: {
          heading: 0,
          pitch: Cesium.Math.toRadians(-48),
          roll: 0,
        },
        duration: 0.8,
      });

      const handler = new Cesium.ScreenSpaceEventHandler(viewer.scene.canvas);
      handler.setInputAction((click: { position: Cesium.Cartesian2 }) => {
        const picked = viewer.scene.pick(click.position);
        if (Cesium.defined(picked) && picked.id?.properties?.assetId) {
          const val = picked.id.properties.assetId.getValue();
          if (typeof val === "number") onSelectAsset(val);
        }
      }, Cesium.ScreenSpaceEventType.LEFT_CLICK);

      viewerRef.current = viewer;
      return () => {
        handler.destroy();
        viewer.destroy();
        viewerRef.current = null;
      };
    } catch (err) {
      setWebglError(
        err instanceof Error
          ? err.message
          : "WebGL unavailable for CesiumJS 3D Globe"
      );
    }
  }, [onSelectAsset]);

  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer) return;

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
        name: aoi.name,
        polygon: {
          hierarchy: Cesium.Cartesian3.fromDegreesArray(flatCoords),
          material: Cesium.Color.fromCssColorString("#C8A96B").withAlpha(0.22),
          outline: true,
          outlineColor: Cesium.Color.fromCssColorString("#C8A96B"),
          height: 0,
          extrudedHeight: 80,
        },
      });
    }

    for (const asset of assets) {
      const color = STATUS_CESIUM[asset.status] || Cesium.Color.GOLD;
      viewer.entities.add({
        id: `asset-${asset.id}`,
        name: `${asset.code} — ${asset.name}`,
        position: Cesium.Cartesian3.fromDegrees(asset.longitude, asset.latitude, 120),
        properties: { assetId: asset.id },
        point: {
          pixelSize: 12,
          color,
          outlineColor: Cesium.Color.BLACK,
          outlineWidth: 2,
        },
        label: {
          text: asset.code,
          font: "11px monospace",
          fillColor: Cesium.Color.WHITE,
          outlineColor: Cesium.Color.BLACK,
          outlineWidth: 2,
          style: Cesium.LabelStyle.FILL_AND_OUTLINE,
          verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
          pixelOffset: new Cesium.Cartesian2(0, -14),
        },
      });
    }
  }, [assets, aois]);

  if (webglError) {
    return (
      <div className="flex h-full min-h-[360px] flex-col items-center justify-center bg-[#0B1220] p-6 text-center">
        <p className="text-sm font-semibold text-[#F59E0B]">
          CesiumJS 3D Globe Fallback
        </p>
        <p className="mt-1 max-w-md text-xs text-[#94A3B8]">{webglError}</p>
      </div>
    );
  }

  return <div ref={containerRef} className="h-full w-full min-h-[360px]" />;
};
