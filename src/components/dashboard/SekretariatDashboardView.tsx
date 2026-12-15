"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ComplianceChartCard } from "@/components/dashboard/ComplianceChartCard";
import {
  DashboardKpiCard,
  DashboardKpiGrid,
} from "@/components/dashboard/DashboardKpiCard";
import { ReportPreviewModal } from "@/components/dashboard/ReportPreviewModal";
import { useData } from "@/context/DataContext";
import {
  formatReportPeriodLabel,
  getRecentReportPeriods,
} from "@/lib/excel-workbook";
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

  const periodOptions = useMemo(() => getRecentReportPeriods(), []);
  const [period, setPeriod] = useState<string>(() => formatReportPeriodLabel());
  const [exportMessage, setExportMessage] = useState<string | null>(null);

  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [reportFormat, setReportFormat] = useState<"pdf" | "xlsx">("pdf");
  const [includeSummary, setIncludeSummary] = useState(true);
  const [includeCompliance, setIncludeCompliance] = useState(true);
  const [includeTenants, setIncludeTenants] = useState(true);

  const activeTenants = useMemo(
    () => tenants.filter((t) => t.status === "ACTIVE"),
    [tenants]
  );
  const activeLocations = useMemo(
    () => locations.filter((l) => l.is_active !== false),
    [locations]
  );
  const activeUtilities = useMemo(
    () => utilities.filter((u) => u.is_active !== false),
    [utilities]
  );

  const metrics = useMemo(() => {
    const totalCodeMappings = activeTenants.reduce(
      (sum, t) => sum + (t.code_mappings?.length ?? 0),
      0
    );
    const totalAreaSqm = activeLocations.reduce(
      (sum, l) =>
        sum +
        (typeof l.area_sqm === "number" &&
        Number.isFinite(l.area_sqm) &&
        l.area_sqm > 0
          ? l.area_sqm
          : 0),
      0
    );
    const fullyMappedTenants = activeTenants.filter((t) => {
      const divs = new Set((t.code_mappings ?? []).map((m) => m.division));
      return divs.has("BISNIS") && divs.has("ASET") && divs.has("UTILITAS");
    }).length;
    const consolidationPct =
      activeTenants.length > 0
        ? Math.round((fullyMappedTenants / activeTenants.length) * 100)
        : 0;
    const resolvedGates = validations.filter(
      (v) => v.status !== "PENDING"
    ).length;
    const validHmacCount = auditLogs.filter(
      (l) => l.is_hmac_valid === true
    ).length;
    const latestBillingPeriod = activeUtilities[0]?.billing_period ?? "-";

    return {
      totalCodeMappings,
      totalAreaSqm,
      fullyMappedTenants,
      consolidationPct,
      resolvedGates,
      validHmacCount,
      latestBillingPeriod,
    };
  }, [activeTenants, activeLocations, activeUtilities, validations, auditLogs]);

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
      {
        includeSummary,
        includeCompliance,
        includeTenants,
        periodLabel: period,
      }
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
    <div className="space-y-6 min-w-0">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1">
          <h1 className="text-xl sm:text-[22px] font-bold tracking-tight text-[#0F172A] leading-snug">
            Dashboard Eksekutif &amp; Rekapitulasi Laporan SIER
          </h1>
          <p className="mt-1 text-[13px] text-[#64748B] leading-relaxed">
            Ringkasan konsolidasi Single Source of Truth lintas Divisi Bisnis,
            Aset, dan Utilitas untuk pelaporan manajemen.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:justify-end shrink-0 sm:max-w-[360px] xl:max-w-none">
          <select
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
            aria-label="Pilih periode laporan"
            className="whitespace-nowrap rounded-md border border-[#CBD5E1] bg-white px-3.5 py-2 text-[13px] font-semibold text-[#0F172A] focus:border-[#0F3D68] focus:outline-none"
          >
            {periodOptions.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setReportModalOpen(true)}
            className="whitespace-nowrap rounded-md border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] px-4 py-2 text-[13px] font-semibold text-[#0F172A] transition-colors"
          >
            Pratinjau Rekap
          </button>

          <button
            type="button"
            onClick={handleExportExcel}
            className="whitespace-nowrap rounded-md border border-[#BBF7D0] bg-[#F0FDF4] hover:bg-[#DCFCE7] px-4 py-2 text-[13px] font-semibold text-[#15803D] transition-colors"
          >
            Ekspor Excel (.xlsx)
          </button>

          <button
            type="button"
            onClick={handleExportPdf}
            className="whitespace-nowrap rounded-md bg-[#0F3D68] hover:bg-[#0B2E52] text-white px-4 py-2 text-[13px] font-semibold transition-colors"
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

      {/* 4 Executive KPI Cards (CSS Subgrid Aligned) */}
      <DashboardKpiGrid>
        <DashboardKpiCard
          title="Total Entitas Tenant Aktif"
          badge="0 Duplikasi"
          badgeTone="emerald"
          value={
            loading
              ? "..."
              : `${dashboardStats.totalActiveTenants} / ${activeTenants.length} Entitas`
          }
          footer={`Terkonsolidasi dari ${metrics.totalCodeMappings} kode lokal divisi`}
        />

        <DashboardKpiCard
          title="Okupansi Kavling Baku"
          badge={loading ? "..." : `${dashboardStats.occupancyRate}% Okupansi`}
          badgeTone="blue"
          value={
            loading
              ? "..."
              : `${dashboardStats.occupiedKavlings} / ${dashboardStats.totalKavlings} Kavling`
          }
          footer={
            <>
              Total luas {metrics.totalAreaSqm.toLocaleString("id-ID")} m&sup2;
              &bull; {dashboardStats.vacantKavlings} Kosong
            </>
          }
        />

        <DashboardKpiCard
          title="Skor Kesehatan Data (SSOT)"
          badge={
            dashboardStats.dataHealthScore >= 80
              ? "Melampaui Target 80%"
              : "Target >= 80%"
          }
          badgeTone={dashboardStats.dataHealthScore >= 80 ? "emerald" : "amber"}
          value={loading ? "..." : `${dashboardStats.dataHealthScore}%`}
          footer="Rata-rata kepatuhan pemetaan 3 divisi operasional"
        />

        <DashboardKpiCard
          title="Konflik Lintas Divisi Aktif"
          badge={
            dashboardStats.pendingConflicts > 0
              ? "Dalam Verifikasi Divisi"
              : "Terkendali"
          }
          badgeTone={dashboardStats.pendingConflicts > 0 ? "amber" : "emerald"}
          value={loading ? "..." : `${dashboardStats.pendingConflicts} Item`}
          footer={`${auditLogs.length} Log Audit Append-Only terverifikasi`}
        />
      </DashboardKpiGrid>

      {/* Lower Two-Column Workspace: Compliance Chart & Monthly Report Reconciliation */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <ComplianceChartCard
          divisionCompliance={dashboardStats.divisionCompliance}
          className="lg:col-span-7"
        />

        <section className="lg:col-span-5 min-w-0 bg-white rounded-xl border border-slate-200 p-5 flex flex-col justify-between gap-4">
          <div className="space-y-4 min-w-0">
            <div className="flex flex-wrap items-start justify-between gap-2 min-w-0">
              <div className="min-w-0 flex-1">
                <h2 className="text-[15px] font-bold text-[#0F172A]">
                  Efisiensi Rekonsiliasi Laporan Bulanan
                </h2>
                <p className="mt-0.5 text-[12px] text-[#64748B] leading-relaxed">
                  Konsolidasi otomatis dari tabel Master Data PostgreSQL untuk
                  periode {period}.
                </p>
              </div>
              <span className="shrink-0 whitespace-nowrap rounded-full border border-[#BBF7D0] bg-[#F0FDF4] px-2.5 py-0.5 text-[11px] font-semibold text-[#15803D] tabular-nums">
                {metrics.consolidationPct}% Siap Rekap
              </span>
            </div>

            <div className="rounded-lg border border-slate-200 bg-[#F8FAFC] p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2 text-[12px] min-w-0">
                <span className="min-w-0 truncate font-medium text-[#334155]">
                  Kesiapan Konsolidasi Lintas 3 Divisi
                </span>
                <span className="shrink-0 whitespace-nowrap font-bold text-[#0F3D68] tabular-nums">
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
              <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-[#F8FAFC] px-3.5 py-2.5 min-w-0">
                <span className="min-w-0 text-[#334155]">
                  Entitas Terkonsolidasi Penuh (3 Divisi)
                </span>
                <span className="shrink-0 whitespace-nowrap font-mono font-semibold text-[#0F172A] tabular-nums">
                  {metrics.fullyMappedTenants} / {activeTenants.length} Tenant
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-[#F8FAFC] px-3.5 py-2.5 min-w-0">
                <span className="min-w-0 text-[#334155]">
                  Tiket Validasi Selesai
                </span>
                <span className="shrink-0 whitespace-nowrap font-mono font-semibold text-[#0F172A] tabular-nums">
                  {metrics.resolvedGates} / {validations.length} Tiket
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-[#F8FAFC] px-3.5 py-2.5 min-w-0">
                <span className="min-w-0 text-[#334155]">
                  Integritas Log Audit (HMAC-SHA256)
                </span>
                <span className="shrink-0 whitespace-nowrap font-mono font-semibold text-[#15803D] tabular-nums">
                  {metrics.validHmacCount} / {auditLogs.length} Valid
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-[#F8FAFC] px-3.5 py-2.5 min-w-0">
                <span className="min-w-0 text-[#334155]">
                  Sambungan Utilitas Periode ({metrics.latestBillingPeriod})
                </span>
                <span className="shrink-0 whitespace-nowrap font-mono font-semibold text-[#0F172A] tabular-nums">
                  {activeUtilities.length} Sambungan
                </span>
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[12px] min-w-0">
            <span className="min-w-0 text-[#64748B]">
              Ekspor Excel &amp; PDF bersumber langsung dari database SSOT.
            </span>
            <Link
              href="/audit-logs"
              className="font-semibold text-[#1E40AF] hover:underline shrink-0 whitespace-nowrap"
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
          tenantsCount={activeTenants.length}
          inactiveTenantsCount={Math.max(
            0,
            tenants.length - activeTenants.length
          )}
          locationsCount={activeLocations.length}
          utilitiesCount={activeUtilities.length}
          inactiveUtilitiesCount={Math.max(
            0,
            utilities.length - activeUtilities.length
          )}
          tenants={tenants}
          locations={locations}
          onClose={() => setReportModalOpen(false)}
          onConfirm={handleConfirmReportModal}
        />
      )}
    </div>
  );
}
