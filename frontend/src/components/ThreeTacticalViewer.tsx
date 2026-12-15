import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import type { Asset, GeoAOI } from "../types";

interface ThreeTacticalViewerProps {
  assets: Asset[];
  aois: GeoAOI[];
  onSelectAsset: (assetId: number) => void;
}

const STATUS_HEX: Record<string, number> = {
  operational: 0x22c55e,
  faulty: 0xef4444,
  maintenance: 0xf59e0b,
};

export const ThreeTacticalViewer: React.FC<ThreeTacticalViewerProps> = ({
  assets,
  aois,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    let renderer: THREE.WebGLRenderer | null = null;
    let rafId = 0;

    try {
      const width = el.clientWidth || 640;
      const height = el.clientHeight || 420;

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0x0b1220);

      const camera = new THREE.PerspectiveCamera(48, width / height, 0.1, 1000);
      camera.position.set(0, 18, 24);
      camera.lookAt(0, 0, 0);

      renderer = new THREE.WebGLRenderer({ antialias: true });
      renderer.setSize(width, height);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      el.innerHTML = "";
      el.appendChild(renderer.domElement);

      scene.add(new THREE.AmbientLight(0xffffff, 0.7));
      const dirLight = new THREE.DirectionalLight(0xf5f2eb, 0.9);
      dirLight.position.set(12, 24, 16);
      scene.add(dirLight);

      const grid = new THREE.GridHelper(30, 24, 0xc8a96b, 0x1f2d45);
      scene.add(grid);

      const toXZ = (lon: number, lat: number) => ({
        x: (lon - 70.91) * 260,
        z: -(lat - 26.91) * 260,
      });

      // Extruded AOI volumes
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
          depth: 0.4,
          bevelEnabled: false,
        });
        geom.rotateX(Math.PI / 2);
        const mat = new THREE.MeshStandardMaterial({
          color: 0xc8a96b,
          transparent: true,
          opacity: 0.28,
        });
        const mesh = new THREE.Mesh(geom, mat);
        mesh.position.y = 0.4;
        scene.add(mesh);
      }

      // 3D asset beacons
      const beaconGeo = new THREE.CylinderGeometry(0.28, 0.42, 1.1, 12);
      for (const asset of assets) {
        const { x, z } = toXZ(asset.longitude, asset.latitude);
        const mat = new THREE.MeshStandardMaterial({
          color: STATUS_HEX[asset.status] || 0xc8a96b,
        });
        const mesh = new THREE.Mesh(beaconGeo, mat);
        mesh.position.set(x, 0.55, z);
        scene.add(mesh);
      }

      let angle = 0.4;
      let dragging = false;
      let lastX = 0;

      const onDown = (e: PointerEvent) => {
        dragging = true;
        lastX = e.clientX;
      };
      const onMove = (e: PointerEvent) => {
        if (!dragging) return;
        angle += (e.clientX - lastX) * 0.008;
        lastX = e.clientX;
      };
      const onUp = () => {
        dragging = false;
      };

      const dom = renderer.domElement;
      dom.addEventListener("pointerdown", onDown);
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);

      const animate = () => {
        if (!dragging) angle += 0.0015;
        camera.position.x = Math.sin(angle) * 26;
        camera.position.z = Math.cos(angle) * 26;
        camera.lookAt(0, 0, 0);
        renderer?.render(scene, camera);
        rafId = window.requestAnimationFrame(animate);
      };
      animate();

      const onResize = () => {
        if (!el || !renderer) return;
        const w = el.clientWidth || 640;
        const h = el.clientHeight || 420;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      };
      window.addEventListener("resize", onResize);

      return () => {
        window.cancelAnimationFrame(rafId);
        dom.removeEventListener("pointerdown", onDown);
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("resize", onResize);
        renderer?.dispose();
      };
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "WebGL unavailable for Three.js viewer"
      );
    }
  }, [assets, aois]);

  if (error) {
    return (
      <div className="flex h-full min-h-[360px] flex-col items-center justify-center bg-[#0B1220] p-6 text-center">
        <p className="text-sm font-semibold text-[#F59E0B]">
          Three.js Tactical Mesh Fallback
        </p>
        <p className="mt-1 max-w-md text-xs text-[#94A3B8]">{error}</p>
      </div>
    );
  }

  return (
    <div className="relative h-full w-full min-h-[360px]">
      <div ref={containerRef} className="h-full w-full min-h-[360px]" />
      <div className="pointer-events-none absolute left-3 top-3 rounded-lg border border-white/10 bg-[#0B1220]/85 px-3 py-1.5 text-[11px] text-[#94A3B8]">
        Offline-safe Three.js Tactical Sector Mesh • Drag to orbit ({assets.length} assets, {aois.length} AOIs)
      </div>
    </div>
  );
};
