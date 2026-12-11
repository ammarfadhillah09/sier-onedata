"use client";

import React from "react";
import { Calendar, Download, Eye, FileSpreadsheet, FileText } from "lucide-react";
import { ROLE_META } from "@/lib/rbac";
import type { UserDTO } from "@/types/api";

interface DashboardHeaderProps {
  user: UserDTO | null;
  period: string;
  onPeriodChange: (period: string) => void;
  onOpenReportModal: () => void;
  onExportExcel: () => void;
  onExportPdf: () => void;
}

export function DashboardHeader({
  user,
  period,
  onPeriodChange,
  onOpenReportModal,
  onExportExcel,
  onExportPdf,
}: DashboardHeaderProps) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-5">
      <div>
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-xl sm:text-2xl font-bold text-[#0F3D75]">
            Dashboard Eksekutif
          </h1>
          {user && (
            <span className="inline-flex items-center rounded-full bg-slate-100 border border-slate-200 px-3 py-1 text-xs font-semibold text-slate-800">
              {ROLE_META[user.role].label}
            </span>
          )}
        </div>
        <p className="mt-2 text-sm text-slate-600 leading-relaxed">
          Ringkasan konsolidasi Single Source of Truth lintas Divisi Bisnis,
          Aset, dan Utilitas PT SIER.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2.5 shrink-0">
        <div className="relative inline-flex items-center">
          <Calendar className="h-4 w-4 text-slate-600 absolute left-3.5 pointer-events-none" />
          <select
            value={period}
            onChange={(e) => onPeriodChange(e.target.value)}
            aria-label="Pilih periode laporan"
            className="rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-4 py-2.5 text-sm font-semibold text-slate-800 focus:border-[#0B4A82] focus:bg-white focus:outline-none"
          >
            <option value="November 2026">November 2026</option>
            <option value="Oktober 2026">Oktober 2026</option>
            <option value="Desember 2026">Desember 2026</option>
          </select>
        </div>

        <button
          type="button"
          onClick={onOpenReportModal}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 px-4 py-2.5 text-sm font-semibold transition-colors"
        >
          <Eye className="h-4 w-4 text-slate-600" />
          <span>Pratinjau Rekap</span>
        </button>

        <button
          type="button"
          onClick={onExportExcel}
          className="inline-flex items-center gap-2 rounded-xl border border-emerald-600/30 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 px-4 py-2.5 text-sm font-semibold transition-colors"
        >
          <FileSpreadsheet className="h-4 w-4" />
          <span>Ekspor Excel (.xlsx)</span>
        </button>

        <button
          type="button"
          onClick={onExportPdf}
          className="inline-flex items-center gap-2 rounded-xl bg-[#0B4A82] hover:bg-[#083B70] text-white px-4 py-2.5 text-sm font-semibold transition-colors shadow-2xs"
        >
          <FileText className="h-4 w-4" />
          <span>Ekspor Laporan PDF</span>
          <Download className="h-4 w-4 opacity-85" />
        </button>
      </div>
    </div>
  );
}
