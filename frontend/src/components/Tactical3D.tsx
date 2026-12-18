import React, { useRef, useState } from "react";
import { Link } from "react-router-dom";

interface TiltCard3DProps {
  children: React.ReactNode;
  className?: string;
  intensity?: number;
  variant?: "dark" | "stone";
}

/**
 * Interactive 3D perspective card with subtle pointer-tracking tilt
 * and specular sheen. Respects prefers-reduced-motion automatically.
 */
export const TiltCard3D: React.FC<TiltCard3DProps> = ({
  children,
  className = "",
  intensity = 7,
  variant = "dark",
}) => {
  const cardRef = useRef<HTMLDivElement>(null);
  const [transform, setTransform] = useState(
    "perspective(1100px) rotateX(0deg) rotateY(0deg) translateZ(0px)",
  );
  const [glowPos, setGlowPos] = useState({ x: 50, y: 50, active: false });

  const handleMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    const rotY = (px - 0.5) * intensity * 2;
    const rotX = (0.5 - py) * intensity * 2;
    setTransform(
      `perspective(1100px) rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg) translateZ(8px)`,
    );
    setGlowPos({ x: px * 100, y: py * 100, active: true });
  };

  const handleLeave = () => {
    setTransform("perspective(1100px) rotateX(0deg) rotateY(0deg) translateZ(0px)");
    setGlowPos((prev) => ({ ...prev, active: false }));
  };

  const sheenColor =
    variant === "dark" ? "rgba(214, 186, 130, 0.14)" : "rgba(77, 87, 66, 0.10)";

  return (
    <div
      ref={cardRef}
      onPointerMove={handleMove}
      onPointerLeave={handleLeave}
      style={{
        transform,
        transformStyle: "preserve-3d",
        transition: "transform 220ms cubic-bezier(0.22, 1, 0.36, 1)",
      }}
      className={`relative will-change-transform ${className}`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-10 transition-opacity duration-300"
        style={{
          opacity: glowPos.active ? 1 : 0,
          background: `radial-gradient(circle 240px at ${glowPos.x}% ${glowPos.y}%, ${sheenColor}, transparent 75%)`,
        }}
      />
      <div style={{ transform: "translateZ(12px)" }} className="relative z-20 h-full">
        {children}
      </div>
    </div>
  );
};

interface TacticalButton3DProps {
  children: React.ReactNode;
  to?: string;
  onClick?: () => void;
  type?: "button" | "submit";
  variant?: "primary" | "olive" | "dark" | "ghost";
  className?: string;
}

const BUTTON_VARIANTS = {
  primary:
    "bg-[#E7EBDD] text-[#080A09] border-[#C9D0BE] shadow-[0_5px_0_#79845A,0_10px_24px_rgba(0,0,0,0.45)] hover:bg-[#D6BA82] active:shadow-[0_2px_0_#79845A] active:translate-y-[3px]",
  olive:
    "bg-[#3F4A32] text-[#F5F5F0] border-[#5D6B4A] shadow-[0_5px_0_#21271A,0_10px_22px_rgba(0,0,0,0.35)] hover:bg-[#4E5C3E] active:shadow-[0_2px_0_#21271A] active:translate-y-[3px]",
  dark:
    "bg-[#131815] text-[#E7EBDD] border-[#344238] shadow-[0_5px_0_#040605,0_10px_22px_rgba(0,0,0,0.4)] hover:border-[#79845A] active:shadow-[0_2px_0_#040605] active:translate-y-[3px]",
  ghost:
    "bg-[#F4F4EF] text-[#101311] border-[#A8A89E] shadow-[0_5px_0_#8C8C82,0_8px_18px_rgba(16,19,17,0.12)] hover:bg-[#FFFFFF] active:shadow-[0_2px_0_#8C8C82] active:translate-y-[3px]",
};

/**
 * 3D beveled tactical button with physical depth and tactile press state.
 */
export const TacticalButton3D: React.FC<TacticalButton3DProps> = ({
  children,
  to,
  onClick,
  type = "button",
  variant = "primary",
  className = "",
}) => {
  const base = `inline-flex items-center justify-center gap-2 border px-6 py-3.5 font-mono-tech text-xs font-semibold uppercase tracking-wider transition-all duration-150 ${BUTTON_VARIANTS[variant]} ${className}`;

  if (to) {
    return (
      <Link to={to} className={base}>
        {children}
      </Link>
    );
  }
  return (
    <button type={type} onClick={onClick} className={base}>
      {children}
    </button>
  );
};
