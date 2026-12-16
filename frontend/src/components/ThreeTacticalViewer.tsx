import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { RotateCcw, ZoomIn, ZoomOut } from "lucide-react";
import type { Asset, GeoAOI } from "../types";

interface ThreeTacticalViewerProps {
  assets: Asset[];
  aois: GeoAOI[];
  selectedAssetId?: number | null;
  riskByAssetId?: Record<number, "LOW" | "MEDIUM" | "HIGH">;
  colorByRisk?: boolean;
  onSelectAsset: (assetId: number) => void;
}

const STATUS_HEX: Record<string, number> = {
  operational: 0x526b45,
  faulty: 0xc65b50,
  maintenance: 0xd5a441,
};

const RISK_HEX: Record<string, number> = {
  LOW: 0x526b45,
  MEDIUM: 0xd5a441,
  HIGH: 0xc65b50,
};

const toXZ = (lon: number, lat: number) => ({
  x: (lon - 70.91) * 260,
  z: -(lat - 26.91) * 260,
});

export const ThreeTacticalViewer: React.FC<ThreeTacticalViewerProps> = ({
  assets,
  aois,
  selectedAssetId,
  riskByAssetId,
  colorByRisk = false,
  onSelectAsset,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const entityGroupRef = useRef<THREE.Group | null>(null);
  const onSelectRef = useRef(onSelectAsset);
  onSelectRef.current = onSelectAsset;

  const cameraStateRef = useRef({
    angle: 0.45,
    radius: 26,
    height: 17,
    autoOrbit: true,
  });

  const [error, setError] = useState<string | null>(null);

  // Initialize Three.js WebGLRenderer, Scene, Camera, Lighting ONCE per mount
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    let renderer: THREE.WebGLRenderer | null = null;
    let rafId = 0;

    try {
      const width = el.clientWidth || 640;
      const height = el.clientHeight || 420;

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0x101713);

      const camera = new THREE.PerspectiveCamera(48, width / height, 0.1, 1000);
      renderer = new THREE.WebGLRenderer({ antialias: true });
      renderer.setSize(width, height);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      el.innerHTML = "";
      el.appendChild(renderer.domElement);

      scene.add(new THREE.AmbientLight(0xe7ebdd, 0.75));
      const dirLight = new THREE.DirectionalLight(0xe7ebdd, 0.95);
      dirLight.position.set(14, 26, 16);
      scene.add(dirLight);

      const grid = new THREE.GridHelper(34, 24, 0x79845a, 0x202c24);
      scene.add(grid);

      const entityGroup = new THREE.Group();
      scene.add(entityGroup);
      entityGroupRef.current = entityGroup;

      const raycaster = new THREE.Raycaster();
      const pointer = new THREE.Vector2();

      let dragging = false;
      let moved = false;
      let lastX = 0;
      let lastY = 0;

      const dom = renderer.domElement;

      const onDown = (e: PointerEvent) => {
        dragging = true;
        moved = false;
        lastX = e.clientX;
        lastY = e.clientY;
        cameraStateRef.current.autoOrbit = false;
      };

      const onMove = (e: PointerEvent) => {
        if (!dragging) return;
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        if (Math.abs(dx) > 2 || Math.abs(dy) > 2) moved = true;
        cameraStateRef.current.angle -= dx * 0.008;
        cameraStateRef.current.height = Math.max(
          5,
          Math.min(40, cameraStateRef.current.height + dy * 0.08)
        );
        lastX = e.clientX;
        lastY = e.clientY;
      };

      const onUp = (e: PointerEvent) => {
        if (dragging && !moved) {
          const rect = dom.getBoundingClientRect();
          pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
          pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
          raycaster.setFromCamera(pointer, camera);
          const hits = raycaster.intersectObjects(entityGroup.children, false);
          const hitWithId = hits.find((h) => typeof h.object.userData?.assetId === "number");
          if (hitWithId) {
            onSelectRef.current(hitWithId.object.userData.assetId as number);
          }
        }
        dragging = false;
      };

      const onWheel = (e: WheelEvent) => {
        e.preventDefault();
        cameraStateRef.current.radius = Math.max(
          8,
          Math.min(55, cameraStateRef.current.radius + e.deltaY * 0.02)
        );
      };

      const onContextLost = (e: Event) => {
        e.preventDefault();
        setError("WebGL context lost — switch back or reload to restore 3D Mesh.");
      };

      dom.addEventListener("pointerdown", onDown);
      dom.addEventListener("wheel", onWheel, { passive: false });
      dom.addEventListener("webglcontextlost", onContextLost);
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);

      const animate = () => {
        const st = cameraStateRef.current;
        if (!dragging && st.autoOrbit) {
          st.angle += 0.0012;
        }
        camera.position.set(
          Math.sin(st.angle) * st.radius,
          st.height,
          Math.cos(st.angle) * st.radius
        );
        camera.lookAt(0, 0, 0);
        renderer?.render(scene, camera);
        rafId = window.requestAnimationFrame(animate);
      };
      animate();

      const syncSize = () => {
        if (!el || !renderer) return;
        const w = el.clientWidth || 640;
        const h = el.clientHeight || 420;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      };
      const ro = new ResizeObserver(syncSize);
      ro.observe(el);

      return () => {
        window.cancelAnimationFrame(rafId);
        ro.disconnect();
        dom.removeEventListener("pointerdown", onDown);
        dom.removeEventListener("wheel", onWheel);
        dom.removeEventListener("webglcontextlost", onContextLost);
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        entityGroupRef.current = null;
        renderer?.dispose();
      };
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "WebGL unavailable for Three.js viewer"
      );
    }
  }, []);

  // Incrementally update 3D AOI volumes & asset beacons without destroying WebGL context
  useEffect(() => {
    const group = entityGroupRef.current;
    if (!group) return;

    while (group.children.length > 0) {
      const child = group.children.pop();
      if (child && child instanceof THREE.Mesh) {
        child.geometry.dispose();
        if (Array.isArray(child.material)) {
          child.material.forEach((m) => m.dispose());
        } else {
          child.material.dispose();
        }
      }
    }

    for (const aoi of aois) {
      if (aoi.geometry.type !== "Polygon") continue;
      const ring = (aoi.geometry.coordinates as number[][][])[0] || [];
      if (ring.length < 4) continue;
      const shape = new THREE.Shape();
      ring.forEach((pt, idx) => {
        const { x, z } = toXZ(pt[0], pt[1]);
        if (idx === 0) shape.moveTo(x, z);
        else shape.lineTo(x, z);
      });
      const geom = new THREE.ExtrudeGeometry(shape, {
        depth: 0.45,
        bevelEnabled: false,
      });
      geom.rotateX(Math.PI / 2);
      const mat = new THREE.MeshStandardMaterial({
        color: 0x79845a,
        transparent: true,
        opacity: 0.3,
      });
      const mesh = new THREE.Mesh(geom, mat);
      mesh.position.y = 0.45;
      group.add(mesh);
    }

    for (const asset of assets) {
      const isSelected = asset.id === selectedAssetId;
      const { x, z } = toXZ(asset.longitude, asset.latitude);
      const beaconGeo = new THREE.CylinderGeometry(
        isSelected ? 0.36 : 0.26,
        isSelected ? 0.52 : 0.4,
        isSelected ? 1.5 : 1.1,
        14
      );
      const riskLvl = riskByAssetId?.[asset.id];
      const baseColor =
        colorByRisk && riskLvl
          ? RISK_HEX[riskLvl] || 0x79845a
          : STATUS_HEX[asset.status] || 0x79845a;
      const mat = new THREE.MeshStandardMaterial({
        color: baseColor,
        emissive: isSelected ? 0xd5a441 : 0x000000,
        emissiveIntensity: isSelected ? 0.45 : 0,
      });
      const mesh = new THREE.Mesh(beaconGeo, mat);
      mesh.position.set(x, isSelected ? 0.75 : 0.55, z);
      mesh.userData = { assetId: asset.id };
      group.add(mesh);
    }
  }, [assets, aois, selectedAssetId, riskByAssetId, colorByRisk]);

  if (error) {
    return (
      <div className="flex h-full min-h-[380px] flex-col items-center justify-center bg-[#101713] p-6 text-center">
        <p className="text-sm font-semibold text-[#D5A441]">
          Three.js Tactical Mesh Fallback
        </p>
        <p className="mt-1 max-w-md text-xs text-[#A7B09F]">{error}</p>
      </div>
    );
  }

  return (
    <div className="relative h-full w-full min-h-[380px] bg-[#101713]">
      <div ref={containerRef} className="h-full w-full min-h-[380px]" />
      {assets.length === 0 && (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
          <div className="rounded border border-[#344238] bg-[#101713]/90 px-4 py-2 text-xs text-[#A7B09F]">
            No operational assets in current filter (tactical schematic grid active).
          </div>
        </div>
      )}

      <div className="absolute bottom-3 left-3 z-10 flex items-center gap-1 rounded border border-[#344238] bg-[#19231D]/95 p-1 text-[11px] text-[#E7EBDD]">
        <button
          type="button"
          onClick={() => {
            cameraStateRef.current.radius = Math.max(8, cameraStateRef.current.radius - 4);
          }}
          className="rounded p-1.5 hover:bg-[#526B45]/30"
          title="Zoom In"
        >
          <ZoomIn className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => {
            cameraStateRef.current.radius = Math.min(55, cameraStateRef.current.radius + 4);
          }}
          className="rounded p-1.5 hover:bg-[#526B45]/30"
          title="Zoom Out"
        >
          <ZoomOut className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => {
            cameraStateRef.current = { angle: 0.45, radius: 26, height: 17, autoOrbit: true };
          }}
          className="inline-flex items-center gap-1 rounded px-2 py-1 hover:bg-[#526B45]/30"
          title="Reset 3D Mesh Camera"
        >
          <RotateCcw className="h-3.5 w-3.5 text-[#79845A]" />
          Reset
        </button>
      </div>

      <div className="pointer-events-none absolute bottom-3 right-3 rounded border border-[#344238] bg-[#19231D]/90 px-2.5 py-1 text-[11px] text-[#A7B09F]">
        Drag to orbit · Scroll to zoom · Click beacon to inspect · {assets.length} assets / {aois.length} AOIs
      </div>
    </div>
  );
};
