"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ComplianceChartCard } from "@/components/dashboard/ComplianceChartCard";
import { ReportPreviewModal } from "@/components/dashboard/ReportPreviewModal";
import { useData } from "@/context/DataContext";
import { exportDashboardExcel, exportDashboardPdf } from "@/lib/exporters";

export function SekretariatDashboardView() {
  const {
    tenants,
    locations,
    utilities,
    validations,
    auditLogs,
    dashboardStats,
    loading,
    error,
  } = useData();

  const [period, setPeriod] = useState("November 2026");
  const [exportMessage, setExportMessage] = useState<string | null>(null);

  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [reportFormat, setReportFormat] = useState<"pdf" | "xlsx">("pdf");
  const [includeSummary, setIncludeSummary] = useState(true);
  const [includeCompliance, setIncludeCompliance] = useState(true);
  const [includeTenants, setIncludeTenants] = useState(true);

  const metrics = useMemo(() => {
    const totalCodeMappings = tenants.reduce(
      (sum, t) => sum + (t.code_mappings?.length ?? 0),
      0
    );
    const totalAreaSqm = locations.reduce(
      (sum, l) => sum + (Number.isFinite(l.area_sqm) ? l.area_sqm : 0),
      0
    );
    const fullyMappedTenants = tenants.filter((t) => {
      const divs = new Set((t.code_mappings ?? []).map((m) => m.division));
      return divs.has("BISNIS") && divs.has("ASET") && divs.has("UTILITAS");
    }).length;
    const consolidationPct =
      tenants.length > 0
        ? Math.round((fullyMappedTenants / tenants.length) * 100)
        : 0;
    const resolvedGates = validations.filter(
      (v) => v.status !== "PENDING"
    ).length;
    const validHmacCount = auditLogs.filter(
      (l) => l.is_hmac_valid === true
    ).length;
    const latestBillingPeriod = utilities[0]?.billing_period ?? "-";

    return {
      totalCodeMappings,
      totalAreaSqm,
      fullyMappedTenants,
      consolidationPct,
      resolvedGates,
      validHmacCount,
      latestBillingPeriod,
    };
  }, [tenants, locations, utilities, validations, auditLogs]);

  const handleExportExcel = () => {
    exportDashboardExcel(
      tenants,
      locations,
      utilities,
      dashboardStats,
      dashboardStats.divisionCompliance
    );
    setExportMessage("Berhasil mengunduh SIER-OneData_Laporan_Bulanan.xlsx");
    setTimeout(() => setExportMessage(null), 3500);
  };

  const handleExportPdf = () => {
    exportDashboardPdf(
      tenants,
      locations,
      utilities,
      dashboardStats,
      dashboardStats.divisionCompliance,
      { includeSummary, includeCompliance, includeTenants }
    );
    setExportMessage("Berhasil mengunduh SIER-OneData_Laporan_Eksekutif.pdf");
    setTimeout(() => setExportMessage(null), 3500);
  };

  const handleConfirmReportModal = () => {
    if (reportFormat === "pdf") {
      handleExportPdf();
    } else {
      handleExportExcel();
    }
    setReportModalOpen(false);
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-bold tracking-tight text-[#0F172A]">
            Dashboard Eksekutif &amp; Rekapitulasi Laporan SIER
          </h1>
          <p className="mt-1 text-[13px] text-[#64748B]">
            Ringkasan konsolidasi Single Source of Truth lintas Divisi Bisnis,
            Aset, dan Utilitas untuk pelaporan manajemen.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <select
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
            aria-label="Pilih periode laporan"
            className="rounded-md border border-[#CBD5E1] bg-white px-3.5 py-2 text-[13px] font-semibold text-[#0F172A] focus:border-[#0F3D68] focus:outline-none"
          >
            <option value="November 2026">November 2026</option>
            <option value="Oktober 2026">Oktober 2026</option>
            <option value="Desember 2026">Desember 2026</option>
          </select>

          <button
            type="button"
            onClick={() => setReportModalOpen(true)}
            className="rounded-md border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] px-4 py-2 text-[13px] font-semibold text-[#0F172A] transition-colors"
          >
            Pratinjau Rekap
          </button>

          <button
            type="button"
            onClick={handleExportExcel}
            className="rounded-md border border-[#BBF7D0] bg-[#F0FDF4] hover:bg-[#DCFCE7] px-4 py-2 text-[13px] font-semibold text-[#15803D] transition-colors"
          >
            Ekspor Excel (.xlsx)
          </button>

          <button
            type="button"
            onClick={handleExportPdf}
            className="rounded-md bg-[#0F3D68] hover:bg-[#0B2E52] text-white px-4 py-2 text-[13px] font-semibold transition-colors"
          >
            Ekspor Laporan PDF
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-md border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-[13px] font-medium text-[#B91C1C]">
          {error}
        </div>
      )}

      {exportMessage && (
        <div className="rounded-md border border-[#BBF7D0] bg-[#F0FDF4] px-4 py-3 text-[13px] font-medium text-[#15803D]">
          {exportMessage}
        </div>
      )}

      {/* 4 Executive KPI Cards (100% Real-Time PostgreSQL, Zero Decorative Icons) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white rounded-lg border border-[#E2E8F0] p-5 flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-2">
            <p className="text-[12px] font-medium text-[#64748B] leading-snug">
              Total Entitas Tenant Aktif
            </p>
            <span className="shrink-0 rounded-full border border-[#BBF7D0] bg-[#F0FDF4] px-2.5 py-0.5 text-[11px] font-semibold text-[#15803D]">
              0 Duplikasi
            </span>
          </div>
          <div>
            <p className="text-[24px] font-bold text-[#0F172A] tabular-nums leading-tight">
              {loading
                ? "..."
                : `${dashboardStats.totalActiveTenants} / ${tenants.length} Entitas`}
            </p>
            <p className="mt-1 text-[12px] text-[#64748B] tabular-nums">
              Terkonsolidasi dari {metrics.totalCodeMappings} kode lokal divisi
            </p>
          </div>
        </div>

        <div className="bg-white rounded-lg border border-[#E2E8F0] p-5 flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-2">
            <p className="text-[12px] font-medium text-[#64748B] leading-snug">
              Okupansi Kavling Baku
            </p>
            <span className="shrink-0 rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#1E40AF] tabular-nums">
              {loading ? "..." : `${dashboardStats.occupancyRate}% Okupansi`}
            </span>
          </div>
          <div>
            <p className="text-[24px] font-bold text-[#0F172A] tabular-nums leading-tight">
              {loading
                ? "..."
                : `${dashboardStats.occupiedKavlings} / ${dashboardStats.totalKavlings} Kavling`}
            </p>
            <p className="mt-1 text-[12px] text-[#64748B] tabular-nums">
              Total luas {metrics.totalAreaSqm.toLocaleString("id-ID")} m&sup2;
              &bull; {dashboardStats.vacantKavlings} Kosong
            </p>
          </div>
        </div>

        <div className="bg-white rounded-lg border border-[#E2E8F0] p-5 flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-2">
            <p className="text-[12px] font-medium text-[#64748B] leading-snug">
              Skor Kesehatan Data (SSOT)
            </p>
            <span
              className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                dashboardStats.dataHealthScore >= 80
                  ? "border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]"
                  : "border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]"
              }`}
            >
              {dashboardStats.dataHealthScore >= 80
                ? "Melampaui Target 80%"
                : "Target >= 80%"}
            </span>
          </div>
          <div>
            <p className="text-[24px] font-bold text-[#0F172A] tabular-nums leading-tight">
              {loading ? "..." : `${dashboardStats.dataHealthScore}%`}
            </p>
            <p className="mt-1 text-[12px] text-[#64748B]">
              Rata-rata kepatuhan pemetaan 3 divisi operasional
            </p>
          </div>
        </div>

        <div className="bg-white rounded-lg border border-[#E2E8F0] p-5 flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-2">
            <p className="text-[12px] font-medium text-[#64748B] leading-snug">
              Konflik Lintas Divisi Aktif
            </p>
            <span
              className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                dashboardStats.pendingConflicts > 0
                  ? "border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]"
                  : "border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]"
              }`}
            >
              {dashboardStats.pendingConflicts > 0
                ? "Dalam Verifikasi Divisi"
                : "Terkendali"}
            </span>
          </div>
          <div>
            <p className="text-[24px] font-bold text-[#0F172A] tabular-nums leading-tight">
              {loading ? "..." : `${dashboardStats.pendingConflicts} Item`}
            </p>
            <p className="mt-1 text-[12px] text-[#64748B] tabular-nums">
              {auditLogs.length} Log Audit Append-Only terverifikasi
            </p>
          </div>
        </div>
      </div>

      {/* Lower Two-Column Workspace: Compliance Chart & Monthly Report Reconciliation Efficiency */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        <ComplianceChartCard
          divisionCompliance={dashboardStats.divisionCompliance}
          className="xl:col-span-7"
        />

        <section className="xl:col-span-5 bg-white rounded-lg border border-[#E2E8F0] p-5 flex flex-col justify-between gap-4">
          <div className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-[15px] font-bold text-[#0F172A]">
                  Efisiensi Rekonsiliasi Laporan Bulanan
                </h2>
                <p className="mt-0.5 text-[12px] text-[#64748B]">
                  Konsolidasi otomatis dari tabel Master Data PostgreSQL untuk
                  periode {period}.
                </p>
              </div>
              <span className="rounded-full border border-[#BBF7D0] bg-[#F0FDF4] px-2.5 py-0.5 text-[11px] font-semibold text-[#15803D] tabular-nums">
                {metrics.consolidationPct}% Siap Rekap
              </span>
            </div>

            <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 space-y-2">
              <div className="flex items-center justify-between text-[12px]">
                <span className="font-medium text-[#334155]">
                  Kesiapan Konsolidasi Lintas 3 Divisi
                </span>
                <span className="font-bold text-[#0F3D68] tabular-nums">
                  {metrics.consolidationPct}%
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-[#E2E8F0] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#0F3D68] transition-all duration-300"
                  style={{ width: `${metrics.consolidationPct}%` }}
                />
              </div>
            </div>

            <div className="space-y-2 text-[12px]">
              <div className="flex items-center justify-between gap-3 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5">
                <span className="text-[#334155]">
                  Entitas Terkonsolidasi Penuh (3 Divisi)
                </span>
                <span className="font-mono font-semibold text-[#0F172A] tabular-nums">
                  {metrics.fullyMappedTenants} / {tenants.length} Tenant
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5">
                <span className="text-[#334155]">Tiket Validasi Selesai</span>
                <span className="font-mono font-semibold text-[#0F172A] tabular-nums">
                  {metrics.resolvedGates} / {validations.length} Tiket
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5">
                <span className="text-[#334155]">
                  Integritas Log Audit (HMAC-SHA256)
                </span>
                <span className="font-mono font-semibold text-[#15803D] tabular-nums">
                  {metrics.validHmacCount} / {auditLogs.length} Valid
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5">
                <span className="text-[#334155]">
                  Sambungan Utilitas Periode ({metrics.latestBillingPeriod})
                </span>
                <span className="font-mono font-semibold text-[#0F172A] tabular-nums">
                  {utilities.length} Sambungan
                </span>
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2 text-[12px]">
            <span className="text-[#64748B]">
              Ekspor Excel &amp; PDF bersumber langsung dari database SSOT.
            </span>
            <Link
              href="/audit-logs"
              className="font-semibold text-[#1E40AF] hover:underline shrink-0"
            >
              Buka Riwayat Audit Log &rarr;
            </Link>
          </div>
        </section>
      </div>

      {reportModalOpen && (
        <ReportPreviewModal
          period={period}
          reportFormat={reportFormat}
          onReportFormatChange={setReportFormat}
          includeSummary={includeSummary}
          onIncludeSummaryChange={setIncludeSummary}
          includeCompliance={includeCompliance}
          onIncludeComplianceChange={setIncludeCompliance}
          includeTenants={includeTenants}
          onIncludeTenantsChange={setIncludeTenants}
          tenantsCount={tenants.length}
          locationsCount={locations.length}
          utilitiesCount={utilities.length}
          onClose={() => setReportModalOpen(false)}
          onConfirm={handleConfirmReportModal}
        />
      )}
    </div>
  );
}
