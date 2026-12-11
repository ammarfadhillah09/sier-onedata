"use client";

import React, { useState } from "react";
import { X } from "lucide-react";
import {
  getLocationTenantIds,
  getTenantDivisionCode,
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
    mode === "edit" && item ? item.zone_block : ""
  );
  const [lArea, setLArea] = useState(
    mode === "edit" && item ? String(item.area_sqm) : ""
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
    if (!/^(K-(0[1-9]|1[0-2])|SIER-[A-Z0-9-]+)$/i.test(lCode.trim())) {
      setFormError(
        "Pelanggaran Kamus Data: Format kode kavling harus K-01 s.d. K-12 atau SIER-XXX."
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <form
        onSubmit={handleSaveLocation}
        className="bg-white rounded-2xl border border-slate-200 w-[95vw] max-w-2xl max-h-[90vh] overflow-y-auto shadow-xl p-6 space-y-5"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-[#083B70]">
            {mode === "create"
              ? "Tambah Kavling Baru"
              : `Edit Kavling ${item?.sier_kavling_code}`}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-500 hover:text-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {formError && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-800">
            {formError}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-semibold text-slate-800 mb-1.5">
              Kode Kavling
            </label>
            <input
              type="text"
              required
              disabled={mode === "edit"}
              value={lCode}
              onChange={(e) => setLCode(e.target.value)}
              placeholder="Contoh: SIER-PIER-D06"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-mono uppercase disabled:bg-slate-100"
            />
          </div>
          <div>
            <label className="block text-sm font-semibold text-slate-800 mb-1.5">
              Luas Lahan (m²)
            </label>
            <input
              type="number"
              required
              min={1}
              step="any"
              value={lArea}
              onChange={(e) => setLArea(e.target.value)}
              placeholder="Contoh: 5000"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-mono"
            />
          </div>
        </div>

        <div>
          <label className="block text-sm font-semibold text-slate-800 mb-1.5">
            Blok Kawasan
          </label>
          <input
            type="text"
            required
            value={lZone}
            onChange={(e) => setLZone(e.target.value)}
            placeholder="Contoh: PIER Blok D"
            className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-semibold text-slate-800 mb-1.5">
              Tenant Penghuni (Opsional)
            </label>
            <select
              value=""
              onChange={(e) => handleAddTenant(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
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
            <label className="block text-sm font-semibold text-slate-800 mb-1.5">
              Status Okupansi
            </label>
            <select
              value={lStatus}
              onChange={(e) => setLStatus(e.target.value as OccupancyStatus)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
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
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                    isActive
                      ? "bg-blue-50 border-blue-200 text-[#083B70]"
                      : "bg-slate-50 border-slate-200 text-slate-800"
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
                    className="rounded p-0.5 text-slate-500 hover:text-slate-800"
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
          <label className="block text-sm font-semibold text-slate-800 mb-1.5">
            Kode Lokal Aset (Opsional)
          </label>
          <input
            type="text"
            value={lLocalCodeAset}
            onChange={(e) => setLLocalCodeAset(e.target.value)}
            placeholder="Contoh: AST-RKT-K07"
            className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-mono uppercase"
          />
          <p className="mt-1.5 text-xs text-slate-600">
            Disimpan ke <code className="font-mono">code_mappings</code> dan
            tampil di kolom Mapping Kode Lokal (3 Divisi) jika Tenant Penghuni
            dipilih.
          </p>
        </div>

        <div className="flex justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-xl bg-[#0B4A82] hover:bg-[#083B70] text-white px-4 py-2.5 text-sm font-semibold disabled:opacity-50"
          >
            {saving ? "Menyimpan..." : "Simpan & Catat Audit"}
          </button>
        </div>
      </form>
    </div>
  );
}
