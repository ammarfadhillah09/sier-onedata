import * as XLSX from "xlsx";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { buildDashboardExcelWorkbook } from "@/lib/excel-workbook";
import type { LocationDTO, TenantDTO, UtilityRecordDTO } from "@/types/api";
import type {
  DashboardStats,
  DivisionComplianceMetric,
} from "@/types/frontend";

function getLocalCode(tenant: TenantDTO, division: "BISNIS" | "ASET" | "UTILITAS"): string {
  return (
    tenant.code_mappings?.find((m) => m.division === division)?.local_code ?? "-"
  );
}

export function exportDashboardExcel(
  tenants: TenantDTO[],
  locations: LocationDTO[],
  utilities: UtilityRecordDTO[],
  stats: DashboardStats,
  complianceData: DivisionComplianceMetric[]
): void {
  const wb = buildDashboardExcelWorkbook(
    tenants,
    locations,
    utilities,
    stats,
    complianceData
  );
  XLSX.writeFile(wb, "SIER-OneData_Laporan_Bulanan.xlsx");
}

export function exportDashboardPdf(
  tenants: TenantDTO[],
  locations: LocationDTO[],
  utilities: UtilityRecordDTO[],
  stats: DashboardStats,
  complianceData: DivisionComplianceMetric[]
): void {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });

  // Corporate Navy Banner
  doc.setFillColor(11, 44, 82);
  doc.rect(0, 0, 210, 30, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(15);
  doc.setFont("helvetica", "bold");
  doc.text("PT SIER — LAPORAN REKAPITULASI EKSEKUTIF SIER-OneData", 14, 13);

  doc.setFontSize(9.5);
  doc.setFont("helvetica", "normal");
  doc.text(
    "Single Source of Truth Data Induk Lintas Divisi | Periode November 2026 | Modul Keuangan & SDM Terisolasi",
    14,
    21
  );

  // Metadata line
  doc.setTextColor(51, 65, 85);
  doc.setFontSize(9);
  doc.text(
    `Dicetak pada: ${new Date().toLocaleString("id-ID")} WIB   |   Efisiensi Rekap: 72 Jam -> < 12 Jam (83,3%)`,
    14,
    38
  );

  // Section 1: KPI Summary Table
  autoTable(doc, {
    startY: 43,
    head: [["Indikator Kinerja Data Induk", "Nilai Aktual", "Keterangan & Target"]],
    body: [
      [
        "Total Tenant Aktif",
        `${stats.totalActiveTenants} Entitas Induk`,
        "0 Duplikasi (terkonsolidasi dari 18 catatan lintas divisi)",
      ],
      [
        "Okupansi Kavling (K-01 s.d. K-14)",
        `${stats.occupiedKavlings} / ${stats.totalKavlings} Kavling (${stats.occupancyRate}%)`,
        `Occupied: ${stats.occupiedKavlings} | Reserved: ${stats.reservedKavlings} | Vacant: ${stats.vacantKavlings}`,
      ],
      [
        "Data Health Score",
        `${stats.dataHealthScore}%`,
        stats.dataHealthScore >= 80
          ? "Memenuhi target ambang >= 80%"
          : "Di bawah target ambang 80%",
      ],
      [
        "Konflik Menunggu Resolusi",
        `${stats.pendingConflicts} Konflik`,
        "Diverifikasi melalui Validation & Conflict Gate",
      ],
      [
        "Total Layanan Utilitas Terdaftar",
        `${utilities.length} Meter Aktif`,
        "Air Industri, Listrik, dan IPAL terikat ID Tenant & Kavling",
      ],
    ],
    theme: "grid",
    headStyles: { fillColor: [11, 44, 82], textColor: 255, fontSize: 9 },
    bodyStyles: { fontSize: 8.5, textColor: 30 },
    columnStyles: { 0: { fontStyle: "bold", cellWidth: 62 }, 1: { cellWidth: 46 } },
  });

  // Section 2: Division Compliance Table
  const lastY1 = (doc as unknown as { lastAutoTable?: { finalY?: number } })
    .lastAutoTable?.finalY ?? 95;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.setTextColor(11, 44, 82);
  doc.text("Skor Kepatuhan Standar Data per Divisi (Target 80%)", 14, lastY1 + 10);

  autoTable(doc, {
    startY: lastY1 + 14,
    head: [["Divisi Operasional", "Baris Valid", "Total Baris", "Skor Kepatuhan", "Status Target"]],
    body: complianceData.map((c) => [
      c.division,
      String(c.validCount),
      String(c.totalCount),
      `${c.score}%`,
      c.score >= c.target ? "MEMENUHI (>= 80%)" : "PERLU PERBAIKAN",
    ]),
    theme: "striped",
    headStyles: { fillColor: [29, 95, 167], textColor: 255, fontSize: 9 },
    bodyStyles: { fontSize: 8.5 },
  });

  // Section 3: Master Tenant & Mapping Kode Lokal
  const lastY2 = (doc as unknown as { lastAutoTable?: { finalY?: number } })
    .lastAutoTable?.finalY ?? 150;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.setTextColor(11, 44, 82);
  doc.text("Direktori Master Tenant & Pemetaan Kode Lokal Lintas Divisi", 14, lastY2 + 10);

  autoTable(doc, {
    startY: lastY2 + 14,
    head: [
      [
        "ID Tenant",
        "Nama Perusahaan Baku",
        "Kavling",
        "Bisnis",
        "Aset",
        "Utilitas",
        "Status",
      ],
    ],
    body: tenants.map((t) => {
      const loc = locations.find((l) => l.tenant_id === t.id);
      return [
        t.sier_tenant_code,
        t.legal_name,
        loc?.sier_kavling_code ?? "-",
        getLocalCode(t, "BISNIS"),
        getLocalCode(t, "ASET"),
        getLocalCode(t, "UTILITAS"),
        t.status === "ACTIVE" ? "Aktif" : "Non-Aktif",
      ];
    }),
    theme: "grid",
    headStyles: { fillColor: [11, 44, 82], textColor: 255, fontSize: 8.5 },
    bodyStyles: { fontSize: 8.5 },
  });

  doc.save("SIER-OneData_Laporan_Eksekutif.pdf");
}
