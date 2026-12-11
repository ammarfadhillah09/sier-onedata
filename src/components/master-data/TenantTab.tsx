"use client";

import React, { useMemo } from "react";
import { AlertTriangle, Edit3, Eye, ShieldCheck } from "lucide-react";
import {
  findAllocatedLocations,
  getTenantDivisionCode,
} from "@/components/master-data/helpers";
import type { LocationDTO, TenantDTO, UtilityRecordDTO } from "@/types/api";

interface TenantTabProps {
  tenants: TenantDTO[];
  locations: LocationDTO[];
  utilities: UtilityRecordDTO[];
  conflictMap: Map<string, string>;
  search: string;
  statusFilter: string;
  allowTenantWrite: boolean;
  onSelectTenant: (tenantId: string) => void;
  onEditTenant: (tenant: TenantDTO) => void;
}

export function TenantTab({
  tenants,
  locations,
  utilities,
  conflictMap,
  search,
  statusFilter,
  allowTenantWrite,
  onSelectTenant,
  onEditTenant,
}: TenantTabProps) {
  const filteredTenants = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tenants.filter((t) => {
      if (statusFilter !== "ALL" && t.status !== statusFilter) return false;
      if (!q) return true;
      const tenantLocs = findAllocatedLocations(t.id, tenants, locations);
      const localCodes = (t.code_mappings ?? [])
        .map((m) => m.local_code.toLowerCase())
        .join(" ");
      return (
        t.sier_tenant_code.toLowerCase().includes(q) ||
        t.legal_name.toLowerCase().includes(q) ||
        (t.nib_npwp ?? "").toLowerCase().includes(q) ||
        t.industry_sector.toLowerCase().includes(q) ||
        tenantLocs.some(
          (loc) =>
            loc.sier_kavling_code.toLowerCase().includes(q) ||
            loc.zone_block.toLowerCase().includes(q)
        ) ||
        localCodes.includes(q)
      );
    });
  }, [tenants, locations, search, statusFilter]);

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[768px] text-left text-sm">
          <thead className="bg-slate-50 text-xs text-slate-700 font-semibold border-b border-slate-200">
            <tr>
              <th className="px-4 py-3.5">ID Induk Tunggal</th>
              <th className="px-4 py-3.5">Nama Tenant Baku</th>
              <th className="px-4 py-3.5">Kavling Baku</th>
              <th className="px-4 py-3.5">Layanan Utilitas</th>
              <th className="px-4 py-3.5">Mapping Kode Lokal (3 Divisi)</th>
              <th className="px-4 py-3.5">Status</th>
              <th className="px-4 py-3.5 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredTenants.length === 0 ? (
              <tr>
                <td
                  colSpan={7}
                  className="px-4 py-12 text-center text-slate-600"
                >
                  Data induk tidak ditemukan.
                </td>
              </tr>
            ) : (
              filteredTenants.map((t) => {
                const tenantLocs = findAllocatedLocations(
                  t.id,
                  tenants,
                  locations
                );
                const tUtils = utilities.filter((u) => u.tenant_id === t.id);
                const conflictDetail = conflictMap.get(t.sier_tenant_code);
                const bisnisCode =
                  getTenantDivisionCode(t.id, "BISNIS", tenants) || "-";
                const asetCode =
                  getTenantDivisionCode(t.id, "ASET", tenants) || "-";
                const utilitasCode =
                  getTenantDivisionCode(t.id, "UTILITAS", tenants) || "-";

                return (
                  <tr key={t.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-4 font-mono font-bold text-[#083B70] whitespace-nowrap align-middle">
                      <span className="inline-flex rounded-lg bg-blue-50 border border-blue-200 px-2.5 py-1 text-xs">
                        {t.sier_tenant_code}
                      </span>
                    </td>
                    <td className="px-4 py-4 align-middle leading-relaxed">
                      <button
                        type="button"
                        onClick={() => onSelectTenant(t.id)}
                        className="font-bold text-slate-900 text-sm hover:text-[#0B4A82] hover:underline text-left"
                      >
                        {t.legal_name}
                      </button>
                      <p className="mt-1 text-xs text-slate-600">
                        NIB/NPWP: {t.nib_npwp ?? "-"} &bull; {t.industry_sector}
                      </p>
                    </td>
                    <td className="px-4 py-4 align-middle leading-relaxed">
                      {conflictDetail ? (
                        <span className="inline-flex items-center gap-1.5 rounded-lg bg-red-50 border border-red-200 px-2.5 py-1 text-xs font-semibold text-red-700">
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                          Konflik: {conflictDetail}
                        </span>
                      ) : tenantLocs.length > 0 ? (
                        <div className="space-y-1.5">
                          {tenantLocs.map((loc) => (
                            <div key={loc.id}>
                              <span className="font-mono font-bold text-slate-900">
                                {loc.sier_kavling_code}
                              </span>
                              <p className="mt-0.5 text-xs text-slate-600">
                                {loc.zone_block}
                              </p>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <span className="text-slate-500">
                          Belum dialokasikan
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-4 align-middle">
                      <div className="flex flex-wrap gap-1.5">
                        {tUtils.length === 0 ? (
                          <span className="text-slate-500">-</span>
                        ) : (
                          Array.from(
                            new Set(tUtils.map((u) => u.utility_type))
                          ).map((type) => (
                            <span
                              key={type}
                              className="inline-flex items-center rounded-md bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-800"
                            >
                              {type === "WATER"
                                ? "Air"
                                : type === "ELECTRICITY"
                                  ? "Listrik"
                                  : "IPAL"}
                            </span>
                          ))
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-4 align-middle">
                      <div className="flex flex-wrap gap-2 font-mono text-xs">
                        <span className="rounded-md bg-blue-50 border border-blue-200 px-2.5 py-1 font-semibold text-blue-800">
                          {bisnisCode}
                        </span>
                        <span className="rounded-md bg-indigo-50 border border-indigo-200 px-2.5 py-1 font-semibold text-indigo-800">
                          {asetCode}
                        </span>
                        <span className="rounded-md bg-cyan-50 border border-cyan-200 px-2.5 py-1 font-semibold text-cyan-800">
                          {utilitasCode}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-4 align-middle">
                      <span
                        className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${
                          t.status === "ACTIVE"
                            ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                            : "bg-slate-100 text-slate-700 border border-slate-200"
                        }`}
                      >
                        {t.status === "ACTIVE" ? "Aktif" : "Non-Aktif"}
                      </span>
                    </td>
                    <td className="px-4 py-4 text-right whitespace-nowrap space-x-2 align-middle">
                      <button
                        type="button"
                        onClick={() => onSelectTenant(t.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800"
                        title="Buka Profil Terpadu 360°"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Profil 360°
                      </button>
                      <button
                        type="button"
                        disabled={!allowTenantWrite}
                        onClick={() => onEditTenant(t)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 px-3 py-1.5 text-xs font-semibold text-[#083B70] disabled:opacity-40 disabled:cursor-not-allowed"
                        title={
                          allowTenantWrite
                            ? "Edit Master Tenant"
                            : "Hanya Divisi Bisnis yang dapat mengubah Master Tenant"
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
      <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 text-xs text-slate-600 flex items-center justify-between">
        <span>
          Menampilkan {filteredTenants.length} entitas induk tunggal (0
          duplikasi).
        </span>
        <span className="inline-flex items-center gap-1.5 text-emerald-700 font-semibold">
          <ShieldCheck className="h-4 w-4" />
          Keuangan &amp; SDM Terisolasi
        </span>
      </div>
    </div>
  );
}
