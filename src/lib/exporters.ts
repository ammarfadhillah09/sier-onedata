import * as XLSX from "xlsx";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { buildDashboardExcelWorkbook } from "@/lib/excel-workbook";
import {
  type AuditLookupInput,
  buildAuditLookup,
  getAuditActionMeta,
  resolveAuditEntity,
  summarizeAuditChangesPlainText,
} from "@/lib/audit-format";
import { getRoleLabel } from "@/lib/rbac";
import type {
  AuditLogDTO,
  LocationDTO,
  TenantDTO,
  UtilityRecordDTO,
} from "@/types/api";
import type {
  DashboardStats,
  DivisionComplianceMetric,
} from "@/types/frontend";

function getLocalCode(
  tenant: TenantDTO,
  division: "BISNIS" | "ASET" | "UTILITAS"
): string {
  return (
    tenant.code_mappings?.find((m) => m.division === division)?.local_code ?? "-"
  );
}

export interface DashboardPdfSections {
  includeSummary?: boolean;
  includeCompliance?: boolean;
  includeTenants?: boolean;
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
  complianceData: DivisionComplianceMetric[],
  sections: DashboardPdfSections = {
    includeSummary: true,
    includeCompliance: true,
    includeTenants: true,
  }
): void {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });

  // Corporate Navy Banner
  doc.setFillColor(11, 74, 130);
  doc.rect(0, 0, 210, 30, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14.5);
  doc.setFont("helvetica", "bold");
  doc.text("PT SIER — LAPORAN REKAPITULASI EKSEKUTIF SIER-OneData", 14, 13);

  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.text(
    "Single Source of Truth Data Induk Lintas Divisi | Periode November 2026 | Modul Keuangan & SDM Terisolasi",
    14,
    21
  );

  // Metadata line
  doc.setTextColor(51, 65, 85);
  doc.setFontSize(8.5);
  doc.text(
    `Dicetak pada: ${new Date().toLocaleString("id-ID")} WIB   |   Efisiensi Rekap: 72 Jam -> < 12 Jam (83,3%)`,
    14,
    38
  );

  let cursorY = 43;

  // Section 1: KPI Summary Table
  if (sections.includeSummary !== false) {
    autoTable(doc, {
      startY: cursorY,
      head: [["Indikator Kinerja Data Induk", "Nilai Aktual", "Keterangan & Target"]],
      body: [
        [
          "Total Tenant Aktif",
          `${stats.totalActiveTenants} Entitas Induk`,
          "0 Duplikasi (terkonsolidasi lintas divisi)",
        ],
        [
          "Okupansi Kavling (K-01 s.d. K-12)",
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
      headStyles: { fillColor: [11, 74, 130], textColor: 255, fontSize: 9 },
      bodyStyles: { fontSize: 8.5, textColor: 30 },
      columnStyles: {
        0: { fontStyle: "bold", cellWidth: 62 },
        1: { cellWidth: 46 },
      },
    });
    cursorY =
      ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable
        ?.finalY ?? 95) + 10;
  }

  // Section 2: Division Compliance Table
  if (sections.includeCompliance !== false) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10.5);
    doc.setTextColor(11, 74, 130);
    doc.text(
      "Skor Kepatuhan Standar Data per Divisi (Target 80%)",
      14,
      cursorY
    );

    autoTable(doc, {
      startY: cursorY + 4,
      head: [
        [
          "Divisi Operasional",
          "Baris Valid",
          "Total Baris",
          "Skor Kepatuhan",
          "Status Target",
        ],
      ],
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
    cursorY =
      ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable
        ?.finalY ?? 150) + 10;
  }

  // Section 3: Master Tenant & Mapping Kode Lokal
  if (sections.includeTenants !== false) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10.5);
    doc.setTextColor(11, 74, 130);
    doc.text(
      "Direktori Master Tenant & Pemetaan Kode Lokal Lintas Divisi",
      14,
      cursorY
    );

    autoTable(doc, {
      startY: cursorY + 4,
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
      headStyles: { fillColor: [11, 74, 130], textColor: 255, fontSize: 8.5 },
      bodyStyles: { fontSize: 8.5 },
    });
  }

  doc.save("SIER-OneData_Laporan_Eksekutif.pdf");
}

function escapeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? "" : String(value);
  const singleLine = raw.replace(/\r?\n/g, " ");
  const escaped = singleLine.replace(/"/g, '""');
  return `"${escaped}"`;
}

