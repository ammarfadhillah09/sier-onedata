"use client";

import React, { useState } from "react";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { BisnisDashboardView } from "@/components/bisnis/BisnisDashboardView";
import { ActiveConflictsTable } from "@/components/dashboard/ActiveConflictsTable";
import { ComplianceChartCard } from "@/components/dashboard/ComplianceChartCard";
import { DashboardHeader } from "@/components/dashboard/DashboardHeader";
import { ExecutiveKpiCards } from "@/components/dashboard/ExecutiveKpiCards";
import { ReportPreviewModal } from "@/components/dashboard/ReportPreviewModal";
import { ZoneDistributionCard } from "@/components/dashboard/ZoneDistributionCard";
import { useAuth } from "@/context/AuthContext";
import { useData } from "@/context/DataContext";
import { exportDashboardExcel, exportDashboardPdf } from "@/lib/exporters";
import { canAccessValidationGate } from "@/lib/rbac";

export default function DashboardPage() {
  const { user } = useAuth();

  if (user?.role === "BISNIS") {
    return <BisnisDashboardView />;
  }

  return <StandardDashboardPage />;
}

function StandardDashboardPage() {
  const { user } = useAuth();
  const { tenants, locations, utilities, dashboardStats, loading, error } =
    useData();

  const [period, setPeriod] = useState("November 2026");
  const [exportMessage, setExportMessage] = useState<string | null>(null);

  // Modal Rekap Laporan Konsolidasi (Mockup Page 10)
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [reportFormat, setReportFormat] = useState<"pdf" | "xlsx">("pdf");
  const [includeSummary, setIncludeSummary] = useState(true);
  const [includeCompliance, setIncludeCompliance] = useState(true);
  const [includeTenants, setIncludeTenants] = useState(true);

  const canOpenValidationGate = canAccessValidationGate(user?.role);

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
      <DashboardHeader
        user={user}
        period={period}
        onPeriodChange={setPeriod}
        onOpenReportModal={() => setReportModalOpen(true)}
        onExportExcel={handleExportExcel}
        onExportPdf={handleExportPdf}
      />

      {error && (
        <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 px-5 py-4 text-sm font-medium text-red-800 leading-relaxed">
          <AlertTriangle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {exportMessage && (
        <div className="flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-5 py-3.5 text-sm font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
          <span>{exportMessage}</span>
        </div>
      )}

      <ExecutiveKpiCards
        dashboardStats={dashboardStats}
        loading={loading}
        canOpenValidationGate={canOpenValidationGate}
      />

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <ComplianceChartCard
          divisionCompliance={dashboardStats.divisionCompliance}
        />
        <ZoneDistributionCard locations={locations} loading={loading} />
      </div>

      <ActiveConflictsTable
        activeConflicts={dashboardStats.activeConflicts}
        canOpenValidationGate={canOpenValidationGate}
      />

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
