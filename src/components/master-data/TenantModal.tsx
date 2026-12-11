"use client";

import React, { useMemo, useState } from "react";
import { AlertTriangle, X } from "lucide-react";
import type { TenantDTO, TenantStatus } from "@/types/api";

interface TenantModalProps {
  mode: "create" | "edit";
  item?: TenantDTO;
  tenantsCount: number;
  onClose: () => void;
  onCreate: (input: {
    legal_name: string;
    nib_npwp?: string | null;
    industry_sector: string;
    status?: TenantStatus;
    local_code_bisnis?: string;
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

export function TenantModal({
  mode,
  item,
  tenantsCount,
  onClose,
  onCreate,
  onUpdate,
}: TenantModalProps) {
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [tLegalName, setTLegalName] = useState(
    mode === "edit" && item ? item.legal_name : "PT "
  );
  const [tNibNpwp, setTNibNpwp] = useState(
    mode === "edit" && item ? (item.nib_npwp ?? "") : ""
  );
  const [tSector, setTSector] = useState(
    mode === "edit" && item ? item.industry_sector : "Manufaktur Industri"
  );
  const [tStatus, setTStatus] = useState<TenantStatus>(
    mode === "edit" && item ? item.status : "ACTIVE"
  );
  const [tLocalCode, setTLocalCode] = useState(
    `T-${String(tenantsCount + 1).padStart(2, "0")}`
  );

  const liveTenantValidationWarning = useMemo(() => {
    const trimmed = tLegalName.trim();
    if (!trimmed) return null;
    if (!/^PT\s+/i.test(trimmed)) {
      return 'Kamus Data: Awalan badan usaha "PT " belum tercantum di awal nama perusahaan.';
    }
    if (/\b(Cabang|Branch|Unit|Pusat)\b/i.test(trimmed)) {
      return 'Kamus Data: Imbuhan bebas ("Cabang", "Branch", "Unit") dilarang pada Nama Induk Baku.';
    }
    return null;
  }, [tLegalName]);

  const previewAutoSierCode = `SIER-TNT-${String(tenantsCount + 1).padStart(3, "0")}`;

  const handleSaveTenant = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const trimmed = tLegalName.trim();
    if (!/^PT\s+/i.test(trimmed)) {
      setFormError(
        'Pelanggaran Kamus Data: Nama perusahaan wajib diawali badan usaha "PT ".'
      );
      return;
    }
    if (/\b(Cabang|Branch|Unit|Pusat)\b/i.test(trimmed)) {
      setFormError(
        'Pelanggaran Kamus Data: Imbuhan bebas seperti "Cabang" tidak diperbolehkan pada Nama Induk.'
      );
      return;
    }

    setSaving(true);
    try {
      if (mode === "create") {
        await onCreate({
          legal_name: trimmed,
          nib_npwp: tNibNpwp.trim() || null,
          industry_sector: tSector,
          status: tStatus,
          local_code_bisnis: tLocalCode,
        });
      } else if (item) {
        await onUpdate(item.id, {
          legal_name: trimmed,
          nib_npwp: tNibNpwp.trim() || null,
          industry_sector: tSector,
          status: tStatus,
        });
      }
      onClose();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Gagal menyimpan tenant."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <form
        onSubmit={handleSaveTenant}
        className="bg-white rounded-2xl border border-slate-200 w-[95vw] max-w-2xl max-h-[90vh] overflow-y-auto shadow-xl"
      >
        <div className="px-6 py-5 border-b border-slate-200 flex items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-[#083B70]">
              {mode === "create"
                ? "Tambah Entitas Master Tenant Baru"
                : `Edit Tenant ${item?.sier_tenant_code}`}
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Pemilik Data: Divisi Bisnis &bull; Terikat Kamus Data Standar
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-500 hover:text-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {mode === "create" && (
            <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-3.5 flex items-center justify-between text-sm">
              <span className="text-slate-700 font-medium">
                ID Induk Tunggal Otomatis:
              </span>
              <span className="font-mono font-bold text-[#083B70]">
                {previewAutoSierCode}
              </span>
            </div>
          )}

          {formError && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-800 leading-relaxed">
              {formError}
            </div>
          )}

          <div>
            <label className="block text-sm font-semibold text-slate-800 mb-1.5">
              Nama Perusahaan Terstandar (Wajib awalan PT)
            </label>
            <input
              type="text"
              required
              value={tLegalName}
              onChange={(e) => setTLegalName(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#0B4A82] focus:outline-none"
            />
            {liveTenantValidationWarning && (
              <p className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-amber-800">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
                <span>{liveTenantValidationWarning}</span>
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                NIB / NPWP Perusahaan
              </label>
              <input
                type="text"
                value={tNibNpwp}
                onChange={(e) => setTNibNpwp(e.target.value)}
                placeholder="07.xxx.xxx.x-609.000"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-mono text-slate-900 focus:border-[#0B4A82] focus:outline-none"
              />
            </div>
            {mode === "create" ? (
              <div>
                <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                  Kode Lokal Bisnis (T-xx)
                </label>
                <input
                  type="text"
                  required
                  value={tLocalCode}
                  onChange={(e) => setTLocalCode(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-mono text-slate-900 focus:border-[#0B4A82] focus:outline-none"
                />
              </div>
            ) : (
              <div>
                <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                  Status Tenant
                </label>
                <select
                  value={tStatus}
                  onChange={(e) => setTStatus(e.target.value as TenantStatus)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#0B4A82] focus:outline-none"
                >
                  <option value="ACTIVE">ACTIVE</option>
                  <option value="INACTIVE">INACTIVE</option>
                </select>
              </div>
            )}
          </div>

          <div>
            <label className="block text-sm font-semibold text-slate-800 mb-1.5">
              Sektor Industri
            </label>
            <input
              type="text"
              required
              value={tSector}
              onChange={(e) => setTSector(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#0B4A82] focus:outline-none"
            />
          </div>
        </div>

        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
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
