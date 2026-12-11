"use client";

import React, { useEffect, useState } from "react";
import { X } from "lucide-react";
import {
  findAllocatedLocations,
  getTenantDivisionCode,
} from "@/components/master-data/helpers";
import { getLocations, getTenants } from "@/lib/dataService";
import type {
  LocationDTO,
  TenantDTO,
  UtilityRecordDTO,
  UtilityType,
} from "@/types/api";

interface UtilityModalProps {
  mode: "create" | "edit";
  item?: UtilityRecordDTO;
  tenants: TenantDTO[];
  locations: LocationDTO[];
  utilitiesCount: number;
  onRefreshAll: () => Promise<void>;
  onClose: () => void;
  onCreate: (input: {
    tenant_id: string;
    location_id: string;
    utility_type: UtilityType;
    meter_number: string;
    monthly_usage: number;
    billing_period: string;
    local_code_utilitas?: string | null;
  }) => Promise<UtilityRecordDTO>;
  onUpdate: (
    id: string,
    input: {
      utility_type?: UtilityType;
      meter_number?: string;
      monthly_usage?: number;
      billing_period?: string;
      local_code_utilitas?: string | null;
    }
  ) => Promise<UtilityRecordDTO>;
}

export function UtilityModal({
  mode,
  item,
  tenants,
  locations,
  utilitiesCount,
  onRefreshAll,
  onClose,
  onCreate,
  onUpdate,
}: UtilityModalProps) {
  const firstTenantId = tenants[0]?.id ?? "";
  const initialTenantId =
    mode === "edit" && item ? item.tenant_id : firstTenantId;
  const initialLocationId =
    mode === "edit" && item
      ? item.location_id
      : (findAllocatedLocations(firstTenantId, tenants, locations)[0]?.id ?? "");

  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [uTenantId, setUTenantId] = useState(initialTenantId);
  const [uLocationId, setULocationId] = useState(initialLocationId);
  const [uType, setUType] = useState<UtilityType>(
    mode === "edit" && item ? item.utility_type : "WATER"
  );
  const [uMeter, setUMeter] = useState(
    mode === "edit" && item
      ? item.meter_number
      : `MTR-WTR-${String(utilitiesCount + 1).padStart(2, "0")}`
  );
  const [uUsage, setUUsage] = useState(
    mode === "edit" && item ? String(item.monthly_usage) : "1200"
  );
  const [uPeriod, setUPeriod] = useState(
    mode === "edit" && item ? item.billing_period : "2026-11"
  );
  const [uLocalCodeUtilitas, setULocalCodeUtilitas] = useState(
    getTenantDivisionCode(initialTenantId, "UTILITAS", tenants)
  );
  const [utilityTenantsOverride, setUtilityTenantsOverride] = useState<
    TenantDTO[] | null
  >(null);
  const [utilityLocationsOverride, setUtilityLocationsOverride] = useState<
    LocationDTO[] | null
  >(null);
  const [loadingUtilityOptions, setLoadingUtilityOptions] = useState(
    mode === "create"
  );

  useEffect(() => {
    if (mode !== "create") return;

    let active = true;
    void onRefreshAll();
    void Promise.all([getTenants(), getLocations()])
      .then(([freshTenants, freshLocations]) => {
        if (!active) return;
        setUtilityTenantsOverride(freshTenants);
        setUtilityLocationsOverride(freshLocations);
        setUTenantId((prevTenantId) => {
          const nextTenantId = prevTenantId || freshTenants[0]?.id || "";
          setULocationId((prevLocId) => {
            if (prevLocId) return prevLocId;
            return (
              findAllocatedLocations(
                nextTenantId,
                freshTenants,
                freshLocations
              )[0]?.id ?? ""
            );
          });
          setULocalCodeUtilitas(
            (prevCode) =>
              prevCode ||
              getTenantDivisionCode(nextTenantId, "UTILITAS", freshTenants)
          );
          return nextTenantId;
        });
      })
      .catch(() => {
        // Fallback smoothly to current DataContext state
      })
      .finally(() => {
        if (active) {
          setLoadingUtilityOptions(false);
        }
      });

    return () => {
      active = false;
    };
  }, [mode, onRefreshAll]);

  // Semua tenant & kavling dari API/database terbaru (tanpa filter penyembunyi)
  const utilityTenantOptions = utilityTenantsOverride ?? tenants;
  const utilityLocationOptions = utilityLocationsOverride ?? locations;

  const locationsOfTenant = (tenantId: string): LocationDTO[] =>
    findAllocatedLocations(
      tenantId,
      utilityTenantOptions,
      utilityLocationOptions
    );

  const effectiveUTenantId = uTenantId || utilityTenantOptions[0]?.id || "";
  const utilityTenantLocations = locationsOfTenant(effectiveUTenantId);
  const utilityAllocatedIds = new Set(utilityTenantLocations.map((l) => l.id));
  const utilityOtherLocations = utilityLocationOptions.filter(
    (l) => !utilityAllocatedIds.has(l.id)
  );
  const utilityHasAllocatedLocation = utilityTenantLocations.length > 0;
  const effectiveULocationId =
    uLocationId ||
    (utilityHasAllocatedLocation ? utilityTenantLocations[0].id : "");

  const handleUtilityTenantChange = (tenantId: string) => {
    setUTenantId(tenantId);
    setULocationId(locationsOfTenant(tenantId)[0]?.id ?? "");
    setULocalCodeUtilitas(
      getTenantDivisionCode(tenantId, "UTILITAS", utilityTenantOptions)
    );
  };

  const handleSaveUtility = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (
      mode === "create" &&
      (!effectiveUTenantId || !effectiveULocationId)
    ) {
      setFormError(
        "Pilih tenant dan kavling baku terlebih dahulu sebelum menyimpan data utilitas."
      );
      return;
    }

    setSaving(true);
    try {
      const normalizedUtilitasCode =
        uLocalCodeUtilitas.trim().toUpperCase() || null;
      if (mode === "create") {
        await onCreate({
          tenant_id: effectiveUTenantId,
          location_id: effectiveULocationId,
          utility_type: uType,
          meter_number: uMeter,
          monthly_usage: Number(uUsage),
          billing_period: uPeriod,
          local_code_utilitas: normalizedUtilitasCode,
        });
      } else if (item) {
        await onUpdate(item.id, {
          utility_type: uType,
          meter_number: uMeter,
          monthly_usage: Number(uUsage),
          billing_period: uPeriod,
          local_code_utilitas: normalizedUtilitasCode,
        });
      }
      onClose();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Gagal menyimpan utilitas."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <form
        onSubmit={handleSaveUtility}
        className="bg-white rounded-2xl border border-slate-200 w-[95vw] max-w-2xl max-h-[90vh] overflow-y-auto shadow-xl p-6 space-y-5"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-[#083B70]">
            {mode === "create"
              ? "Tambah Data Utilitas"
              : `Edit Utilitas ${item?.meter_number}`}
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

        {mode === "create" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                Tenant Induk
              </label>
              <select
                value={effectiveUTenantId}
                onChange={(e) => handleUtilityTenantChange(e.target.value)}
                required
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
              >
                {utilityTenantOptions.length === 0 && (
                  <option value="">Belum ada tenant terdaftar</option>
                )}
                {utilityTenantOptions.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.sier_tenant_code} — {t.legal_name}
                    {t.status !== "ACTIVE" ? " (Non-Aktif)" : ""}
                  </option>
                ))}
              </select>
              <p className="mt-1.5 text-xs text-slate-600">
                {loadingUtilityOptions
                  ? "Memperbarui daftar tenant terbaru dari database..."
                  : `${utilityTenantOptions.length} tenant dari database`}
              </p>
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                Kavling Baku
              </label>
              <select
                value={effectiveULocationId}
                onChange={(e) => setULocationId(e.target.value)}
                required
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
              >
                {utilityHasAllocatedLocation ? (
                  <>
                    <optgroup label="Kavling Teralokasi untuk Tenant Ini">
                      {utilityTenantLocations.map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.sier_kavling_code} — {l.zone_block}
                        </option>
                      ))}
                    </optgroup>
                    {utilityOtherLocations.length > 0 && (
                      <optgroup label="Semua Kavling Lainnya">
                        {utilityOtherLocations.map((l) => (
                          <option key={l.id} value={l.id}>
                            {l.sier_kavling_code} — {l.zone_block} (
                            {l.occupancy_status})
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </>
                ) : (
                  <>
                    <option value="">— Pilih kavling —</option>
                    {utilityLocationOptions.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.sier_kavling_code} — {l.zone_block} (
                        {l.occupancy_status})
                      </option>
                    ))}
                  </>
                )}
              </select>
              <p
                className={`mt-1.5 text-xs ${
                  utilityHasAllocatedLocation
                    ? "text-emerald-700"
                    : "text-amber-800"
                }`}
              >
                {utilityHasAllocatedLocation
                  ? `Terisi otomatis (${utilityLocationOptions.length} kavling tersedia): ${utilityTenantLocations
                      .map((l) => `${l.sier_kavling_code} (${l.zone_block})`)
                      .join(", ")}`
                  : `Tenant ini belum memiliki kavling teralokasi (${utilityLocationOptions.length} kavling tersedia).`}
              </p>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-semibold text-slate-800 mb-1.5">
              Jenis Layanan
            </label>
            <select
              value={uType}
              onChange={(e) => setUType(e.target.value as UtilityType)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
            >
              <option value="WATER">WATER (Air Industri)</option>
              <option value="ELECTRICITY">ELECTRICITY (Listrik)</option>
              <option value="IPAL">IPAL</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-semibold text-slate-800 mb-1.5">
              Nomor Meter
            </label>
            <input
              type="text"
              required
              value={uMeter}
              onChange={(e) => setUMeter(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-mono"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-semibold text-slate-800 mb-1.5">
              Pemakaian Bulanan
            </label>
            <input
              type="number"
              step="0.1"
              required
              value={uUsage}
              onChange={(e) => setUUsage(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-sm font-semibold text-slate-800 mb-1.5">
              Periode Tagih
            </label>
            <input
              type="text"
              required
              value={uPeriod}
              onChange={(e) => setUPeriod(e.target.value)}
              placeholder="2026-11"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-mono"
            />
          </div>
        </div>

        <div>
          <label className="block text-sm font-semibold text-slate-800 mb-1.5">
            Kode Lokal Utilitas (Opsional)
          </label>
          <input
            type="text"
            value={uLocalCodeUtilitas}
            onChange={(e) => setULocalCodeUtilitas(e.target.value)}
            placeholder="Contoh: UTL-KLS-106"
            className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-mono uppercase"
          />
          <p className="mt-1.5 text-xs text-slate-600">
            Disimpan ke <code className="font-mono">code_mappings</code> untuk
            tenant terkait agar tampil di kolom Mapping Kode Lokal (3 Divisi).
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
