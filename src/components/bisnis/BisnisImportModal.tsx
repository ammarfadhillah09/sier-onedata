"use client";

import React, { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { getRoleLabel } from "@/lib/rbac";
import {
  generateTemplateWorkbook,
  parseExcelFile,
  validateStagingRows,
} from "@/lib/validationEngine";
import type { Role, TenantDTO } from "@/types/api";
import type { KamusDataRule, ValidatedStagingRow } from "@/types/frontend";

interface BisnisImportModalProps {
  actorName: string;
  role?: Role;
  tenants: TenantDTO[];
  kamusRules: KamusDataRule[];
  onClose: () => void;
  onValidated: (result: {
    rows: ValidatedStagingRow[];
    fileName: string;
    sheetName: string;
    blockedColumns: string[];
  }) => void;
}

const TARGET_LABEL_BY_ROLE: Record<Role, string> = {
  BISNIS: "Target: master_tenant (T-xx)",
  ASET: "Target: master_lokasi (AST-xx)",
  UTILITAS: "Target: master_utilitas (UT-xx)",
  IT_ADMIN: "Target: master_data",
  SEKRETARIAT: "Target: master_data",
};

export function BisnisImportModal({
  actorName,
  role = "BISNIS",
  tenants,
  kamusRules,
  onClose,
  onValidated,
}: BisnisImportModalProps) {
  const divisionLabel = getRoleLabel(role);
  const targetLabel = TARGET_LABEL_BY_ROLE[role] ?? "Target: master_data";
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [previewCount, setPreviewCount] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const handleDownloadTemplate = () => {
    const buffer = generateTemplateWorkbook();
    const blob = new Blob([buffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "Template_SIER04_Data_divisi.xlsx";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError(null);
    setPendingFile(file);
    try {
      const buffer = await file.arrayBuffer();
      const parsed = parseExcelFile(buffer);
      setPreviewCount(parsed.rows.length);
    } catch (err) {
      setPreviewCount(null);
      setError(
        err instanceof Error
          ? err.message
          : "Gagal membaca berkas Excel. Pastikan format .xlsx valid."
      );
    }
  };

  const handleProcess = async () => {
    if (!pendingFile) return;
    setProcessing(true);
    setError(null);
    try {
      const buffer = await pendingFile.arrayBuffer();
      const parsed = parseExcelFile(buffer);
      const validated = validateStagingRows(parsed.rows, tenants, kamusRules);
      onValidated({
        rows: validated,
        fileName: pendingFile.name,
        sheetName: parsed.sheetName,
        blockedColumns: parsed.blockedColumns,
      });
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal memvalidasi berkas Excel. Pastikan format kolom baku sesuai."
      );
    } finally {
      setProcessing(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 p-4">
      <div className="bg-white rounded-lg border border-[#CBD5E1] w-[95vw] max-w-[540px] max-h-[90vh] overflow-y-auto">
        <div className="px-6 py-4 border-b border-[#E2E8F0] flex items-start justify-between gap-3">
          <div>
            <h3 className="text-[16px] font-bold text-[#0F172A]">
              Impor Data Excel ke Staging Validasi
            </h3>
            <p className="text-[12px] text-[#64748B] mt-0.5">
              Unggah berkas operasional divisi untuk diperiksa otomatis terhadap
              standar Kamus Data.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal impor Excel"
            className="rounded p-1 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6 space-y-4 text-[13px]">
          <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 space-y-1">
            <p className="text-[12px] text-[#334155]">
              Divisi Pengunggah:{" "}
              <strong className="text-[#0F172A]">
                {divisionLabel} ({actorName})
              </strong>
            </p>
            <span className="inline-block rounded border border-[#BFDBFE] bg-[#EFF6FF] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#1E40AF]">
              {targetLabel}
            </span>
          </div>

          <div className="rounded-md border border-[#E2E8F0] bg-white px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-semibold text-[#0F172A] text-[12px]">
                1. Pastikan Menggunakan Format Baku
              </p>
              <p className="text-[12px] text-[#64748B] mt-0.5">
                Gunakan sheet &ldquo;SIER04 Data divisi&rdquo; agar mesin
                parser dapat membaca kode lokal &amp; kavling.
              </p>
            </div>
            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="rounded-md border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] px-3 py-1.5 text-[12px] font-semibold text-[#0F3D68] shrink-0"
            >
              Unduh Template Baku (.xlsx)
            </button>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls"
            onChange={(e) => void handleFileChange(e)}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="w-full rounded-md border border-dashed border-[#94A3B8] hover:border-[#0F3D68] bg-[#F8FAFC] hover:bg-[#F1F5F9] px-6 py-7 text-center transition-colors"
          >
            <p className="text-[13px] font-semibold text-[#0F172A]">
              {pendingFile
                ? pendingFile.name
                : "Pilih file Excel (.xlsx / .xls) dari perangkat Anda"}
            </p>
            <p className="mt-1 text-[12px] text-[#64748B]">
              Maksimal ukuran file 10 MB &bull; Kolom Keuangan &amp; SDM akan
              otomatis diblokir sistem.
            </p>
          </button>

          {pendingFile && previewCount !== null && !error && (
            <div className="rounded-md border border-[#BBF7D0] bg-[#F0FDF4] px-4 py-2.5 text-[12px] text-[#15803D]">
              <p className="font-semibold">
                {pendingFile.name} ({previewCount} baris operasional terdeteksi)
              </p>
              <p className="mt-0.5">Siap diproses ke Gerbang Rekonsiliasi.</p>
            </div>
          )}

          {error && (
            <div className="rounded-md border border-[#FECACA] bg-[#FEF2F2] px-4 py-2.5 text-[12px] font-medium text-[#B91C1C]">
              {error}
            </div>
          )}
        </div>

        <div className="px-6 py-4 bg-[#F8FAFC] border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
          <p className="text-[11px] text-[#64748B]">
            Data akan masuk ke antrean Staging sebelum disimpan ke Master.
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
              type="button"
              disabled={!pendingFile || Boolean(error) || processing}
              onClick={() => void handleProcess()}
              className="rounded-md bg-[#0F3D68] hover:bg-[#0B2E52] text-white px-4 py-2 text-[13px] font-semibold disabled:opacity-45"
            >
              {processing ? "Memproses..." : "Proses & Jalankan Validasi"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
