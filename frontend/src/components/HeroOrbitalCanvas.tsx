import React, { useEffect, useRef } from "react";
import * as THREE from "three";

interface HeroOrbitalCanvasProps {
  paused?: boolean;
}

/**
 * Generates a deterministic tactical dark-Earth equirectangular texture
 * with continental silhouettes, coastal rim highlights, and lat/lon graticule
 * so the 3D globe renders reliably without external CORS texture failures.
 */
function createTacticalEarthTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext("2d")!;

  // Deep ocean gradient
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, "#09100E");
  grad.addColorStop(0.5, "#060B09");
  grad.addColorStop(1, "#09100E");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 512);

  // Subtle lat/lon tactical graticule
  ctx.strokeStyle = "rgba(121, 132, 90, 0.14)";
  ctx.lineWidth = 1;
  for (let x = 0; x <= 1024; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 512);
    ctx.stroke();
  }
  for (let y = 0; y <= 512; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(1024, y);
    ctx.stroke();
  }

  // Helper to convert [lon, lat] polygon to canvas pixels
  const drawLandmass = (coords: Array<[number, number]>, highlight = false) => {
    ctx.beginPath();
    coords.forEach(([lon, lat], idx) => {
      const x = ((lon + 180) / 360) * 1024;
      const y = ((90 - lat) / 180) * 512;
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.fillStyle = highlight ? "#243328" : "#18221B";
    ctx.fill();
    ctx.strokeStyle = highlight ? "#8E9C6B" : "#4A5A42";
    ctx.lineWidth = highlight ? 1.8 : 1.1;
    ctx.stroke();
  };

  // Approximate continental landmasses (North America, South America, Africa, Eurasia, India highlighted, Australia)
  drawLandmass([
    [-165, 65], [-130, 70], [-95, 68], [-78, 52], [-62, 46], [-75, 35], [-82, 25],
    [-97, 26], [-105, 20], [-85, 10], [-95, 15], [-112, 24], [-124, 42], [-140, 58],
  ]);
  drawLandmass([
    [-80, 10], [-62, 10], [-35, -5], [-40, -22], [-58, -38], [-68, -54], [-75, -45], [-80, -15],
  ]);
  drawLandmass([
    [-17, 15], [-6, 36], [10, 37], [32, 31], [43, 12], [51, 11], [40, -12], [28, -33], [18, -34], [12, -16], [8, 4], [-15, 10],
  ]);
  drawLandmass([
    [-9, 37], [3, 44], [10, 54], [28, 60], [45, 66], [85, 72], [135, 68], [165, 64],
    [142, 48], [128, 38], [120, 24], [108, 16], [100, 10], [92, 20], [68, 24], [58, 25], [44, 30], [34, 36], [20, 39], [8, 44],
  ]);
  // India Subcontinent (highlighted tactical theater)
  drawLandmass(
    [
      [68, 24], [72, 34], [78, 35], [84, 28], [92, 27], [96, 28], [92, 22], [88, 21],
      [84, 18], [80, 13], [77.5, 8.1], [75, 12], [72.8, 19], [69, 22],
    ],
    true
  );
  drawLandmass([
    [114, -22], [130, -12], [145, -15], [153, -28], [146, -38], [132, -33], [116, -34],
  ]);

  // Subtle city/telemetry light clusters
  const nodes: Array<[number, number, string]> = [
    [77.2, 28.6, "#D5A441"], // Delhi
    [72.8, 19.0, "#D5A441"], // Mumbai
    [77.6, 13.0, "#79845A"], // Bengaluru
    [88.3, 22.5, "#79845A"], // Kolkata
    [77.5, 34.1, "#D5A441"], // Leh
    [55.3, 25.2, "#79845A"],
    [103.8, 1.3, "#79845A"],
    [139.7, 35.6, "#79845A"],
    [-0.1, 51.5, "#79845A"],
    [-74.0, 40.7, "#79845A"],
  ];
  for (const [lon, lat, color] of nodes) {
    const x = ((lon + 180) / 360) * 1024;
    const y = ((90 - lat) / 180) * 512;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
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
      const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 1000);
      camera.position.set(0, 0.9, 7.3);

      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      renderer.setSize(width, height);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      el.innerHTML = "";
      el.appendChild(renderer.domElement);

      // Lighting for realistic 3D Earth shading
      scene.add(new THREE.AmbientLight(0xd8e2cf, 0.65));
      const sunLight = new THREE.DirectionalLight(0xf3f6ec, 1.55);
      sunLight.position.set(6, 4, 5);
      scene.add(sunLight);
      const rimLight = new THREE.DirectionalLight(0x79845a, 0.75);
      rimLight.position.set(-6, -2, -4);
      scene.add(rimLight);

      const group = new THREE.Group();
      // Orient initially toward India (~78°E, ~22°N)
      group.rotation.y = -2.85;
      group.rotation.x = 0.32;
      scene.add(group);

      // Realistic textured Earth sphere
      const earthTex = createTacticalEarthTexture();
      const earthGeo = new THREE.SphereGeometry(2.32, 64, 48);
      const earthMat = new THREE.MeshPhongMaterial({
        map: earthTex,
        specular: new THREE.Color(0x28382c),
        shininess: 18,
      });
      const earth = new THREE.Mesh(earthGeo, earthMat);
      group.add(earth);

      // Subtle atmospheric rim halo
      const atmoGeo = new THREE.SphereGeometry(2.43, 48, 32);
      const atmoMat = new THREE.MeshBasicMaterial({
        color: 0x79845a,
        transparent: true,
        opacity: 0.11,
        side: THREE.BackSide,
      });
      group.add(new THREE.Mesh(atmoGeo, atmoMat));

      // Orbital telemetry particle constellation
      const particleCount = 700;
      const positions = new Float32Array(particleCount * 3);
      const colors = new Float32Array(particleCount * 3);
      const cOlive = new THREE.Color(0x79845a);
      const cAmber = new THREE.Color(0xd5a441);
      const cRed = new THREE.Color(0xc65b50);

      for (let i = 0; i < particleCount; i++) {
        const isRing = i % 3 !== 0;
        if (isRing) {
          const angle = (i / particleCount) * Math.PI * 2 * 3;
          const r = 2.72 + (Math.sin(i * 1.7) * 0.45 + 0.45);
          const tilt = (Math.cos(i * 0.5) - 0.5) * 0.75;
          positions[i * 3] = Math.cos(angle) * r;
          positions[i * 3 + 1] = tilt;
          positions[i * 3 + 2] = Math.sin(angle) * r;
        } else {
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
        [3.38, Math.PI / 1.9, -0.35, 0.22],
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
        pointerX = (e.clientX / window.innerWidth - 0.5) * 0.28;
        pointerY = (e.clientY / window.innerHeight - 0.5) * 0.18;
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
          group.rotation.y += 0.0014;
          points.rotation.y += 0.0006;
          group.rotation.x += (0.32 + pointerY - group.rotation.x) * 0.03;
          group.rotation.z += (-pointerX * 0.35 - group.rotation.z) * 0.03;
        }
        renderer?.render(scene, camera);
        frameId = window.requestAnimationFrame(animate);
      };
      animate();

      return () => {
        window.cancelAnimationFrame(frameId);
        window.removeEventListener("pointermove", onPointerMove);
        window.removeEventListener("resize", onResize);
        earthTex.dispose();
        renderer?.dispose();
      };
    } catch {
      return undefined;
    }
  }, []);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden opacity-95"
    />
  );
};
