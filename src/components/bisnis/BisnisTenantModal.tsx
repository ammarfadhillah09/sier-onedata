"use client";

import React, { useEffect, useMemo, useState } from "react";
import { X } from "lucide-react";
import {
  getActiveLocationOccupancies,
  getTenantDivisionCode,
  isLocationZoneUnset,
} from "@/components/master-data/helpers";
import { canonicalizeCompanyName } from "@/lib/validationEngine";
import type { LocationDTO, TenantDTO, TenantStatus } from "@/types/api";

interface BisnisTenantModalProps {
  mode: "create" | "edit";
  item?: TenantDTO;
  tenants: TenantDTO[];
  locations: LocationDTO[];
  actorName: string;
  onClose: () => void;
  onCreate: (input: {
    legal_name: string;
    nib_npwp?: string | null;
    industry_sector: string;
    status?: TenantStatus;
    local_code_bisnis?: string;
    location_ids?: string[];
    contract_number?: string;
  }) => Promise<TenantDTO>;
  onUpdate: (
    id: string,
    input: {
      legal_name?: string;
      nib_npwp?: string | null;
      industry_sector?: string;
      status?: TenantStatus;
    }
  ) => Promise<TenantDTO>;
}

function getNextCodeNumbers(tenants: TenantDTO[]): {
  sierCode: string;
  localBisnisCode: string;
} {
  let maxSier = tenants.length;
  let maxLocal = tenants.length;

  for (const t of tenants) {
    const m = t.sier_tenant_code.match(/(\d+)$/);
    if (m) {
      maxSier = Math.max(maxSier, parseInt(m[1], 10));
    }
    for (const cm of t.code_mappings ?? []) {
      if (cm.division === "BISNIS") {
        const lm = cm.local_code.match(/^T-(\d+)$/i);
        if (lm) {
          maxLocal = Math.max(maxLocal, parseInt(lm[1], 10));
        }
      }
    }
  }

  return {
    sierCode: `SIER-TNT-${String(maxSier + 1).padStart(3, "0")}`,
    localBisnisCode: `T-${String(maxLocal + 1).padStart(2, "0")}`,
  };
}

