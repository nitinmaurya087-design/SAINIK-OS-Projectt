import React, { useEffect, useRef } from "react";
import * as THREE from "three";

interface HeroOrbitalCanvasProps {
  paused?: boolean;
}

export const HeroOrbitalCanvas: React.FC<HeroOrbitalCanvasProps> = ({
  paused = false,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    let renderer: THREE.WebGLRenderer | null = null;
    let frameId = 0;

    try {
      const width = el.clientWidth || 1280;
      const height = el.clientHeight || 720;

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 1000);
      camera.position.set(0, 1.1, 7.6);

      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      renderer.setSize(width, height);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      el.innerHTML = "";
      el.appendChild(renderer.domElement);

      const group = new THREE.Group();
      scene.add(group);

      // Core tactical wireframe globe
      const globeGeo = new THREE.SphereGeometry(2.35, 36, 24);
      const globeMat = new THREE.MeshBasicMaterial({
        color: 0x3b4836,
        wireframe: true,
        transparent: true,
        opacity: 0.34,
      });
      const globe = new THREE.Mesh(globeGeo, globeMat);
      group.add(globe);

      // Inner dark occluder sphere for depth
      const coreGeo = new THREE.SphereGeometry(2.3, 32, 24);
      const coreMat = new THREE.MeshBasicMaterial({
        color: 0x080a09,
        transparent: true,
        opacity: 0.9,
      });
      group.add(new THREE.Mesh(coreGeo, coreMat));

      // Orbital telemetry particle ring (inspired by Gotham/Lattice orbital constellations)
      const particleCount = 650;
      const positions = new Float32Array(particleCount * 3);
      const colors = new Float32Array(particleCount * 3);
      const cOlive = new THREE.Color(0x79845a);
      const cAmber = new THREE.Color(0xd5a441);
      const cRed = new THREE.Color(0xc65b50);

      for (let i = 0; i < particleCount; i++) {
        const isRing = i % 3 !== 0;
        if (isRing) {
          const angle = (i / particleCount) * Math.PI * 2 * 3;
          const r = 2.75 + (Math.sin(i * 1.7) * 0.45 + 0.45);
          const tilt = (Math.cos(i * 0.5) - 0.5) * 0.7;
          positions[i * 3] = Math.cos(angle) * r;
          positions[i * 3 + 1] = tilt;
          positions[i * 3 + 2] = Math.sin(angle) * r;
        } else {
          // Surface / low-orbit tactical nodes
          const u = Math.random();
          const v = Math.random();
          const theta = 2 * Math.PI * u;
          const phi = Math.acos(2 * v - 1);
          const r = 2.42 + Math.random() * 0.25;
          positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
          positions[i * 3 + 1] = r * Math.cos(phi);
          positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
        }

        const c = i % 19 === 0 ? cRed : i % 7 === 0 ? cAmber : cOlive;
        colors[i * 3] = c.r;
        colors[i * 3 + 1] = c.g;
        colors[i * 3 + 2] = c.b;
      }

      const ptGeo = new THREE.BufferGeometry();
      ptGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      ptGeo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
      const ptMat = new THREE.PointsMaterial({
        size: 0.045,
        vertexColors: true,
        transparent: true,
        opacity: 0.85,
      });
      const points = new THREE.Points(ptGeo, ptMat);
      group.add(points);

      // Orbital rings
      for (const [radius, rotX, rotZ, op] of [
        [2.95, Math.PI / 2.4, 0.2, 0.35],
        [3.35, Math.PI / 1.9, -0.35, 0.2],
      ] as const) {
        const ringGeo = new THREE.RingGeometry(radius, radius + 0.012, 96);
        const ringMat = new THREE.MeshBasicMaterial({
          color: 0x79845a,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: op,
        });
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.rotation.x = rotX;
        ring.rotation.z = rotZ;
        group.add(ring);
      }

      let pointerX = 0;
      let pointerY = 0;
      const onPointerMove = (e: PointerEvent) => {
        pointerX = (e.clientX / window.innerWidth - 0.5) * 0.35;
        pointerY = (e.clientY / window.innerHeight - 0.5) * 0.2;
      };
      window.addEventListener("pointermove", onPointerMove, { passive: true });

      const onResize = () => {
        if (!el || !renderer) return;
        const w = el.clientWidth || 1280;
        const h = el.clientHeight || 720;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      };
      window.addEventListener("resize", onResize);

      const animate = () => {
        if (!pausedRef.current && !reducedMotion) {
          group.rotation.y += 0.0018;
          points.rotation.y += 0.0007;
          group.rotation.x += (pointerY - group.rotation.x) * 0.03;
          group.rotation.z += (-pointerX * 0.4 - group.rotation.z) * 0.03;
        }
        renderer?.render(scene, camera);
        frameId = window.requestAnimationFrame(animate);
      };
      animate();

      return () => {
        window.cancelAnimationFrame(frameId);
        window.removeEventListener("pointermove", onPointerMove);
        window.removeEventListener("resize", onResize);
        renderer?.dispose();
      };
    } catch {
      // Graceful fallback if WebGL is unavailable
      return undefined;
    }
  }, []);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden opacity-90"
    />
  );
};
