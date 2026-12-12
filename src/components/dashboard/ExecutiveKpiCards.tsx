"use client";

import React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle2,
} from "lucide-react";
import type { DashboardStats } from "@/types/frontend";

function HealthScoreRing({ score }: { score: number }) {
  const clamped = Math.min(100, Math.max(0, score));
  const radius = 26;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (clamped / 100) * circumference;

  return (
    <div className="relative h-16 w-16 shrink-0 flex items-center justify-center">
      <svg className="h-16 w-16 -rotate-90" viewBox="0 0 64 64">
        <circle
          cx="32"
          cy="32"
          r={radius}
          fill="none"
          stroke="#E2E8F0"
          strokeWidth="6"
        />
        <circle
          cx="32"
          cy="32"
          r={radius}
          fill="none"
          stroke={clamped >= 80 ? "#059669" : "#D97706"}
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
        />
      </svg>
      <span className="absolute text-xs font-bold text-[#083B70] tabular-nums">
        {clamped}%
      </span>
    </div>
  );
}

interface ExecutiveKpiCardsProps {
  dashboardStats: DashboardStats;
  loading: boolean;
  canOpenValidationGate?: boolean;
}

export function ExecutiveKpiCards({
  dashboardStats,
  loading,
  canOpenValidationGate = true,
}: ExecutiveKpiCardsProps) {
  const conflictCardClass = `grid grid-rows-subgrid row-span-3 gap-y-2.5 min-w-0 bg-white rounded-xl border p-5 transition-colors ${
    dashboardStats.pendingConflicts > 0
      ? canOpenValidationGate
        ? "border-red-200 hover:border-red-300"
        : "border-red-200"
      : canOpenValidationGate
        ? "border-emerald-200 hover:border-emerald-300"
        : "border-emerald-200"
  }`;

  const conflictCardInner = (
    <>
      <div className="flex items-start justify-between gap-2 min-w-0">
        <p className="min-w-0 text-xs sm:text-sm font-medium leading-snug text-slate-500">
          Konflik Menunggu Resolusi
        </p>
        <span
          className={`h-8 w-8 rounded-lg flex items-center justify-center shrink-0 ${
            dashboardStats.pendingConflicts > 0
              ? "bg-red-50 text-red-600"
              : "bg-emerald-50 text-emerald-600"
          }`}
        >
          {dashboardStats.pendingConflicts > 0 ? (
            <AlertTriangle className="h-4 w-4" />
          ) : (
            <CheckCircle2 className="h-4 w-4" />
          )}
        </span>
      </div>
      <div className="flex items-end gap-2.5 min-w-0">
        <span
          className={`text-xl sm:text-2xl font-bold tracking-tight leading-tight tabular-nums ${
            dashboardStats.pendingConflicts > 0
              ? "text-red-600"
              : "text-emerald-700"
          }`}
        >
          {dashboardStats.pendingConflicts} Konflik
        </span>
        {canOpenValidationGate && (
          <span className="text-xs font-semibold text-[#0B4A82] inline-flex items-center gap-1 shrink-0 whitespace-nowrap pb-0.5">
            Tinjau <ArrowRight className="h-3.5 w-3.5" />
          </span>
        )}
      </div>
      <p className="self-start text-xs leading-relaxed text-slate-500 min-w-0">
        {dashboardStats.pendingConflicts > 0
          ? "Selisih kode kavling antar-divisi pada Validation Gate"
          : "Seluruh data lintas divisi selaras & terverifikasi"}
      </p>
    </>
  );
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
      <div className="grid grid-rows-subgrid row-span-3 gap-y-2.5 min-w-0 rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex items-start justify-between gap-2 min-w-0">
          <p className="min-w-0 text-xs sm:text-sm font-medium leading-snug text-slate-500">
            Total Tenant Aktif
          </p>
          <span className="h-8 w-8 rounded-lg bg-blue-50 text-[#0B4A82] flex items-center justify-center shrink-0">
            <Building2 className="h-4 w-4" />
          </span>
        </div>
        <div className="flex items-end min-w-0">
          <span className="text-xl sm:text-2xl font-bold tracking-tight leading-tight text-slate-900 tabular-nums">
            {loading
              ? "..."
              : `${dashboardStats.totalActiveTenants} Entitas Induk`}
          </span>
        </div>
        <p className="self-start text-xs leading-relaxed text-slate-500 min-w-0">
          Master Tenant terstandar &bull;{" "}
          <span className="font-semibold text-emerald-700">0 Duplikasi</span>
        </p>
      </div>

      <div className="grid grid-rows-subgrid row-span-3 gap-y-2.5 min-w-0 rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex items-start justify-between gap-2 min-w-0">
          <p className="min-w-0 text-xs sm:text-sm font-medium leading-snug text-slate-500">
            Okupansi Kavling Baku
          </p>
          <span className="shrink-0 whitespace-nowrap rounded-full bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700 tabular-nums">
            {dashboardStats.occupancyRate}% Okupansi
          </span>
        </div>
        <div className="flex items-end min-w-0">
          <span className="text-xl sm:text-2xl font-bold tracking-tight leading-tight text-slate-900 tabular-nums">
            {dashboardStats.occupiedKavlings} / {dashboardStats.totalKavlings}{" "}
            Kavling
          </span>
        </div>
        <p className="self-start text-xs leading-relaxed text-slate-500 tabular-nums min-w-0">
          Terisi {dashboardStats.occupiedKavlings} &bull; Kosong{" "}
          {dashboardStats.vacantKavlings}
        </p>
      </div>

      <div className="grid grid-rows-subgrid row-span-3 gap-y-2.5 min-w-0 rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex items-start justify-between gap-2 min-w-0">
          <p className="min-w-0 text-xs sm:text-sm font-medium leading-snug text-slate-500">
            Data Health Score
          </p>
          <span
            className={`shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold border ${
              dashboardStats.dataHealthScore >= 80
                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                : "bg-amber-50 text-amber-800 border-amber-200"
            }`}
          >
            {dashboardStats.dataHealthScore >= 80
              ? "Melampaui Target 80%"
              : "Target >= 80%"}
          </span>
        </div>
        <div className="flex items-end justify-between gap-3 min-w-0">
          <span className="text-xl sm:text-2xl font-bold tracking-tight leading-tight text-slate-900 tabular-nums">
            {dashboardStats.dataHealthScore}%
          </span>
          <HealthScoreRing score={dashboardStats.dataHealthScore} />
        </div>
        <p className="self-start text-xs leading-relaxed text-slate-500 min-w-0">
          Kepatuhan konsolidasi lintas divisi operasional
        </p>
      </div>

      {canOpenValidationGate ? (
        <Link href="/validation-gate" className={conflictCardClass}>
          {conflictCardInner}
        </Link>
      ) : (
        <div className={conflictCardClass}>{conflictCardInner}</div>
      )}
    </div>
  );
}
