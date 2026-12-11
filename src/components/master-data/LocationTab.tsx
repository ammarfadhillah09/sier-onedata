"use client";

import React, { useMemo } from "react";
import { Edit3 } from "lucide-react";
import {
  getLocationAsetCodes,
  getLocationTenants,
} from "@/components/master-data/helpers";
import type { LocationDTO, TenantDTO } from "@/types/api";

interface LocationTabProps {
  locations: LocationDTO[];
  tenants: TenantDTO[];
  search: string;
  statusFilter: string;
  allowLocationWrite: boolean;
  onEditLocation: (location: LocationDTO) => void;
}

export function LocationTab({
  locations,
  tenants,
  search,
  statusFilter,
  allowLocationWrite,
  onEditLocation,
}: LocationTabProps) {
  const filteredLocations = useMemo(() => {
    const q = search.trim().toLowerCase();
    return locations.filter((l) => {
      if (statusFilter !== "ALL" && l.occupancy_status !== statusFilter)
        return false;
      if (!q) return true;
      const locationTenants = getLocationTenants(l);
      const asetCodes = getLocationAsetCodes(l, tenants);
      return (
        l.sier_kavling_code.toLowerCase().includes(q) ||
        l.zone_block.toLowerCase().includes(q) ||
        locationTenants.some(
          (t) =>
            t.legal_name.toLowerCase().includes(q) ||
            t.sier_tenant_code.toLowerCase().includes(q)
        ) ||
        asetCodes.some((code) => code.toLowerCase().includes(q))
      );
    });
  }, [locations, tenants, search, statusFilter]);

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[768px] text-left text-sm">
          <thead className="bg-slate-50 text-xs text-slate-700 font-semibold border-b border-slate-200">
            <tr>
              <th className="px-4 py-3.5">Kode Kavling Baku</th>
              <th className="px-4 py-3.5">Zona / Blok Kawasan</th>
              <th className="px-4 py-3.5">Luas Lahan</th>
              <th className="px-4 py-3.5">Status Okupansi</th>
              <th className="px-4 py-3.5">Tenant Penghuni (ID Induk)</th>
              <th className="px-4 py-3.5">Kode Lokal Aset</th>
              <th className="px-4 py-3.5 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredLocations.length === 0 ? (
              <tr>
                <td
                  colSpan={7}
                  className="px-4 py-12 text-center text-slate-600"
                >
                  Data kavling tidak ditemukan.
                </td>
              </tr>
            ) : (
              filteredLocations.map((loc) => {
                const locationTenants = getLocationTenants(loc);
                const asetCodes = getLocationAsetCodes(loc, tenants);

                return (
                  <tr key={loc.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-4 font-mono font-bold text-[#083B70]">
                      {loc.sier_kavling_code}
                    </td>
                    <td className="px-4 py-4 font-medium text-slate-900">
                      {loc.zone_block}
                    </td>
                    <td className="px-4 py-4 font-mono text-slate-800 tabular-nums">
                      {loc.area_sqm.toLocaleString("id-ID")} m²
                    </td>
                    <td className="px-4 py-4">
                      <span
                        className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold border ${
                          loc.occupancy_status === "OCCUPIED"
                            ? "bg-blue-50 text-blue-800 border-blue-200"
                            : loc.occupancy_status === "RESERVED"
                              ? "bg-amber-50 text-amber-800 border-amber-200"
                              : "bg-slate-100 text-slate-700 border-slate-200"
                        }`}
                      >
                        {loc.occupancy_status}
                      </span>
                    </td>
                    <td className="px-4 py-4 leading-relaxed">
                      {locationTenants.length > 0 ? (
                        <div className="space-y-1">
                          {locationTenants.map((tenantItem) => (
                            <div key={tenantItem.id}>
                              <span className="font-semibold text-slate-900">
                                {tenantItem.legal_name}
                              </span>
                              <span className="ml-2 font-mono text-xs text-[#0B4A82] font-semibold">
                                ({tenantItem.sier_tenant_code})
                              </span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <span className="text-slate-500">
                          Kosong / Belum Terisi
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-4 font-mono">
                      {asetCodes.length === 0 ? (
                        <span className="rounded-md bg-indigo-50 border border-indigo-200 px-2.5 py-1 text-xs font-semibold text-indigo-800">
                          -
                        </span>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {asetCodes.map((code) => (
                            <span
                              key={code}
                              className="rounded-md bg-indigo-50 border border-indigo-200 px-2.5 py-1 text-xs font-semibold text-indigo-800"
                            >
                              {code}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-4 text-right">
                      <button
                        type="button"
                        disabled={!allowLocationWrite}
                        onClick={() => onEditLocation(loc)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 px-3 py-1.5 text-xs font-semibold text-[#083B70] disabled:opacity-40 disabled:cursor-not-allowed"
                        title={
                          allowLocationWrite
                            ? "Edit Master Lokasi"
                            : "Hanya Divisi Aset atau Divisi IT yang dapat mengubah Master Lokasi"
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
