import React from "react";

interface BadgeProps {
  value: string;
}

const STYLES: Record<string, string> = {
  operational: "bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/30",
  resolved: "bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/30",
  low: "bg-slate-500/15 text-slate-300 border-slate-500/30",
  maintenance: "bg-[#F59E0B]/15 text-[#F59E0B] border-[#F59E0B]/30",
  in_progress: "bg-[#F59E0B]/15 text-[#F59E0B] border-[#F59E0B]/30",
  medium: "bg-[#F59E0B]/15 text-[#F59E0B] border-[#F59E0B]/30",
  faulty: "bg-[#EF4444]/15 text-[#EF4444] border-[#EF4444]/30",
  open: "bg-[#EF4444]/15 text-[#EF4444] border-[#EF4444]/30",
  high: "bg-orange-500/15 text-orange-400 border-orange-500/30",
  critical: "bg-[#EF4444]/20 text-[#EF4444] border-[#EF4444]/40 font-semibold",
};

export const StatusBadge: React.FC<BadgeProps> = ({ value }) => {
  const cls =
    STYLES[value] || "bg-slate-500/15 text-slate-300 border-slate-500/30";
  const label = value.replace("_", " ");
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs capitalize ${cls}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {label}
    </span>
  );
};