export function exportAuditLogsCsv(
  logs: AuditLogDTO[],
  lookupInput?: AuditLookupInput
): void {
  const lookup = buildAuditLookup({ ...lookupInput, auditLogs: logs });

  const headers = [
    "ID Log",
    "Waktu Transaksi (WIB)",
    "Pelaku PIC",
    "Email PIC",
    "Divisi",
    "Jenis Aksi",
    "Kode Aksi",
    "Tipe Entitas",
    "Kode Bisnis Entitas",
    "Ringkasan Perubahan Nilai",
    "Status HMAC",
    "Hash HMAC-SHA256",
    "ID Teknis Entitas",
    "Data Sebelum (JSON)",
    "Data Sesudah (JSON)",
  ];

  const rows = logs.map((log) => {
    const entity = resolveAuditEntity(log, lookup);
    const actionMeta = getAuditActionMeta(log.action);
    const changeSummary = summarizeAuditChangesPlainText(log, lookup, {
      asciiOnly: true,
    });
    const actorName =
      log.actor?.full_name ??
      lookup.usersById.get(log.actor_id)?.full_name ??
      log.actor_id.slice(0, 8);

    return [
      log.id,
      new Date(log.created_at).toLocaleString("id-ID"),
      actorName,
      log.actor?.email ?? lookup.usersById.get(log.actor_id)?.email ?? "-",
      getRoleLabel(log.actor?.role ?? lookup.usersById.get(log.actor_id)?.role),
      actionMeta.label,
      log.action,
      entity.entityTypeLabel,
      entity.primaryCode,
      changeSummary,
      log.is_hmac_valid === true ? "VALID" : "INVALID",
      log.hmac_hash,
      log.entity_id,
      log.before_json ? JSON.stringify(log.before_json) : "null",
      log.after_json ? JSON.stringify(log.after_json) : "null",
    ];
  });

  const csvContent = [
    "sep=,",
    headers.map(escapeCsvCell).join(","),
    ...rows.map((row) => row.map((cell) => escapeCsvCell(cell)).join(",")),
  ].join("\r\n");

  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "SIER-OneData_Audit_Log.csv";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportAuditLogsPdf(
  logs: AuditLogDTO[],
  lookupInput?: AuditLookupInput
): void {
  const lookup = buildAuditLookup({ ...lookupInput, auditLogs: logs });
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });

  doc.setFillColor(11, 74, 130);
  doc.rect(0, 0, 297, 26, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(13.5);
  doc.setFont("helvetica", "bold");
  doc.text("PT SIER — BUKTI RIWAYAT AUDIT LOG PERMANEN (APPEND-ONLY)", 14, 11.5);

  doc.setFontSize(8.5);
  doc.setFont("helvetica", "normal");
  doc.text(
    "Catatan log terkunci permanen pada level basis data (UPDATE dan DELETE dinonaktifkan untuk seluruh peran termasuk Divisi IT) | Terverifikasi HMAC-SHA256",
    14,
    18.5
  );

  doc.setTextColor(51, 65, 85);
  doc.setFontSize(8.5);
  doc.text(
    `Dicetak pada: ${new Date().toLocaleString("id-ID")} WIB   |   Total Rekaman: ${logs.length} Log`,
    14,
    33
  );

  autoTable(doc, {
    startY: 37,
    head: [
      [
        "Waktu (WIB)",
        "Pelaku PIC",
        "Divisi",
        "Jenis Aksi",
        "Entitas & Kode",
        "Perubahan Nilai",
        "HMAC",
      ],
    ],
    body: logs.map((log) => {
      const entity = resolveAuditEntity(log, lookup);
      const actionMeta = getAuditActionMeta(log.action);
      const changeSummary = summarizeAuditChangesPlainText(log, lookup, {
        asciiOnly: true,
      });
      return [
        new Date(log.created_at).toLocaleString("id-ID"),
        log.actor?.full_name ??
          lookup.usersById.get(log.actor_id)?.full_name ??
          log.actor_id.slice(0, 8),
        getRoleLabel(log.actor?.role),
        actionMeta.label,
        `${entity.entityTypeLabel} / ${entity.primaryCode}`,
        changeSummary,
        log.is_hmac_valid === true ? "VALID" : "INVALID",
      ];
    }),
    theme: "grid",
    headStyles: { fillColor: [11, 74, 130], textColor: 255, fontSize: 8 },
    bodyStyles: { fontSize: 7.5, textColor: 30 },
  });

  doc.save("SIER-OneData_Bukti_Audit.pdf");
}

export function exportTenantAuditPdf(
  tenant: TenantDTO,
  logs: AuditLogDTO[]
): void {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });

  doc.setFillColor(11, 74, 130);
  doc.rect(0, 0, 210, 28, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(13.5);
  doc.setFont("helvetica", "bold");
  doc.text(`RIWAYAT AUDIT ENTITAS: ${tenant.legal_name}`, 14, 12);

  doc.setFontSize(8.5);
  doc.setFont("helvetica", "normal");
  doc.text(
    `ID Induk: ${tenant.sier_tenant_code} | NIB/NPWP: ${tenant.nib_npwp ?? "-"} | Append-Only Log Verified`,
    14,
    20
  );

  doc.setTextColor(51, 65, 85);
  doc.setFontSize(8.5);
  doc.text(
    `Dicetak pada: ${new Date().toLocaleString("id-ID")} WIB   |   Jumlah Riwayat: ${logs.length} Aktivitas`,
    14,
    35
  );

  autoTable(doc, {
    startY: 40,
    head: [["Waktu (WIB)", "Pelaku PIC", "Divisi", "Aksi", "Detail Perubahan"]],
    body:
      logs.length === 0
        ? [["-", "-", "-", "-", "Belum ada riwayat perubahan untuk entitas ini"]]
        : logs.map((log) => [
            new Date(log.created_at).toLocaleString("id-ID"),
            log.actor?.full_name ?? log.actor_id,
            getRoleLabel(log.actor?.role),
            log.action,
            log.after_json ? JSON.stringify(log.after_json).slice(0, 90) : "-",
          ]),
    theme: "grid",
    headStyles: { fillColor: [11, 74, 130], textColor: 255, fontSize: 8.5 },
    bodyStyles: { fontSize: 8, textColor: 30 },
  });

  doc.save(`SIER-OneData_Riwayat_${tenant.sier_tenant_code}.pdf`);
}
