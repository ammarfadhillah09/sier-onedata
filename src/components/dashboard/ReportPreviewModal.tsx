"use client";

import React from "react";
import { Download, FileSpreadsheet, FileText, X } from "lucide-react";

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
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="bg-white rounded-2xl border border-slate-200 w-[95vw] max-w-2xl max-h-[90vh] overflow-y-auto shadow-xl">
        <div className="px-6 py-5 border-b border-slate-200 flex items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-[#083B70]">
              Rekap Laporan Konsolidasi SIER-OneData
            </h3>
            <p className="text-sm text-slate-600 mt-0.5">
              Periode {period} &bull; Pilih format dan cakupan laporan
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:text-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 text-sm">
          <div>
            <p className="font-semibold text-slate-800 mb-2.5">
              Format Berkas Ekspor
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <button
                type="button"
                onClick={() => onReportFormatChange("pdf")}
                className={`rounded-xl border p-4 text-left transition-colors ${
                  reportFormat === "pdf"
                    ? "border-[#0B4A82] bg-blue-50/70"
                    : "border-slate-200 hover:bg-slate-50"
                }`}
              >
                <FileText className="h-4 w-4 text-[#0B4A82]" />
                <p className="mt-2 font-bold text-slate-900">
                  Laporan Eksekutif (PDF)
                </p>
                <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                  Siap cetak untuk rapat manajemen &amp; sekretariat
                </p>
              </button>
              <button
                type="button"
                onClick={() => onReportFormatChange("xlsx")}
                className={`rounded-xl border p-4 text-left transition-colors ${
                  reportFormat === "xlsx"
                    ? "border-emerald-600 bg-emerald-50/70"
                    : "border-slate-200 hover:bg-slate-50"
                }`}
              >
                <FileSpreadsheet className="h-4 w-4 text-emerald-700" />
                <p className="mt-2 font-bold text-slate-900">
                  Workbook Multi-Sheet (.xlsx)
                </p>
                <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                  4 sheet terstruktur (Tenant, Kavling, Utilitas, KPI)
                </p>
              </button>
            </div>
          </div>

          {reportFormat === "pdf" && (
            <div>
              <p className="font-semibold text-slate-800 mb-2.5">
                Cakupan Isi Dokumen PDF
              </p>
              <div className="space-y-2.5">
                <label className="flex items-center gap-3 rounded-xl border border-slate-200 px-4 py-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeSummary}
                    onChange={(e) => onIncludeSummaryChange(e.target.checked)}
                    className="rounded border-slate-300 text-[#0B4A82]"
                  />
                  <span className="font-medium text-slate-800">
                    Ringkasan Eksekutif &amp; Okupansi Kavling (K-01 s.d. K-12)
                  </span>
                </label>
                <label className="flex items-center gap-3 rounded-xl border border-slate-200 px-4 py-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeCompliance}
                    onChange={(e) =>
                      onIncludeComplianceChange(e.target.checked)
                    }
                    className="rounded border-slate-300 text-[#0B4A82]"
                  />
                  <span className="font-medium text-slate-800">
                    Skor Kepatuhan Standar Data per Divisi (Target 80%)
                  </span>
                </label>
                <label className="flex items-center gap-3 rounded-xl border border-slate-200 px-4 py-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeTenants}
                    onChange={(e) => onIncludeTenantsChange(e.target.checked)}
                    className="rounded border-slate-300 text-[#0B4A82]"
                  />
                  <span className="font-medium text-slate-800">
                    Direktori Master Tenant &amp; Mapping Kode Lokal (
                    {tenantsCount} Entitas)
                  </span>
                </label>
              </div>
            </div>
          )}

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 flex items-center justify-between text-xs text-slate-700">
            <span>
              Tenant: <strong className="text-slate-900">{tenantsCount}</strong>{" "}
              &bull; Kavling:{" "}
              <strong className="text-slate-900">{locationsCount}</strong>{" "}
              &bull; Utilitas:{" "}
              <strong className="text-slate-900">{utilitiesCount}</strong>
            </span>
            <span className="font-semibold text-emerald-700">
              Keuangan &amp; SDM Terisolasi
            </span>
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
            type="button"
            onClick={onConfirm}
            className="inline-flex items-center gap-2 rounded-xl bg-[#0B4A82] hover:bg-[#083B70] text-white px-4 py-2.5 text-sm font-semibold"
          >
            <Download className="h-4 w-4" />
            <span>Unduh {reportFormat === "pdf" ? "PDF" : "Excel (.xlsx)"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