export function BisnisTenantModal({
  mode,
  item,
  tenants,
  locations,
  actorName,
  onClose,
  onCreate,
  onUpdate,
}: BisnisTenantModalProps) {
  const { sierCode: previewAutoSierCode, localBisnisCode: defaultLocalCode } =
    useMemo(() => getNextCodeNumbers(tenants), [tenants]);

  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [legalName, setLegalName] = useState(
    mode === "edit" && item ? item.legal_name : "PT "
  );
  const [nibNpwp, setNibNpwp] = useState(
    mode === "edit" && item ? (item.nib_npwp ?? "") : ""
  );
  const [sector, setSector] = useState(
    mode === "edit" && item ? item.industry_sector : "Manufaktur Industri"
  );
  const [status, setStatus] = useState<TenantStatus>(
    mode === "edit" && item ? item.status : "ACTIVE"
  );
  const [localCode, setLocalCode] = useState(defaultLocalCode);
  const [selectedLocationId, setSelectedLocationId] = useState<string>("");
  const [contractNumber, setContractNumber] = useState<string>("");

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const selectedLocation = useMemo(
    () => locations.find((l) => l.id === selectedLocationId) ?? null,
    [locations, selectedLocationId]
  );

  const selectedLocationActiveOccupancies = useMemo(
    () => (selectedLocation ? getActiveLocationOccupancies(selectedLocation) : []),
    [selectedLocation]
  );

  const kamusCheck = useMemo(() => {
    const trimmed = legalName.trim();
    if (!trimmed) return { warning: null, suggested: "" };
    const { standardName, missingPt, freeSuffix } =
      canonicalizeCompanyName(trimmed);
    if (missingPt) {
      return {
        warning: `Saran Kamus Data: Awalan 'PT ' belum tercantum. Sistem akan menyimpan sebagai '${standardName}'.`,
        suggested: standardName,
      };
    }
    if (freeSuffix) {
      return {
        warning: `Saran Kamus Data: Imbuhan bebas ('${freeSuffix}') dilarang pada Nama Induk Baku. Disarankan '${standardName}'.`,
        suggested: standardName,
      };
    }
    return { warning: null, suggested: trimmed };
  }, [legalName]);

  const duplicateNibOwner = useMemo(() => {
    const clean = nibNpwp.trim();
    if (!clean) return null;
    return (
      tenants.find(
        (t) =>
          t.id !== item?.id &&
          (t.nib_npwp ?? "").trim().toLowerCase() === clean.toLowerCase()
      ) ?? null
    );
  }, [nibNpwp, tenants, item?.id]);

  const lockedBisnisCode = useMemo(() => {
    if (!item) return "-";
    return getTenantDivisionCode(item.id, "BISNIS", [item]) || "-";
  }, [item]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const trimmed = legalName.trim();
    if (!trimmed) {
      setFormError("Nama badan usaha wajib diisi.");
      return;
    }

    if (duplicateNibOwner) {
      setFormError(
        `NIB / NPWP sudah terdaftar pada ${duplicateNibOwner.sier_tenant_code} (${duplicateNibOwner.legal_name}).`
      );
      return;
    }

    const finalName = kamusCheck.warning ? kamusCheck.suggested : trimmed;
    if (!/^PT\s+/i.test(finalName)) {
      setFormError(
        'Pelanggaran Kamus Data: Nama perusahaan wajib diawali badan usaha "PT ".'
      );
      return;
    }
    if (/\b(Cabang|Branch|Unit|Pusat)\b/i.test(finalName)) {
      setFormError(
        'Pelanggaran Kamus Data: Imbuhan bebas seperti "Cabang" tidak diperbolehkan pada Nama Induk.'
      );
      return;
    }

    setSaving(true);
    try {
      if (mode === "create") {
        await onCreate({
          legal_name: finalName,
          nib_npwp: nibNpwp.trim() || null,
          industry_sector: sector.trim() || "Industri Kawasan SIER",
          status,
          local_code_bisnis: localCode.trim() || defaultLocalCode,
          ...(selectedLocationId
            ? {
                location_ids: [selectedLocationId],
                ...(contractNumber.trim()
                  ? { contract_number: contractNumber.trim() }
                  : {}),
              }
            : {}),
        });
      } else if (item) {
        await onUpdate(item.id, {
          legal_name: finalName,
          nib_npwp: nibNpwp.trim() || null,
          industry_sector: sector.trim() || item.industry_sector,
          status,
        });
      }
      onClose();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Gagal menyimpan Master Tenant."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 p-4">
      <form
        onSubmit={handleSave}
        className="bg-white rounded-lg border border-[#CBD5E1] w-[95vw] max-w-[560px] max-h-[90vh] overflow-y-auto"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#E2E8F0] flex items-start justify-between gap-3">
          <div>
            <h3 className="text-[16px] font-bold text-[#0F172A]">
              {mode === "create"
                ? "Tambah Entitas Master Tenant Baru"
                : `Perbarui Data Bisnis & Kontrak — ${item?.legal_name ?? ""}`}
            </h3>
            <p className="text-[12px] text-[#64748B] mt-0.5">
              {mode === "create"
                ? "Penerbitan ID Induk Tunggal otomatis dengan validasi Kamus Data real-time."
                : "Pembaruan informasi legal badan usaha dan status oleh Divisi Bisnis."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal"
            className="rounded p-1 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[12px]">
            {mode === "create" ? (
              <span className="text-[#334155]">
                ID Induk Tunggal Otomatis:{" "}
                <strong className="font-mono text-[#1E40AF]">
                  {previewAutoSierCode}
                </strong>
              </span>
            ) : (
              <span className="font-mono text-[#334155]">
                ID Induk:{" "}
                <strong className="text-[#0F172A]">
                  {item?.sier_tenant_code}
                </strong>{" "}
                &bull; Kode Lokal: <strong>{lockedBisnisCode}</strong>{" "}
                (Terkunci)
              </span>
            )}
            <span className="rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#1E40AF]">
              Pemilik Data: Divisi Bisnis
            </span>
          </div>

          {formError && (
            <div className="rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-[12px] font-medium text-[#B91C1C]">
              {formError}
            </div>
          )}

          {/* Legal Name */}
          <div>
            <label className="block text-[12px] font-semibold text-[#0F172A] mb-1.5">
              {mode === "create"
                ? "Nama Badan Usaha"
                : "Nama Badan Usaha Baku"}
            </label>
            <input
              type="text"
              required
              value={legalName}
              onChange={(e) => setLegalName(e.target.value)}
              placeholder="PT Contoh Sejahtera"
              className={`w-full rounded-md border bg-white px-3.5 py-2 text-[13px] text-[#0F172A] focus:outline-none ${
                kamusCheck.warning
                  ? "border-[#D97706] focus:border-[#B45309]"
                  : "border-[#E2E8F0] focus:border-[#0F3D68]"
              }`}
            />
            {kamusCheck.warning ? (
              <div className="mt-2 rounded-md border border-[#FDE68A] bg-[#FFFBEB] px-3 py-2 text-[12px] text-[#B45309] flex flex-wrap items-center justify-between gap-2">
                <span>{kamusCheck.warning}</span>
                {kamusCheck.suggested && (
                  <button
                    type="button"
                    onClick={() => setLegalName(kamusCheck.suggested)}
                    className="font-semibold text-[#0F3D68] hover:underline shrink-0"
                  >
                    Terapkan Saran
                  </button>
                )}
              </div>
            ) : (
              legalName.trim().length > 2 && (
                <p className="mt-1.5 text-[12px] font-medium text-[#15803D]">
                  Sesuai format baku Kamus Data
                </p>
              )
            )}
          </div>

          {/* NIB / NPWP */}
          <div>
            <label className="block text-[12px] font-semibold text-[#0F172A] mb-1.5">
              Nomor Induk Berusaha (NIB / NPWP)
            </label>
            <input
              type="text"
              value={nibNpwp}
              onChange={(e) => setNibNpwp(e.target.value)}
              placeholder="04.567.890.1-333.000"
              className={`w-full rounded-md border bg-white px-3.5 py-2 font-mono text-[13px] text-[#0F172A] focus:outline-none ${
                duplicateNibOwner
                  ? "border-[#DC2626] focus:border-[#B91C1C]"
                  : nibNpwp.trim()
                    ? "border-[#16A34A] focus:border-[#15803D]"
                    : "border-[#E2E8F0] focus:border-[#0F3D68]"
              }`}
            />
            {duplicateNibOwner ? (
              <p className="mt-1.5 text-[12px] font-medium text-[#B91C1C]">
                Duplikasi terdeteksi pada {duplicateNibOwner.sier_tenant_code} (
                {duplicateNibOwner.legal_name}).
              </p>
            ) : (
              nibNpwp.trim() && (
                <p className="mt-1.5 text-[12px] font-medium text-[#15803D]">
                  NIB unik terverifikasi (0 duplikasi di database pusat).
                </p>
              )
            )}
          </div>

          {/* Create mode: Kode Lokal, Alokasi Kavling Baku, Contract Number */}
          {mode === "create" && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[12px] font-semibold text-[#0F172A] mb-1.5">
                    Kode Lokal Divisi Bisnis
                  </label>
                  <input
                    type="text"
                    required
                    value={localCode}
                    onChange={(e) => setLocalCode(e.target.value)}
                    className="w-full rounded-md border border-[#E2E8F0] bg-white px-3.5 py-2 font-mono text-[13px] text-[#0F172A] focus:border-[#0F3D68] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[12px] font-semibold text-[#0F172A] mb-1.5">
                    Alokasi Kavling Baku
                  </label>
                  <select
                    value={selectedLocationId}
                    onChange={(e) => setSelectedLocationId(e.target.value)}
                    className="w-full rounded-md border border-[#E2E8F0] bg-white px-3 py-2 text-[13px] text-[#0F172A] focus:border-[#0F3D68] focus:outline-none"
                  >
                    <option value="">Belum Dialokasikan</option>
                    {locations.map((loc) => {
                      const activeOccs = getActiveLocationOccupancies(loc);
                      return (
                        <option key={loc.id} value={loc.id}>
                          {loc.sier_kavling_code} (
                          {isLocationZoneUnset(loc.zone_block)
                            ? "Zona belum diisi"
                            : loc.zone_block}{" "}
                          &mdash;{" "}
                          {activeOccs.length > 0
                            ? `Terisi ${activeOccs.length} Tenant`
                            : "Kosong/Tersedia"}
                          )
                        </option>
                      );
                    })}
                  </select>
                </div>
              </div>

              {selectedLocationId && (
                <div className="space-y-2">
                  <div>
                    <label className="block text-[12px] font-semibold text-[#0F172A] mb-1.5">
                      Nomor Perjanjian / Kontrak (Opsional)
                    </label>
                    <input
                      type="text"
                      value={contractNumber}
                      onChange={(e) => setContractNumber(e.target.value)}
                      placeholder={`KTR-${new Date().getFullYear()}-001`}
                      className="w-full rounded-md border border-[#E2E8F0] bg-white px-3.5 py-2 font-mono text-[13px] text-[#0F172A] focus:border-[#0F3D68] focus:outline-none"
                    />
                  </div>

                  {selectedLocationActiveOccupancies.length > 0 && (
                    <div className="rounded-md border border-[#FDE68A] bg-[#FFFBEB] px-3 py-2 text-[12px] text-[#B45309]">
                      Kavling{" "}
                      <strong>{selectedLocation?.sier_kavling_code}</strong>{" "}
                      saat ini ditempati oleh{" "}
                      <strong>
                        {selectedLocationActiveOccupancies
                          .map((o) => o.tenant?.legal_name ?? o.tenantId)
                          .join(", ")}
                      </strong>
                      . Klaim kavling ini akan otomatis masuk ke antrean{" "}
                      <strong>Validation Gate (MULTI_TENANT_KAVLING)</strong>{" "}
                      untuk verifikasi perjanjian oleh Divisi Aset.
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {/* Sector & Status */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[12px] font-semibold text-[#0F172A] mb-1.5">
                Sektor Industri
              </label>
              <input
                type="text"
                required
                value={sector}
                onChange={(e) => setSector(e.target.value)}
                placeholder="Manufaktur Kemasan & Logistik"
                className="w-full rounded-md border border-[#E2E8F0] bg-white px-3.5 py-2 text-[13px] text-[#0F172A] focus:border-[#0F3D68] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[12px] font-semibold text-[#0F172A] mb-1.5">
                Status Kontrak / Tenant
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as TenantStatus)}
                className="w-full rounded-md border border-[#E2E8F0] bg-white px-3 py-2 text-[13px] text-[#0F172A] focus:border-[#0F3D68] focus:outline-none"
              >
                <option value="ACTIVE">Aktif (ACTIVE)</option>
                <option value="INACTIVE">Non-Aktif (INACTIVE)</option>
              </select>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-[#F8FAFC] border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
          <p className="text-[11px] text-[#64748B]">
            {mode === "create"
              ? `Tercatat otomatis di Audit Log atas nama ${actorName}.`
              : `Perubahan nilai lama → baru dicatat permanen di Audit Log atas nama ${actorName}.`}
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
              disabled={saving || Boolean(duplicateNibOwner)}
              className="rounded-md bg-[#0F3D68] hover:bg-[#0B2E52] text-white px-4 py-2 text-[13px] font-semibold disabled:opacity-50"
            >
              {saving
                ? "Menyimpan..."
                : mode === "create"
                  ? "Simpan & Terbitkan ID Induk"
                  : "Simpan Perubahan Bisnis"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
