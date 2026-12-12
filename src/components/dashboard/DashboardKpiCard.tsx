"use client";

import React from "react";

export type KpiBadgeTone = "emerald" | "blue" | "amber" | "red" | "slate";

const BADGE_TONE_CLASSES: Record<KpiBadgeTone, string> = {
  emerald: "border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]",
  blue: "border-[#BFDBFE] bg-[#EFF6FF] text-[#1E40AF]",
  amber: "border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]",
  red: "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]",
  slate: "border-slate-200 bg-slate-50 text-slate-700",
};

export interface DashboardKpiCardProps {
  title: React.ReactNode;
  badge: React.ReactNode;
  badgeTone?: KpiBadgeTone;
  value: React.ReactNode;
  footer: React.ReactNode;
}

export function DashboardKpiGrid({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
      {children}
    </div>
  );
}

/**
 * Standardized KPI summary card using CSS Subgrid (`grid-rows-subgrid row-span-3`)
 * with strictly 3 direct child zones so title height differences (1–3 lines) and
 * footer height differences (1–2 lines) never shift the main KPI baseline across
 * sibling cards in the same visual row.
 */
export function DashboardKpiCard({
  title,
  badge,
  badgeTone = "slate",
  value,
  footer,
}: DashboardKpiCardProps) {
  return (
    <div className="grid grid-rows-subgrid row-span-3 gap-y-2.5 min-w-0 rounded-xl border border-slate-200 bg-white p-5">
      {/* Zona 1 — Header Kartu */}
      <div className="flex items-start justify-between gap-2 min-w-0">
        <p className="min-w-0 text-xs sm:text-sm font-medium leading-snug text-slate-500">
          {title}
        </p>
        <span
          className={`shrink-0 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tabular-nums ${BADGE_TONE_CLASSES[badgeTone]}`}
        >
          {badge}
        </span>
      </div>

      {/* Zona 2 — Angka KPI Utama */}
      <div className="flex items-end min-w-0">
        <p className="min-w-0 break-words text-xl sm:text-2xl font-bold tracking-tight leading-tight text-slate-900 tabular-nums">
          {value}
        </p>
      </div>

      {/* Zona 3 — Keterangan / Footer Bawah */}
      <div className="self-start text-xs leading-relaxed text-slate-500 min-w-0 tabular-nums">
        {footer}
      </div>
    </div>
  );
}
