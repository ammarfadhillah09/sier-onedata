"use client";

import React from "react";
import Link from "next/link";
import { AlertTriangle, ArrowRight, CheckCircle2 } from "lucide-react";
import type { DashboardStats } from "@/types/frontend";

interface ActiveConflictsTableProps {
  activeConflicts: DashboardStats["activeConflicts"];
  canOpenValidationGate?: boolean;
}

export function ActiveConflictsTable({
  activeConflicts,
  canOpenValidationGate = true,
}: ActiveConflictsTableProps) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
      <div className="p-6 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-[#083B70]">
            Daftar Konflik Lintas Divisi Terkini
          </h2>
          <p className="mt-1 text-sm text-slate-600 leading-relaxed">
            Ketidaksesuaian kode kavling antar-divisi yang ditahan di Validation
            &amp; Conflict Gate
          </p>
        </div>
        {canOpenValidationGate && (
          <Link
            href="/validation-gate"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0B4A82] hover:underline shrink-0"
          >
            <span>Buka Validation &amp; Conflict Gate</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        )}
      </div>

      {activeConflicts.length === 0 ? (
        <div className="p-10 text-center">
          <CheckCircle2 className="h-10 w-10 text-emerald-600 mx-auto" />
          <p className="mt-3 text-base font-semibold text-slate-900">
            Nol Konflik Lintas Divisi
          </p>
          <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
            Seluruh kode kavling dan entitas tenant telah selaras pada Master
            Data Single Source of Truth.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[768px] text-left text-sm">
            <thead className="bg-slate-50 text-xs text-slate-700 font-semibold border-b border-slate-200">
              <tr>
                <th className="px-5 py-3.5">ID Induk</th>
                <th className="px-5 py-3.5">Nama Tenant Baku</th>
                <th className="px-5 py-3.5">Detail Bentrok Kavling</th>
                <th className="px-5 py-3.5">Divisi Terkait</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {activeConflicts.map((c) => (
                <tr key={c.canonicalKey} className="hover:bg-slate-50/80">
                  <td className="px-5 py-4 font-mono font-semibold text-[#083B70] whitespace-nowrap">
                    {c.sierTenantCode}
                  </td>
                  <td className="px-5 py-4 font-semibold text-slate-900">
                    {c.namaTenant}
                  </td>
                  <td className="px-5 py-4 leading-relaxed">
                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-red-50 border border-red-200 px-3 py-1.5 text-xs font-medium text-red-800">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-red-600" />
                      {c.detail}
                    </span>
                  </td>
                  <td className="px-5 py-4 text-slate-700">{c.divisions}</td>
                  <td className="px-5 py-4">
                    <span className="inline-flex rounded-full bg-amber-50 border border-amber-200 px-3 py-1 text-xs font-semibold text-amber-800">
                      Menunggu Resolusi PIC
                    </span>
                  </td>
                  <td className="px-5 py-4 text-right">
                    {canOpenValidationGate ? (
                      <Link
                        href="/validation-gate"
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B4A82] hover:bg-[#083B70] text-white px-3.5 py-2 text-xs font-semibold transition-colors"
                      >
                        Tinjau
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    ) : (
                      <span className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-600">
                        Dipantau (Read-Only)
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
