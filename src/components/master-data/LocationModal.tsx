"use client";

import React, { useEffect, useState } from "react";
import { X } from "lucide-react";
import {
  getLocationTenantIds,
  getTenantDivisionCode,
  isLocationAreaUnset,
  isLocationZoneUnset,
} from "@/components/master-data/helpers";
import type {
  CreateLocationRequest,
  LocationDTO,
  OccupancyStatus,
  TenantDTO,
  UpdateLocationRequest,
} from "@/types/api";

interface LocationModalProps {
  mode: "create" | "edit";
  item?: LocationDTO;
  tenants: TenantDTO[];
  onClose: () => void;
  onCreate: (input: CreateLocationRequest) => Promise<LocationDTO>;
  onUpdate: (id: string, input: UpdateLocationRequest) => Promise<LocationDTO>;
}

export function LocationModal({
  mode,
  item,
  tenants,
  onClose,
  onCreate,
  onUpdate,
}: LocationModalProps) {
  const initialTenantIds =
    mode === "edit" && item ? getLocationTenantIds(item) : [];

  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [lCode, setLCode] = useState(
    mode === "edit" && item ? item.sier_kavling_code : ""
  );
  const [lZone, setLZone] = useState(
    mode === "edit" && item && !isLocationZoneUnset(item.zone_block)
      ? item.zone_block
      : ""
  );
  const [lArea, setLArea] = useState(
    mode === "edit" && item && !isLocationAreaUnset(item.area_sqm)
      ? String(item.area_sqm)
      : ""
  );
  const [lStatus, setLStatus] = useState<OccupancyStatus>(
    mode === "edit" && item ? item.occupancy_status : "VACANT"
  );
  const [selectedTenantIds, setSelectedTenantIds] =
    useState<string[]>(initialTenantIds);
  const [activeAsetTenantId, setActiveAsetTenantId] = useState<string>(
    initialTenantIds[0] ?? ""
  );
  const [lLocalCodeAset, setLLocalCodeAset] = useState<string>(
    getTenantDivisionCode(initialTenantIds[0] ?? "", "ASET", tenants)
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const availableTenants = tenants.filter(
    (t) => !selectedTenantIds.includes(t.id)
  );

  const handleAddTenant = (nextTenantId: string) => {
    if (!nextTenantId) return;
    setSelectedTenantIds((prev) =>
      prev.includes(nextTenantId) ? prev : [...prev, nextTenantId]
    );
    setActiveAsetTenantId(nextTenantId);
    setLLocalCodeAset(getTenantDivisionCode(nextTenantId, "ASET", tenants));
    if (lStatus === "VACANT") {
      setLStatus("OCCUPIED");
    }
  };

  const handleRemoveTenant = (tenantId: string) => {
    const nextIds = selectedTenantIds.filter((id) => id !== tenantId);
    setSelectedTenantIds(nextIds);
    if (nextIds.length === 0 && lStatus === "OCCUPIED") {
      setLStatus("VACANT");
    }
    if (activeAsetTenantId === tenantId) {
      const fallbackId = nextIds[0] ?? "";
      setActiveAsetTenantId(fallbackId);
      setLLocalCodeAset(getTenantDivisionCode(fallbackId, "ASET", tenants));
    }
  };

  const handleSelectActiveAsetTenant = (tenantId: string) => {
    setActiveAsetTenantId(tenantId);
    setLLocalCodeAset(getTenantDivisionCode(tenantId, "ASET", tenants));
  };

  const handleSaveLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!/^(K-(0[1-9]|[1-9][0-9])|SIER-[A-Z0-9-]+)$/i.test(lCode.trim())) {
      setFormError(
        "Pelanggaran Kamus Data: Format kode kavling harus K-01 s.d. K-99 atau SIER-XXX."
      );
      return;
    }
    if (lLocalCodeAset.trim() && selectedTenantIds.length === 0) {
      setFormError(
        "Pilih Tenant Penghuni terlebih dahulu untuk menyimpan Kode Lokal Aset."
      );
      return;
    }

    setSaving(true);
    try {
      const normalizedAsetCode = lLocalCodeAset.trim().toUpperCase() || null;
      const targetAsetTenantId =
        activeAsetTenantId || selectedTenantIds[0] || null;

      if (mode === "create") {
        await onCreate({
          sier_kavling_code: lCode.trim().toUpperCase(),
          zone_block: lZone,
          area_sqm: Number(lArea),
          occupancy_status: lStatus,
          tenant_id: targetAsetTenantId,
          tenant_ids: selectedTenantIds,
          local_code_aset: normalizedAsetCode,
        });
      } else if (item) {
        await onUpdate(item.id, {
          zone_block: lZone,
          area_sqm: Number(lArea),
          occupancy_status: lStatus,
          tenant_ids: selectedTenantIds,
          local_code_aset: normalizedAsetCode,
          local_code_aset_tenant_id: targetAsetTenantId,
        });
      }
      onClose();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Gagal menyimpan lokasi."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 p-4">
      <form
        onSubmit={handleSaveLocation}
        className="bg-white rounded-lg border border-[#CBD5E1] w-[95vw] max-w-[580px] max-h-[90vh] overflow-y-auto"
      >
        <div className="px-6 py-4 border-b border-[#E2E8F0] flex items-start justify-between gap-3">
          <div>
            <h3 className="text-[16px] font-bold text-[#0F172A]">
              {mode === "create"
                ? "Tambah Kavling & Properti Baku"
                : `Edit Kavling ${item?.sier_kavling_code ?? ""}`}
            </h3>
            <p className="text-[12px] text-[#64748B] mt-0.5">
              {mode === "create"
                ? "Registrasi kavling kawasan industri dengan relasi hunian Many-to-Many."
                : "Pembaruan zona, luas lahan, status okupansi, dan penghuni oleh Divisi Aset."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal kavling"
            className="rounded p-1 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[12px]">
            <span className="text-[#334155]">
              Standar Kode Kavling:{" "}
              <strong className="font-mono text-[#1E40AF]">
                K-01 s.d. K-99
              </strong>
            </span>
            <span className="rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#1E40AF]">
              Pemilik Data: Divisi Aset
            </span>
          </div>

          {formError && (
            <div className="rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-[12px] font-medium text-[#B91C1C]">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[12px] font-semibold text-[#0F172A] mb-1.5">
                Kode Kavling
              </label>
              <input
                type="text"
                required
                disabled={mode === "edit"}
                value={lCode}
                onChange={(e) => setLCode(e.target.value)}
                placeholder="Contoh: K-07 atau SIER-PIER-D06"
                className="w-full rounded-md border border-[#E2E8F0] bg-white px-3.5 py-2 text-[13px] font-mono uppercase text-[#0F172A] focus:border-[#0F3D68] focus:outline-none disabled:bg-[#F8FAFC] disabled:text-[#64748B]"
              />
            </div>
            <div>
              <label className="block text-[12px] font-semibold text-[#0F172A] mb-1.5">
                Luas Lahan (m&sup2;)
              </label>
              <input
                type="number"
                required
                min={1}
                step="any"
                value={lArea}
                onChange={(e) => setLArea(e.target.value)}
                placeholder="Masukkan luas lahan (m²)"
                className="w-full rounded-md border border-[#E2E8F0] bg-white px-3.5 py-2 text-[13px] font-mono text-[#0F172A] focus:border-[#0F3D68] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-[12px] font-semibold text-[#0F172A] mb-1.5">
              Blok Kawasan
            </label>
            <input
              type="text"
              required
              value={lZone}
              onChange={(e) => setLZone(e.target.value)}
              placeholder="Masukkan zona / blok kawasan (contoh: PIER Blok D)"
              className="w-full rounded-md border border-[#E2E8F0] bg-white px-3.5 py-2 text-[13px] text-[#0F172A] focus:border-[#0F3D68] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[12px] font-semibold text-[#0F172A] mb-1.5">
                Tenant Penghuni (Opsional)
              </label>
              <select
                value=""
                onChange={(e) => handleAddTenant(e.target.value)}
                className="w-full rounded-md border border-[#E2E8F0] bg-white px-3 py-2 text-[13px] text-[#0F172A] focus:border-[#0F3D68] focus:outline-none"
              >
                <option value="">
                  {selectedTenantIds.length === 0
                    ? "— Kosong / Belum Ada Penghuni —"
                    : "— Tambah Tenant Penghuni —"}
                </option>
                {availableTenants.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.sier_tenant_code} — {t.legal_name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[12px] font-semibold text-[#0F172A] mb-1.5">
                Status Okupansi
              </label>
              <select
                value={lStatus}
                onChange={(e) => setLStatus(e.target.value as OccupancyStatus)}
                className="w-full rounded-md border border-[#E2E8F0] bg-white px-3 py-2 text-[13px] text-[#0F172A] focus:border-[#0F3D68] focus:outline-none"
              >
                <option value="VACANT">VACANT</option>
                <option value="RESERVED">RESERVED</option>
                <option value="OCCUPIED">OCCUPIED</option>
              </select>
            </div>
          </div>

          {selectedTenantIds.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {selectedTenantIds.map((tid) => {
                const tenantInfo =
                  tenants.find((t) => t.id === tid) ??
                  item?.tenants?.find((t) => t.id === tid);
                const isActive = activeAsetTenantId === tid;
                return (
                  <span
                    key={tid}
                    className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1 text-[12px] font-semibold ${
                      isActive
                        ? "bg-[#EFF6FF] border-[#BFDBFE] text-[#1E40AF]"
                        : "bg-[#F8FAFC] border-[#E2E8F0] text-[#334155]"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectActiveAsetTenant(tid)}
                      className="text-left hover:underline"
                      title="Pilih tenant ini untuk mengatur Kode Lokal Aset"
                    >
                      {tenantInfo
                        ? `${tenantInfo.sier_tenant_code} — ${tenantInfo.legal_name}`
                        : tid}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveTenant(tid)}
                      className="rounded p-0.5 text-[#64748B] hover:text-[#0F172A]"
                      aria-label={`Hapus ${tenantInfo?.legal_name ?? tid}`}
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </span>
                );
              })}
            </div>
          )}

          <div>
            <label className="block text-[12px] font-semibold text-[#0F172A] mb-1.5">
              Kode Lokal Aset (Opsional)
            </label>
            <input
              type="text"
              value={lLocalCodeAset}
              onChange={(e) => setLLocalCodeAset(e.target.value)}
              placeholder="Contoh: AST-07"
              className="w-full rounded-md border border-[#E2E8F0] bg-white px-3.5 py-2 text-[13px] font-mono uppercase text-[#0F172A] focus:border-[#0F3D68] focus:outline-none"
            />
            <p className="mt-1.5 text-[11px] text-[#64748B]">
              Disimpan ke <code className="font-mono">code_mappings</code> dan
              tampil di kolom Mapping Kode Lokal (3 Divisi) jika Tenant Penghuni
              dipilih.
            </p>
          </div>
        </div>

        <div className="px-6 py-4 bg-[#F8FAFC] border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
          <p className="text-[11px] text-[#64748B]">
            Perubahan tercatat otomatis di Audit Log &amp; tersinkron ke SIER-09.
          </p>
          <div className="flex items-center gap-2.5 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] px-4 py-2 text-[13px] font-semibold text-[#334155]"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-md bg-[#0F3D68] hover:bg-[#0B2E52] text-white px-4 py-2 text-[13px] font-semibold disabled:opacity-50"
            >
              {saving ? "Menyimpan..." : "Simpan & Catat Audit"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
