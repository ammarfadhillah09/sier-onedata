"use client";

import React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle2,
  MapPin,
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
  const conflictCardClass = `block bg-white rounded-2xl border p-6 shadow-2xs transition-colors ${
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
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold text-slate-600 uppercase tracking-wide">
          Konflik Menunggu Resolusi
        </p>
        <span
          className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 ${
            dashboardStats.pendingConflicts > 0
              ? "bg-red-50 text-red-600"
              : "bg-emerald-50 text-emerald-600"
          }`}
        >
          {dashboardStats.pendingConflicts > 0 ? (
            <AlertTriangle className="h-5 w-5" />
          ) : (
            <CheckCircle2 className="h-5 w-5" />
          )}
        </span>
      </div>
      <div className="mt-3.5 flex items-baseline gap-2.5">
        <span
          className={`text-2xl sm:text-3xl font-bold tabular-nums ${
            dashboardStats.pendingConflicts > 0
              ? "text-red-600"
              : "text-emerald-700"
          }`}
        >
          {dashboardStats.pendingConflicts} Konflik
        </span>
        {canOpenValidationGate && (
          <span className="text-sm font-semibold text-[#0B4A82] inline-flex items-center gap-1">
            Tinjau <ArrowRight className="h-3.5 w-3.5" />
          </span>
        )}
      </div>
      <p className="mt-2.5 text-sm text-slate-600 leading-relaxed">
        {dashboardStats.pendingConflicts > 0
          ? "Selisih kode kavling antar-divisi pada Validation Gate"
          : "Seluruh data lintas divisi selaras & terverifikasi"}
      </p>
    </>
  );
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-semibold text-slate-600 uppercase tracking-wide">
            Total Tenant Aktif
          </p>
          <span className="h-10 w-10 rounded-xl bg-blue-50 text-[#0B4A82] flex items-center justify-center shrink-0">
            <Building2 className="h-5 w-5" />
          </span>
        </div>
        <div className="mt-3.5 flex items-baseline gap-2">
          <span className="text-2xl sm:text-3xl font-bold text-[#083B70] tabular-nums">
            {loading
              ? "..."
              : `${dashboardStats.totalActiveTenants} Entitas Induk`}
          </span>
        </div>
        <p className="mt-2.5 text-sm text-slate-600 leading-relaxed">
          Master Tenant terstandar &bull;{" "}
          <span className="font-semibold text-emerald-700">0 Duplikasi</span>
        </p>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-semibold text-slate-600 uppercase tracking-wide">
            Okupansi Kavling Baku
          </p>
          <span className="h-10 w-10 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0">
            <MapPin className="h-5 w-5" />
          </span>
        </div>
        <div className="mt-3.5 flex flex-wrap items-baseline gap-2.5">
          <span className="text-2xl sm:text-3xl font-bold text-[#083B70] tabular-nums">
            {dashboardStats.occupiedKavlings} / {dashboardStats.totalKavlings}{" "}
            Kavling
          </span>
          <span className="rounded-full bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 text-xs font-semibold text-indigo-700 tabular-nums">
            {dashboardStats.occupancyRate}%
          </span>
        </div>
        <p className="mt-2.5 text-sm text-slate-600 tabular-nums leading-relaxed">
          Rentang K-01 s.d. K-12 &bull; Terisi{" "}
          {dashboardStats.occupiedKavlings} &bull; Kosong{" "}
          {dashboardStats.vacantKavlings}
        </p>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs flex items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-slate-600 uppercase tracking-wide">
            Data Health Score
          </p>
          <div className="mt-3 flex items-center gap-2">
            <span className="text-2xl sm:text-3xl font-bold text-[#083B70] tabular-nums">
              {dashboardStats.dataHealthScore}%
            </span>
          </div>
          <span
            className={`mt-2.5 inline-flex rounded-full px-2.5 py-1 text-xs font-semibold border ${
              dashboardStats.dataHealthScore >= 80
                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                : "bg-amber-50 text-amber-800 border-amber-200"
            }`}
          >
            {dashboardStats.dataHealthScore >= 80
              ? "Melampaui Target 80%"
              : "Target Standar >= 80%"}
          </span>
        </div>
        <HealthScoreRing score={dashboardStats.dataHealthScore} />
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
