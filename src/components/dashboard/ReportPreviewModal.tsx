"use client";

import React, { useEffect } from "react";
import { X } from "lucide-react";

interface ReportPreviewModalProps {
  period: string;
  reportFormat: "pdf" | "xlsx";
  onReportFormatChange: (format: "pdf" | "xlsx") => void;
  includeSummary: boolean;
  onIncludeSummaryChange: (value: boolean) => void;
  includeCompliance: boolean;
  onIncludeComplianceChange: (value: boolean) => void;
  includeTenants: boolean;
  onIncludeTenantsChange: (value: boolean) => void;
  tenantsCount: number;
  locationsCount: number;
  utilitiesCount: number;
  onClose: () => void;
  onConfirm: () => void;
}

export function ReportPreviewModal({
  period,
  reportFormat,
  onReportFormatChange,
  includeSummary,
  onIncludeSummaryChange,
  includeCompliance,
  onIncludeComplianceChange,
  includeTenants,
  onIncludeTenantsChange,
  tenantsCount,
  locationsCount,
  utilitiesCount,
  onClose,
  onConfirm,
}: ReportPreviewModalProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 p-4">
      <div className="bg-white rounded-lg border border-[#CBD5E1] w-[95vw] max-w-[600px] max-h-[90vh] overflow-y-auto">
        <div className="px-6 py-4 border-b border-[#E2E8F0] flex items-start justify-between gap-3">
          <div>
            <h3 className="text-[16px] font-bold text-[#0F172A]">
              Pratinjau Rekap Laporan Konsolidasi
            </h3>
            <p className="text-[12px] text-[#64748B] mt-0.5">
              Periode {period} &bull; Pilih format dan cakupan dokumen eksekutif
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal pratinjau rekap"
            className="rounded p-1 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6 space-y-5 text-[13px]">
          <div>
            <p className="text-[12px] font-semibold text-[#0F172A] mb-2">
              Format Berkas Ekspor
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => onReportFormatChange("pdf")}
                className={`rounded-md border p-4 text-left transition-colors ${
                  reportFormat === "pdf"
                    ? "border-[#0F3D68] bg-[#EFF6FF]"
                    : "border-[#E2E8F0] bg-white hover:bg-[#F8FAFC]"
                }`}
              >
                <p className="font-bold text-[#0F172A]">
                  Laporan Eksekutif (PDF)
                </p>
                <p className="mt-1 text-[12px] text-[#64748B] leading-relaxed">
                  Siap cetak untuk rapat manajemen &amp; sekretariat
                </p>
              </button>
              <button
                type="button"
                onClick={() => onReportFormatChange("xlsx")}
                className={`rounded-md border p-4 text-left transition-colors ${
                  reportFormat === "xlsx"
                    ? "border-[#15803D] bg-[#F0FDF4]"
                    : "border-[#E2E8F0] bg-white hover:bg-[#F8FAFC]"
                }`}
              >
                <p className="font-bold text-[#0F172A]">
                  Workbook Multi-Sheet (.xlsx)
                </p>
                <p className="mt-1 text-[12px] text-[#64748B] leading-relaxed">
                  4 sheet terstruktur (Tenant, Kavling, Utilitas, KPI)
                </p>
              </button>
            </div>
          </div>

          {reportFormat === "pdf" && (
            <div>
              <p className="text-[12px] font-semibold text-[#0F172A] mb-2">
                Cakupan Isi Dokumen PDF
              </p>
              <div className="space-y-2">
                <label className="flex items-center gap-3 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeSummary}
                    onChange={(e) => onIncludeSummaryChange(e.target.checked)}
                    className="rounded border-[#CBD5E1] text-[#0F3D68]"
                  />
                  <span className="font-medium text-[#0F172A]">
                    Ringkasan Eksekutif &amp; Okupansi Kavling (K-01 s.d. K-99)
                  </span>
                </label>
                <label className="flex items-center gap-3 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeCompliance}
                    onChange={(e) =>
                      onIncludeComplianceChange(e.target.checked)
                    }
                    className="rounded border-[#CBD5E1] text-[#0F3D68]"
                  />
                  <span className="font-medium text-[#0F172A]">
                    Skor Kepatuhan Standar Data per Divisi (Target 80%)
                  </span>
                </label>
                <label className="flex items-center gap-3 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeTenants}
                    onChange={(e) => onIncludeTenantsChange(e.target.checked)}
                    className="rounded border-[#CBD5E1] text-[#0F3D68]"
                  />
                  <span className="font-medium text-[#0F172A]">
                    Direktori Master Tenant &amp; Mapping Kode Lokal (
                    {tenantsCount} Entitas)
                  </span>
                </label>
              </div>
            </div>
          )}

          <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#334155]">
            <span className="tabular-nums">
              Tenant: <strong className="text-[#0F172A]">{tenantsCount}</strong>{" "}
              &bull; Kavling:{" "}
              <strong className="text-[#0F172A]">{locationsCount}</strong>{" "}
              &bull; Utilitas:{" "}
              <strong className="text-[#0F172A]">{utilitiesCount}</strong>
            </span>
            <span className="font-semibold text-[#15803D]">
              Keuangan &amp; SDM Terisolasi
            </span>
          </div>
        </div>

        <div className="px-6 py-4 bg-[#F8FAFC] border-t border-[#E2E8F0] flex justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] px-4 py-2 text-[13px] font-semibold text-[#334155]"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="rounded-md bg-[#0F3D68] hover:bg-[#0B2E52] text-white px-4 py-2 text-[13px] font-semibold"
          >
            Unduh {reportFormat === "pdf" ? "Laporan PDF" : "Excel (.xlsx)"}
          </button>
        </div>
      </div>
    </div>
  );
}
