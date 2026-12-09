import * as XLSX from "xlsx";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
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
  const wb = XLSX.utils.book_new();

  // Sheet 1: Ringkasan Eksekutif
  const summarySheet = XLSX.utils.json_to_sheet([
    {
      Metrik: "Total Entitas Tenant Induk Aktif",
      Nilai: `${stats.totalActiveTenants} Entitas`,
      Keterangan: "Terkonsolidasi dari 18 catatan lintas divisi (0 Duplikasi)",
    },
    {
      Metrik: "Okupansi Kavling (K-01 s.d. K-14)",
      Nilai: `${stats.occupiedKavlings} / ${stats.totalKavlings} (${stats.occupancyRate}%)`,
      Keterangan: `Occupied: ${stats.occupiedKavlings}, Reserved: ${stats.reservedKavlings}, Vacant: ${stats.vacantKavlings}`,
    },
    {
      Metrik: "Data Health Score",
      Nilai: `${stats.dataHealthScore}%`,
      Keterangan: "Target ambang standar kualitas data >= 80%",
    },
    {
      Metrik: "Konflik Menunggu Resolusi",
      Nilai: `${stats.pendingConflicts} Konflik`,
      Keterangan: "Pemeriksaan silang kavling & normalisasi nama PT",
    },
    {
      Metrik: "Efisiensi Waktu Rekap Bulanan",
      Nilai: "72 Jam (3 Hari) -> < 12 Jam",
      Keterangan: "Penghematan waktu rekap sebesar 83,3%",
    },
    ...complianceData.map((c) => ({
      Metrik: `Skor Kepatuhan ${c.division}`,
      Nilai: `${c.score}%`,
      Keterangan: `${c.validCount} dari ${c.totalCount} baris valid (Target ${c.target}%)`,
    })),
  ]);
  summarySheet["!cols"] = [{ wch: 36 }, { wch: 28 }, { wch: 56 }];
  XLSX.utils.book_append_sheet(wb, summarySheet, "Ringkasan Eksekutif");

  // Sheet 2: Master Tenant (No Keuangan / SDM columns)
  const tenantRows = tenants.map((t) => {
    const loc = locations.find((l) => l.tenant_id === t.id);
    return {
      "ID Tenant Induk": t.sier_tenant_code,
      "Nama Perusahaan Baku": t.legal_name,
      "NIB / NPWP": t.nib_npwp ?? "-",
      "Sektor Industri": t.industry_sector,
      "Kode Kavling Baku": loc?.sier_kavling_code ?? "-",
      "Kode Lokal Bisnis": getLocalCode(t, "BISNIS"),
      "Kode Lokal Aset": getLocalCode(t, "ASET"),
      "Kode Lokal Utilitas": getLocalCode(t, "UTILITAS"),
      "Status Tenant": t.status === "ACTIVE" ? "Aktif" : "Non-Aktif",
    };
  });
  const tenantSheet = XLSX.utils.json_to_sheet(tenantRows);
  tenantSheet["!cols"] = [
    { wch: 16 },
    { wch: 22 },
    { wch: 22 },
    { wch: 24 },
    { wch: 18 },
    { wch: 16 },
    { wch: 16 },
    { wch: 16 },
    { wch: 14 },
  ];
  XLSX.utils.book_append_sheet(wb, tenantSheet, "Master Tenant");

  // Sheet 3: Master Lokasi Kavling
  const locationRows = locations.map((l) => ({
    "Kode Kavling Baku": l.sier_kavling_code,
    "Zona / Blok": l.zone_block,
    "Luas Lahan (m2)": l.area_sqm,
    "Status Okupansi": l.occupancy_status,
    "ID Tenant": l.tenant?.sier_tenant_code ?? "-",
    "Nama Tenant": l.tenant?.legal_name ?? "Kosong / Tersedia",
  }));
  const locationSheet = XLSX.utils.json_to_sheet(locationRows);
  locationSheet["!cols"] = [
    { wch: 18 },
    { wch: 24 },
    { wch: 16 },
    { wch: 18 },
    { wch: 16 },
    { wch: 24 },
  ];
  XLSX.utils.book_append_sheet(wb, locationSheet, "Master Lokasi Kavling");

  // Sheet 4: Master Utilitas
  const utilityRows = utilities.map((u) => ({
    "Nomor Meter": u.meter_number,
    "Jenis Layanan": u.utility_type,
    "ID Tenant": u.tenant?.sier_tenant_code ?? "-",
    "Nama Tenant": u.tenant?.legal_name ?? "-",
    "Kode Kavling": u.location?.sier_kavling_code ?? "-",
    "Pemakaian Bulanan": u.monthly_usage,
    "Periode Tagih": u.billing_period,
  }));
  const utilitySheet = XLSX.utils.json_to_sheet(utilityRows);
  utilitySheet["!cols"] = [
    { wch: 18 },
    { wch: 16 },
    { wch: 16 },
    { wch: 22 },
    { wch: 14 },
    { wch: 18 },
    { wch: 14 },
  ];
  XLSX.utils.book_append_sheet(wb, utilitySheet, "Master Utilitas");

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
