import React, { useEffect, useRef, useState } from "react";

/* -------------------------------------------------------------------------- */
/* 1. Tactical Cipher Text Scramble (on mount/in-view or hover)               */
/* -------------------------------------------------------------------------- */
const CIPHER_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789·/";

export const ScrambleText: React.FC<{
  text: string;
  active?: boolean;
  className?: string;
}> = ({ text, active = true, className = "" }) => {
  const [display, setDisplay] = useState(text);

  useEffect(() => {
    if (!active) return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      setDisplay(text);
      return;
    }

    let frame = 0;
    const totalFrames = 14;
    const id = window.setInterval(() => {
      frame++;
      const progress = frame / totalFrames;
      const resolvedCount = Math.floor(progress * text.length);
      const next = text
        .split("")
        .map((ch, idx) => {
          if (ch === " ") return " ";
          if (idx < resolvedCount) return ch;
          return CIPHER_CHARS[(idx * 7 + frame * 3) % CIPHER_CHARS.length];
        })
        .join("");
      setDisplay(next);
      if (frame >= totalFrames) {
        window.clearInterval(id);
        setDisplay(text);
      }
    }, 28);

    return () => window.clearInterval(id);
  }, [text, active]);

  return <span className={className}>{display}</span>;
};

/* -------------------------------------------------------------------------- */
/* 2. Chamfered 3D Perspective Card (Tactical Beveled Corner + Tilt)          */
/* -------------------------------------------------------------------------- */
export const ChamferedCard3D: React.FC<{
  children: React.ReactNode;
  className?: string;
  theme?: "dark" | "stone";
  intensity?: number;
}> = ({ children, className = "", theme = "dark", intensity = 6 }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [transform, setTransform] = useState(
    "perspective(1100px) rotateX(0deg) rotateY(0deg) translateZ(0px)",
  );
  const [glow, setGlow] = useState({ x: 50, y: 50, on: false });

  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width;
    const py = (e.clientY - r.top) / r.height;
    const ry = (px - 0.5) * intensity * 2;
    const rx = (0.5 - py) * intensity * 2;
    setTransform(
      `perspective(1100px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) translateZ(10px)`,
    );
    setGlow({ x: px * 100, y: py * 100, on: true });
  };

  const onLeave = () => {
    setTransform("perspective(1100px) rotateX(0deg) rotateY(0deg) translateZ(0px)");
    setGlow((g) => ({ ...g, on: false }));
  };

  const borderBg = theme === "dark" ? "#2E3932" : "#9E9E94";
  const innerBg = theme === "dark" ? "#080A09" : "#F3F3EE";
  const sheen =
    theme === "dark" ? "rgba(214, 186, 130, 0.14)" : "rgba(77, 87, 66, 0.10)";

  return (
    <div
      ref={ref}
      onPointerMove={onMove}
      onPointerLeave={onLeave}
      style={{
        transform,
        transformStyle: "preserve-3d",
        transition: "transform 220ms cubic-bezier(0.22, 1, 0.36, 1)",
        clipPath: "polygon(0 0, calc(100% - 22px) 0, 100% 22px, 100% 100%, 0 100%)",
        backgroundColor: borderBg,
        padding: "1px",
      }}
      className={`relative will-change-transform ${className}`}
    >
      <div
        style={{
          clipPath: "polygon(0 0, calc(100% - 21px) 0, 100% 21px, 100% 100%, 0 100%)",
          backgroundColor: innerBg,
        }}
        className="relative h-full w-full overflow-hidden"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10 transition-opacity duration-300"
          style={{
            opacity: glow.on ? 1 : 0,
            background: `radial-gradient(circle 260px at ${glow.x}% ${glow.y}%, ${sheen}, transparent 72%)`,
          }}
        />
        <div className="relative z-20 h-full">{children}</div>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 3. 3D Particle Stage Canvas (Cloud / Wave / Radar for 01-03 Cards)         */
/* -------------------------------------------------------------------------- */
export const ParticleStageCanvas: React.FC<{
  variant: "cloud" | "wave" | "radar";
  className?: string;
}> = ({ variant, className = "" }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const ctx = cv.getContext("2d");
    if (!ctx) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    let visible = true;
    let w = 0;
    let h = 0;

    const resize = () => {
      const rect = cv.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = rect.width || 320;
      h = rect.height || 180;
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const draw = (now: number) => {
      const t = now * 0.001;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = "#080A09";
      ctx.fillRect(0, 0, w, h);

      const cx = w / 2;
      const cy = h / 2;

      if (variant === "cloud") {
        // 3D rotating particle terrain cloud
        const count = 240;
        for (let i = 0; i < count; i++) {
          const u = (i / count) * Math.PI * 6;
          const rad = 22 + ((i * 19) % 85);
          const x3 = Math.cos(u + t * 0.45) * rad;
          const z3 = Math.sin(u + t * 0.45) * rad;
          const y3 = Math.sin(i * 0.35 + t * 0.8) * 18 + ((i % 7) - 3) * 4;
          const scale = 180 / (210 + z3);
          const sx = cx + x3 * scale * 1.35;
          const sy = cy + y3 * scale;
          const alpha = Math.max(0.15, Math.min(0.95, (z3 + 95) / 170));
          ctx.fillStyle = i % 9 === 0 ? `rgba(214,186,130,${alpha})` : `rgba(231,235,221,${alpha * 0.75})`;
          ctx.fillRect(sx, sy, scale * 2.2, scale * 2.2);
        }
      } else if (variant === "wave") {
        // 3D horizontal dot-matrix waveform bands
        const cols = 34;
        const rows = 9;
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const nx = (c / (cols - 1)) * 2 - 1;
            const nz = (r / (rows - 1)) * 2 - 1;
            const wave = Math.sin(nx * 4.2 - t * 2.2 + nz * 1.8) * 16;
            const depth = 1 / (1.5 + nz * 0.45);
            const sx = cx + nx * (w * 0.4) * depth;
            const sy = cy + (nz * 36 + wave) * depth;
            const active = Math.sin(nx * 4.2 - t * 2.2) > 0.45;
            ctx.fillStyle = active ? "rgba(167,224,141,0.9)" : "rgba(167,176,159,0.45)";
            ctx.fillRect(sx, sy, 2.2 * depth, 2.2 * depth);
          }
        }
      } else {
        // 3D tilted concentric orbital/radar particle rings
        const rings = [30, 52, 74, 96];
        rings.forEach((rad, ri) => {
          const pts = 28 + ri * 10;
          for (let i = 0; i < pts; i++) {
            const a = (i / pts) * Math.PI * 2 + t * (0.35 + ri * 0.12) * (ri % 2 === 0 ? 1 : -1);
            const x3 = Math.cos(a) * rad;
            const z3 = Math.sin(a) * rad;
            const y3 = z3 * 0.42;
            const alpha = Math.max(0.2, Math.min(0.95, (z3 + rad) / (2 * rad)));
            ctx.fillStyle = ri === 2 && i % 5 === 0 ? `rgba(214,186,130,${alpha})` : `rgba(231,235,221,${alpha * 0.8})`;
            ctx.fillRect(cx + x3 * 1.25, cy + y3, 2.1, 2.1);
          }
        });
      }

      if (!reduced && visible) {
        raf = window.requestAnimationFrame(draw);
      }
    };

    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible && !raf && !reduced) {
        raf = window.requestAnimationFrame(draw);
      }
    });
    io.observe(cv);

    const ro = new ResizeObserver(resize);
    ro.observe(cv);
    raf = window.requestAnimationFrame(draw);

    return () => {
      window.cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
    };
  }, [variant]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`block h-44 w-full ${className}`}
    />
  );
};

