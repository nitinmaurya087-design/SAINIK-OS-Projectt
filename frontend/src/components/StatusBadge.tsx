import React from "react";

interface BadgeProps {
  value: string;
}

const STYLES: Record<string, string> = {
  operational: "bg-[#526B45]/25 text-[#E7EBDD] border-[#526B45]/60",
  resolved: "bg-[#526B45]/25 text-[#E7EBDD] border-[#526B45]/60",
  low: "bg-[#202C24] text-[#A7B09F] border-[#344238]",
  maintenance: "bg-[#D5A441]/15 text-[#D5A441] border-[#D5A441]/40",
  in_progress: "bg-[#D5A441]/15 text-[#D5A441] border-[#D5A441]/40",
  medium: "bg-[#D5A441]/15 text-[#D5A441] border-[#D5A441]/40",
  faulty: "bg-[#C65B50]/15 text-[#C65B50] border-[#C65B50]/45",
  open: "bg-[#C65B50]/15 text-[#C65B50] border-[#C65B50]/45",
  high: "bg-[#D5A441]/25 text-[#D5A441] border-[#D5A441]/50",
  critical: "bg-[#C65B50]/25 text-[#C65B50] border-[#C65B50]/60 font-semibold",
};

export const StatusBadge: React.FC<BadgeProps> = ({ value }) => {
  const cls = STYLES[value] || "bg-[#202C24] text-[#A7B09F] border-[#344238]";
  const label = value.replace("_", " ");
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-[11px] font-medium uppercase tracking-wide ${cls}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {label}
    </span>
  );
};
