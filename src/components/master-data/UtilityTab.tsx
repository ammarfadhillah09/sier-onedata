"use client";

import React, { useMemo } from "react";
import { Droplets, Edit3, Zap } from "lucide-react";
import { getTenantDivisionCode } from "@/components/master-data/helpers";
import type { TenantDTO, UtilityRecordDTO } from "@/types/api";

interface UtilityTabProps {
  utilities: UtilityRecordDTO[];
  tenants: TenantDTO[];
  search: string;
  statusFilter: string;
  allowUtilityWrite: boolean;
  onEditUtility: (utility: UtilityRecordDTO) => void;
}

export function UtilityTab({
  utilities,
  tenants,
  search,
  statusFilter,
  allowUtilityWrite,
  onEditUtility,
}: UtilityTabProps) {
  const filteredUtilities = useMemo(() => {
    const q = search.trim().toLowerCase();
    return utilities.filter((u) => {
      if (statusFilter !== "ALL" && u.utility_type !== statusFilter)
        return false;
      if (!q) return true;
      return (
        u.meter_number.toLowerCase().includes(q) ||
        u.utility_type.toLowerCase().includes(q) ||
        (u.tenant?.legal_name.toLowerCase().includes(q) ?? false) ||
        (u.tenant?.sier_tenant_code.toLowerCase().includes(q) ?? false) ||
        (u.location?.sier_kavling_code.toLowerCase().includes(q) ?? false)
      );
    });
  }, [utilities, search, statusFilter]);

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[768px] text-left text-sm">
          <thead className="bg-slate-50 text-xs text-slate-700 font-semibold border-b border-slate-200">
            <tr>
              <th className="px-4 py-3.5">Nomor Meter</th>
              <th className="px-4 py-3.5">Jenis Layanan</th>
              <th className="px-4 py-3.5">Tenant (ID Induk)</th>
              <th className="px-4 py-3.5">Kavling Baku</th>
              <th className="px-4 py-3.5">Pemakaian Bulanan</th>
              <th className="px-4 py-3.5">Periode</th>
              <th className="px-4 py-3.5">Kode Lokal Utilitas</th>
              <th className="px-4 py-3.5 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredUtilities.length === 0 ? (
              <tr>
                <td
                  colSpan={8}
                  className="px-4 py-12 text-center text-slate-600"
                >
                  Data utilitas tidak ditemukan.
                </td>
              </tr>
            ) : (
              filteredUtilities.map((ut) => {
                const utCode =
                  getTenantDivisionCode(ut.tenant_id, "UTILITAS", tenants) ||
                  "-";
                const isContohAElectricity =
                  ut.utility_type === "ELECTRICITY" &&
                  (ut.tenant?.legal_name.toLowerCase().includes("contoh a") ||
                    ut.tenant?.sier_tenant_code === "SIER-TNT-001");

                return (
                  <tr key={ut.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-4 font-mono font-bold text-[#083B70]">
                      {ut.meter_number}
                    </td>
                    <td className="px-4 py-4">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold border ${
                          ut.utility_type === "WATER"
                            ? "bg-sky-50 text-sky-800 border-sky-200"
                            : ut.utility_type === "ELECTRICITY"
                              ? "bg-amber-50 text-amber-800 border-amber-200"
                              : "bg-teal-50 text-teal-800 border-teal-200"
                        }`}
                      >
                        {ut.utility_type === "WATER" && (
                          <Droplets className="h-3.5 w-3.5" />
                        )}
                        {ut.utility_type === "ELECTRICITY" && (
                          <Zap className="h-3.5 w-3.5" />
                        )}
                        {ut.utility_type}
                      </span>
                    </td>
                    <td className="px-4 py-4 leading-relaxed">
                      <p className="font-semibold text-slate-900">
                        {ut.tenant?.legal_name ?? "-"}
                      </p>
                      <p className="mt-0.5 font-mono text-xs text-slate-600">
                        {ut.tenant?.sier_tenant_code ?? "-"}
                      </p>
                    </td>
                    <td className="px-4 py-4 font-mono font-semibold text-slate-900">
                      {ut.location?.sier_kavling_code ?? "-"}
                    </td>
                    <td className="px-4 py-4 font-mono font-semibold text-slate-900 tabular-nums">
                      {ut.monthly_usage.toLocaleString("id-ID")}{" "}
                      {ut.utility_type === "ELECTRICITY" ? "kWh" : "m³"}
                      {isContohAElectricity && (
                        <span className="ml-2 rounded bg-amber-50 border border-amber-200 px-2 py-0.5 text-xs font-semibold text-amber-800">
                          555 kVA
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-4 font-mono text-slate-700">
                      {ut.billing_period}
                    </td>
                    <td className="px-4 py-4 font-mono">
                      <span className="rounded-md bg-cyan-50 border border-cyan-200 px-2.5 py-1 text-xs font-semibold text-cyan-800">
                        {utCode}
                      </span>
                    </td>
                    <td className="px-4 py-4 text-right">
                      <button
                        type="button"
                        disabled={!allowUtilityWrite}
                        onClick={() => onEditUtility(ut)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 px-3 py-1.5 text-xs font-semibold text-[#083B70] disabled:opacity-40 disabled:cursor-not-allowed"
                        title={
                          allowUtilityWrite
                            ? "Edit Master Utilitas"
                            : "Hanya Divisi Utilitas yang dapat mengubah Master Utilitas"
                        }
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        Edit
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