/* -------------------------------------------------------------------------- */
/* 4. Animated Vector Arrow Matrix (Dark Feature Cards)                       */
/* -------------------------------------------------------------------------- */
const ARROWS = ["↑", "↗", "→", "↘", "↓", "↙", "←", "↖"];

export const ArrowMatrixGrid: React.FC<{
  mode: "uplink" | "flow" | "radial" | "mesh" | "lock" | "pulse";
}> = ({ mode }) => {
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setInterval(() => setTick((t) => (t + 1) % 12), 420);
    return () => window.clearInterval(id);
  }, []);

  const cols = 9;
  const rows = 4;

  return (
    <div
      aria-hidden="true"
      className="grid grid-cols-9 gap-1.5 border border-[#1E2621] bg-[#060807] p-3 font-mono-tech text-[11px]"
    >
      {Array.from({ length: cols * rows }).map((_, idx) => {
        const r = Math.floor(idx / cols);
        const c = idx % cols;
        let active = false;
        let glyph = "→";

        if (mode === "uplink") {
          glyph = "↑";
          active = (c + tick) % 3 === 0;
        } else if (mode === "flow") {
          glyph = "→";
          active = (c - tick + 12) % 4 === 0;
        } else if (mode === "radial") {
          const dx = c - 4;
          const dy = r - 1.5;
          const angle = Math.atan2(dy, dx);
          glyph = ARROWS[Math.round(((angle + Math.PI) / (2 * Math.PI)) * 8) % 8];
          active = Math.floor(Math.hypot(dx, dy)) === tick % 4;
        } else if (mode === "mesh") {
          glyph = (r + c) % 2 === 0 ? "↗" : "↘";
          active = (r + c + tick) % 4 === 0;
        } else if (mode === "lock") {
          glyph = c < 4 ? "→" : c > 4 ? "←" : "↓";
          active = Math.abs(c - 4) === (tick % 4);
        } else {
          glyph = "↗";
          active = (r * 3 + c + tick) % 5 === 0;
        }

        return (
          <span
            key={idx}
            className={`flex h-5 items-center justify-center transition-colors duration-300 ${
              active ? "text-[#D6BA82]" : "text-[#2E3832]"
            }`}
          >
            {glyph}
          </span>
        );
      })}
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 5. Interactive 3D Point-Cloud Command Viewport (for Domain Split Section)  */
/* -------------------------------------------------------------------------- */
export const DomainPointCloud3D: React.FC<{
  activeIndex: number;
  label: string;
}> = ({ activeIndex, label }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const ctx = cv.getContext("2d");
    if (!ctx) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    let w = 0;
    let h = 0;

    const resize = () => {
      const rect = cv.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = rect.width || 480;
      h = rect.height || 420;
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const draw = (now: number) => {
      const t = now * 0.001;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = "#060807";
      ctx.fillRect(0, 0, w, h);

      const cx = w / 2;
      const cy = h / 2;

      // Dashed vertical alignment reticle
      ctx.strokeStyle = "rgba(121, 132, 90, 0.35)";
      ctx.setLineDash([4, 6]);
      ctx.beginPath();
      ctx.moveTo(cx, 28);
      ctx.lineTo(cx, h - 28);
      ctx.stroke();
      ctx.setLineDash([]);

      // Ground horizon ring
      ctx.strokeStyle = "rgba(214, 186, 130, 0.2)";
      ctx.beginPath();
      ctx.ellipse(cx, cy + 72, 140, 36, 0, 0, Math.PI * 2);
      ctx.stroke();

      // 3D morphing point cloud reacting to activeIndex
      const count = 320;
      const rot = t * 0.45 + activeIndex * 0.8;
      for (let i = 0; i < count; i++) {
        const phi = Math.acos(1 - (2 * (i + 0.5)) / count);
        const theta = Math.PI * (1 + Math.sqrt(5)) * i;

        let rx = 95;
        let ry = 95;
        let rz = 95;
        if (activeIndex % 3 === 1) {
          // Ellipsoid radar dish
          rx = 125;
          ry = 65;
          rz = 125;
        } else if (activeIndex % 3 === 2) {
          // Tall command spire
          rx = 72;
          ry = 125;
          rz = 72;
        }

        const x0 = rx * Math.sin(phi) * Math.cos(theta);
        const y0 = ry * Math.cos(phi);
        const z0 = rz * Math.sin(phi) * Math.sin(theta);

        const x1 = x0 * Math.cos(rot) - z0 * Math.sin(rot);
        const z1 = x0 * Math.sin(rot) + z0 * Math.cos(rot);
        const scale = 280 / (320 + z1);
        const sx = cx + x1 * scale;
        const sy = cy + y0 * scale - 10;
        const alpha = Math.max(0.15, Math.min(0.95, (z1 + 125) / 230));

        ctx.fillStyle =
          i % 14 === 0
            ? `rgba(214, 186, 130, ${alpha})`
            : `rgba(231, 235, 221, ${alpha * 0.78})`;
        ctx.fillRect(sx, sy, 2.4 * scale, 2.4 * scale);
      }

      if (!reduced) {
        raf = window.requestAnimationFrame(draw);
      }
    };

    const ro = new ResizeObserver(resize);
    ro.observe(cv);
    raf = window.requestAnimationFrame(draw);

    return () => {
      window.cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [activeIndex]);

  return (
    <div className="relative h-full min-h-[360px] w-full border border-[#232B26] bg-[#060807]">
      <canvas ref={canvasRef} className="block h-full min-h-[360px] w-full" aria-hidden="true" />
      <div className="pointer-events-none absolute left-4 top-4 border border-[#232B26] bg-[#080A09]/90 px-3 py-1.5 font-mono-tech text-[10px] uppercase tracking-widest text-[#D6BA82]">
        3D MODEL · 0{activeIndex + 1} / 06
      </div>
      <div className="pointer-events-none absolute bottom-4 left-4 right-4 flex items-center justify-between border border-[#232B26] bg-[#080A09]/90 px-3.5 py-2 font-mono-tech text-[10px] uppercase tracking-wider text-[#A7B09F]">
        <span>ACTIVE DOMAIN: {label}</span>
        <span className="text-[#79845A]">REAL-TIME 3D MESH</span>
      </div>
    </div>
  );
};
