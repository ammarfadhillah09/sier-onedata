"use client";

import React, { useEffect } from "react";
import { X } from "lucide-react";
import {
  formatOccupancyRoleLabel,
  getActiveLocationOccupancies,
  isLocationAreaUnset,
  isLocationZoneUnset,
} from "@/components/master-data/helpers";
import type { LocationDTO } from "@/types/api";

interface BisnisLocationDetailModalProps {
  location: LocationDTO;
  allowLocationWrite?: boolean;
  onClose: () => void;
  onSelectTenantProfile: (tenantId: string) => void;
  onEditLocation?: (location: LocationDTO) => void;
}

export function BisnisLocationDetailModal({
  location,
  allowLocationWrite = false,
  onClose,
  onSelectTenantProfile,
  onEditLocation,
}: BisnisLocationDetailModalProps) {
  const activeOccupancies = getActiveLocationOccupancies(location);
  const isMultiTenant = activeOccupancies.length > 1;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 p-4">
      <div className="bg-white rounded-lg border border-[#CBD5E1] w-[95vw] max-w-[680px] max-h-[90vh] overflow-y-auto">
        <div className="px-6 py-4 border-b border-[#E2E8F0] flex items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-[16px] font-bold text-[#0F172A]">
                Detail Alokasi Kavling {location.sier_kavling_code}
              </h3>
              {isMultiTenant && (
                <span className="rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#1E40AF]">
                  Multi-Tenant ({activeOccupancies.length})
                </span>
              )}
            </div>
            <p className="text-[12px] text-[#64748B] mt-0.5">
              {allowLocationWrite
                ? "Akses Edit Penuh • Dikelola Divisi Aset"
                : "Mode Read-Only • Dikelola Divisi Aset"}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup detail kavling"
            className="rounded p-1 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6 space-y-5 text-[13px]">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-4">
            <div>
              <p className="text-[11px] font-medium text-[#64748B]">
                Kode Kavling Baku
              </p>
              <p className="mt-1 font-mono font-bold text-[#1E40AF]">
                {location.sier_kavling_code}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-[#64748B]">
                Zona / Blok
              </p>
              <p className="mt-1 font-semibold text-[#0F172A]">
                {isLocationZoneUnset(location.zone_block) ? (
                  <span className="font-normal italic text-[#94A3B8]">
                    Belum diisi
                  </span>
                ) : (
                  location.zone_block
                )}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-[#64748B]">
                Luas Lahan
              </p>
              <p className="mt-1 font-mono font-semibold text-[#0F172A] tabular-nums">
                {isLocationAreaUnset(location.area_sqm) ? (
                  <span className="font-sans font-normal italic text-[#94A3B8]">
                    Belum diisi
                  </span>
                ) : (
                  <>
                    {location.area_sqm.toLocaleString("id-ID")} m&sup2;
                  </>
                )}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-[#64748B]">
                Status Okupansi
              </p>
              <span
                className={`mt-1 inline-block rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                  activeOccupancies.length > 0 ||
                  location.occupancy_status === "OCCUPIED"
                    ? "border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]"
                    : location.occupancy_status === "RESERVED"
                      ? "border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]"
                      : "border-[#BFDBFE] bg-[#EFF6FF] text-[#1E40AF]"
                }`}
              >
                {activeOccupancies.length > 0
                  ? "OCCUPIED"
                  : location.occupancy_status}
              </span>
            </div>
          </div>

          <div className="space-y-2.5">
            <h4 className="text-[13px] font-bold text-[#0F172A]">
              Daftar Tenant Aktif &amp; Perjanjian Kontrak (
              {activeOccupancies.length})
            </h4>

            {activeOccupancies.length === 0 ? (
              <div className="rounded-md border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-5 text-center text-[12px] text-[#64748B]">
                Kavling ini belum memiliki relasi hunian aktif.
              </div>
            ) : (
              <div className="border border-[#E2E8F0] rounded-md overflow-hidden">
                <table className="w-full text-left text-[12px]">
                  <thead className="bg-[#F8FAFC] text-[11px] font-semibold text-[#64748B] border-b border-[#E2E8F0]">
                    <tr>
                      <th className="px-3.5 py-2.5">ID Induk</th>
                      <th className="px-3.5 py-2.5">Nama Tenant</th>
                      <th className="px-3.5 py-2.5">Nomor Kontrak</th>
                      <th className="px-3.5 py-2.5">Peran</th>
                      <th className="px-3.5 py-2.5 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {activeOccupancies.map((occ) => (
                      <tr key={occ.id} className="hover:bg-[#F8FAFC]">
                        <td className="px-3.5 py-2.5 font-mono font-semibold text-[#1E40AF] whitespace-nowrap">
                          {occ.tenant?.sier_tenant_code ?? occ.tenantId}
                        </td>
                        <td className="px-3.5 py-2.5 font-semibold text-[#0F172A]">
                          {occ.tenant?.legal_name ?? "-"}
                        </td>
                        <td className="px-3.5 py-2.5 font-mono text-[#334155] whitespace-nowrap">
                          {occ.contractNumber}
                        </td>
                        <td className="px-3.5 py-2.5 whitespace-nowrap">
                          <span
                            className={`inline-block rounded border px-2 py-0.5 text-[11px] font-semibold ${
                              occ.occupancyRole === "CO_TENANT"
                                ? "border-[#BFDBFE] bg-[#EFF6FF] text-[#1E40AF]"
                                : occ.occupancyRole === "EXPANSION"
                                  ? "border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]"
                                  : "border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]"
                            }`}
                          >
                            {formatOccupancyRoleLabel(occ.occupancyRole)}
                          </span>
                        </td>
                        <td className="px-3.5 py-2.5 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => {
                              onSelectTenantProfile(occ.tenantId);
                              onClose();
                            }}
                            className="rounded border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] px-2.5 py-1 text-[11px] font-semibold text-[#0F172A]"
                          >
                            Profil 360&deg;
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        <div className="px-6 py-3.5 bg-[#F8FAFC] border-t border-[#E2E8F0] flex justify-end gap-2.5">
          {allowLocationWrite && onEditLocation && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onEditLocation(location);
              }}
              className="rounded-md bg-[#0F3D68] hover:bg-[#0B2E52] px-4 py-2 text-[12px] font-semibold text-white"
            >
              Edit Kavling
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] px-4 py-2 text-[12px] font-semibold text-[#334155]"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}
