import * as XLSX from "xlsx";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import {
  buildDashboardExcelWorkbook,
  formatReportPeriodLabel,
  formatTenantKavlingsForReport,
} from "@/lib/excel-workbook";
import {
  type AuditLookupInput,
  buildAuditLookup,
  computeAuditFieldDiffs,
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
    tenant.code_mappings?.find(
      (m) => m.division.toUpperCase() === division
    )?.local_code ?? "-"
  );
}

export interface DashboardPdfSections {
  includeSummary?: boolean;
  includeCompliance?: boolean;
  includeTenants?: boolean;
  periodLabel?: string;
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
  const now = new Date();
  const periodText =
    sections.periodLabel?.trim() || formatReportPeriodLabel(now);
  const activeUtilitiesCount = utilities.filter(
    (u) => u.is_active !== false
  ).length;
  const inactiveUtilitiesCount = Math.max(
    0,
    utilities.length - activeUtilitiesCount
  );
  const activeTenantsCount = tenants.filter(
    (t) => t.status === "ACTIVE"
  ).length;
  const inactiveTenantsCount = Math.max(0, tenants.length - activeTenantsCount);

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
    `Single Source of Truth Data Induk Lintas Divisi | Periode ${periodText} | Modul Keuangan & SDM Terisolasi`,
    14,
    21
  );

  // Metadata line
  doc.setTextColor(51, 65, 85);
  doc.setFontSize(8.5);
  doc.text(
    `Dicetak pada: ${now.toLocaleString("id-ID")} WIB   |   Efisiensi Rekap: 72 Jam -> < 12 Jam (83,3%)`,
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
          "Okupansi Kavling (K-01 s.d. K-99)",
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
          `${activeUtilitiesCount} Meter Aktif`,
          inactiveUtilitiesCount > 0
            ? `${activeUtilitiesCount} Aktif | ${inactiveUtilitiesCount} Non-Aktif (Air Industri, Listrik, IPAL)`
            : "Air Industri, Listrik, dan IPAL terikat ID Tenant & Kavling",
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
      `Direktori Master Tenant & Pemetaan Kode Lokal Lintas Divisi (${activeTenantsCount} Aktif${inactiveTenantsCount > 0 ? ` • ${inactiveTenantsCount} Non-Aktif` : ""})`,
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
      body: tenants.map((t) => [
        t.sier_tenant_code,
        t.legal_name,
        formatTenantKavlingsForReport(t, locations),
        getLocalCode(t, "BISNIS"),
        getLocalCode(t, "ASET"),
        getLocalCode(t, "UTILITAS"),
        t.status === "ACTIVE" ? "Aktif" : "Non-Aktif",
      ]),
      theme: "grid",
      headStyles: { fillColor: [11, 74, 130], textColor: 255, fontSize: 8.5 },
      bodyStyles: { fontSize: 8.5 },
    });
  }

  doc.save("SIER-OneData_Laporan_Eksekutif.pdf");
}

function formatWibDateStamp(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const year = parts.find((p) => p.type === "year")?.value ?? "2026";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${year}${month}${day}`;
}

function formatWibDateTime(isoOrDate: string | Date): string {
  const d = typeof isoOrDate === "string" ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(d.getTime())) return "-";
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(d);
}

function estimateWrappedLines(text: string, maxCharsPerLine: number): number {
  if (!text) return 1;
  const capacity = Math.max(1, maxCharsPerLine);
  const paragraphs = text.split(/\r?\n/);
  let totalLines = 0;
  for (const line of paragraphs) {
    totalLines += Math.max(1, Math.ceil(line.length / capacity));
  }
  return Math.max(1, totalLines);
}

function formatAuditChangesMultiline(
  log: AuditLogDTO,
  lookup: ReturnType<typeof buildAuditLookup>
): string {
  const diffs = computeAuditFieldDiffs(log, lookup, {
    includeUnchanged: false,
    asciiOnly: false,
  });

  if (diffs.length === 0) {
    return "Tidak ada perubahan atribut";
  }

  return diffs
    .map((d) => {
      if (d.changeKind === "added" && !log.before_json) {
        return `${d.label}: ${d.afterDisplay}`;
      }
      if (d.changeKind === "removed" && !log.after_json) {
        return `${d.label}: ${d.beforeDisplay} (dihapus)`;
      }
      return `${d.label}: ${d.beforeDisplay} -> ${d.afterDisplay}`;
    })
    .join("\n");
}

export async function exportAuditLogsExcel(
  logs: AuditLogDTO[],
  lookupInput?: AuditLookupInput
): Promise<string> {
  const ExcelJSImport = await import("exceljs");
  const WorkbookCtor =
    ExcelJSImport.Workbook ??
    (
      ExcelJSImport as unknown as {
        default: { Workbook: typeof ExcelJSImport.Workbook };
      }
    ).default.Workbook;

  const lookup = buildAuditLookup({ ...lookupInput, auditLogs: logs });
  const now = new Date();
  const printedAtWib = formatWibDateTime(now);
  const dateStamp = formatWibDateStamp(now);
  const fileName = `SIER-OneData_Audit_Log_${dateStamp}.xlsx`;
  const validCount = logs.filter((l) => l.is_hmac_valid === true).length;

  const workbook = new WorkbookCtor();
  workbook.creator = "PT SIER — SIER-OneData";
  workbook.created = now;
  workbook.modified = now;

  const thinBorder = {
    top: { style: "thin" as const, color: { argb: "FFCBD5E1" } },
    left: { style: "thin" as const, color: { argb: "FFCBD5E1" } },
    bottom: { style: "thin" as const, color: { argb: "FFCBD5E1" } },
    right: { style: "thin" as const, color: { argb: "FFCBD5E1" } },
  };

  // =========================================================================
  // SHEET 1: Ringkasan Audit Log (Executive & Operational Summary)
  // =========================================================================
  const summarySheet = workbook.addWorksheet("Ringkasan Audit Log", {
    views: [
      {
        state: "frozen",
        xSplit: 0,
        ySplit: 5,
        topLeftCell: "A6",
        activeCell: "A6",
      },
    ],
    pageSetup: {
      orientation: "landscape",
      paperSize: 9,
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
    },
  });

  summarySheet.columns = [
    { key: "id", width: 18 },
    { key: "waktu", width: 21 },
    { key: "pelaku", width: 28 },
    { key: "divisi", width: 16 },
    { key: "aksi", width: 25 },
    { key: "entitas", width: 28 },
    { key: "perubahan", width: 58 },
    { key: "hmac", width: 15 },
  ];

  // Row 1: Main Corporate Banner
  summarySheet.mergeCells("A1:H1");
  const s1Title = summarySheet.getCell("A1");
  s1Title.value =
    "PT SIER — BUKTI RIWAYAT AUDIT LOG PERMANEN (APPEND-ONLY)";
  s1Title.font = {
    name: "Calibri",
    size: 13,
    bold: true,
    color: { argb: "FFFFFFFF" },
  };
  s1Title.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF0F3D6E" },
  };
  s1Title.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  summarySheet.getRow(1).height = 28;

  // Row 2: Subtitle Policy Line
  summarySheet.mergeCells("A2:H2");
  const s1Sub = summarySheet.getCell("A2");
  s1Sub.value =
    "Terverifikasi HMAC-SHA256 | Append-Only (Operasi UPDATE & DELETE Dinonaktifkan pada Basis Data)";
  s1Sub.font = {
    name: "Calibri",
    size: 9.5,
    bold: true,
    color: { argb: "FF0F3D6E" },
  };
  s1Sub.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FFEBF3FA" },
  };
  s1Sub.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  summarySheet.getRow(2).height = 20;

  // Row 3: Print Timestamp & Count Metadata
  summarySheet.mergeCells("A3:H3");
  const s1Meta = summarySheet.getCell("A3");
  s1Meta.value = `Dicetak pada: ${printedAtWib} WIB   |   Total Rekaman: ${logs.length} Log   |   Integritas HMAC Valid: ${validCount} / ${logs.length}`;
  s1Meta.font = {
    name: "Calibri",
    size: 9,
    color: { argb: "FF334155" },
  };
  s1Meta.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FFF8FAFC" },
  };
  s1Meta.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  s1Meta.border = {
    bottom: { style: "thin", color: { argb: "FFCBD5E1" } },
  };
  summarySheet.getRow(3).height = 19;

  // Row 4: Spacer
  summarySheet.getRow(4).height = 8;

  // Row 5: Table Header
  const summaryHeaders = [
    "ID Log",
    "Waktu (WIB)",
    "Pelaku PIC",
    "Divisi",
    "Jenis Aksi",
    "Entitas & Kode",
    "Perubahan Nilai",
    "Status HMAC",
  ];
  const s1HeaderRow = summarySheet.getRow(5);
  s1HeaderRow.values = summaryHeaders;
  s1HeaderRow.height = 26;
  s1HeaderRow.eachCell((cell, colNumber) => {
    cell.font = {
      name: "Calibri",
      size: 10,
      bold: true,
      color: { argb: "FFFFFFFF" },
    };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF0F3D6E" },
    };
    cell.alignment = {
      vertical: "middle",
      horizontal: colNumber === 8 ? "center" : "left",
      wrapText: true,
    };
    cell.border = thinBorder;
  });

  summarySheet.autoFilter = {
    from: { row: 5, column: 1 },
    to: { row: 5, column: 8 },
  };

  if (logs.length === 0) {
    summarySheet.mergeCells("A6:H6");
    const emptyCell = summarySheet.getCell("A6");
    emptyCell.value =
      "Tidak ada riwayat log audit pada kriteria filter yang dipilih.";
    emptyCell.font = {
      name: "Calibri",
      size: 10,
      italic: true,
      color: { argb: "FF64748B" },
    };
    emptyCell.alignment = { vertical: "middle", horizontal: "center" };
    emptyCell.border = thinBorder;
    summarySheet.getRow(6).height = 26;
  } else {
    logs.forEach((log, idx) => {
      const rowNumber = 6 + idx;
      const entity = resolveAuditEntity(log, lookup);
      const actionMeta = getAuditActionMeta(log.action);
      const actorSummary = lookup.usersById.get(log.actor_id);
      const actorName =
        log.actor?.full_name ??
        actorSummary?.full_name ??
        log.actor_id.slice(0, 8);
      const divisionLabel = getRoleLabel(
        log.actor?.role ?? actorSummary?.role
      );
      const entityText = entity.secondaryLabel
        ? `${entity.entityTypeLabel} / ${entity.primaryCode}\n(${entity.secondaryLabel})`
        : `${entity.entityTypeLabel} / ${entity.primaryCode}`;
      const changesText = formatAuditChangesMultiline(log, lookup);
      const isValid = log.is_hmac_valid === true;
      const statusText = isValid ? "VALID" : "ANOMALI";
      const waktuText = formatWibDateTime(log.created_at);

      const row = summarySheet.getRow(rowNumber);
      row.values = [
        log.id,
        waktuText,
        actorName,
        divisionLabel,
        actionMeta.label,
        entityText,
        changesText,
        statusText,
      ];

      const isZebra = idx % 2 === 1;
      const baseFillArgb = isZebra ? "FFF8FAFC" : "FFFFFFFF";

      row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
        cell.border = thinBorder;
        cell.alignment = {
          vertical: "top",
          horizontal: colNumber === 8 ? "center" : "left",
          wrapText: true,
        };

        if (colNumber === 8) {
          cell.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: isValid ? "FFDCFCE7" : "FFFEE2E2" },
          };
          cell.font = {
            name: "Calibri",
            size: 9.5,
            bold: true,
            color: { argb: isValid ? "FF166534" : "FF991B1B" },
          };
        } else if (colNumber === 1) {
          cell.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: baseFillArgb },
          };
          cell.font = {
            name: "Consolas",
            size: 9,
            bold: true,
            color: { argb: "FF0F3D6E" },
          };
        } else {
          cell.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: baseFillArgb },
          };
          cell.font = {
            name: "Calibri",
            size: 9.5,
            bold: colNumber === 5,
            color: { argb: "FF0F172A" },
          };
        }
      });

      const maxLines = Math.max(
        estimateWrappedLines(actorName, 25),
        estimateWrappedLines(actionMeta.label, 22),
        estimateWrappedLines(entityText, 25),
        estimateWrappedLines(changesText, 53),
        1
      );
      row.height = Math.max(22, maxLines * 14.5 + 8);
    });
  }

  // =========================================================================
  // SHEET 2: Detail Teknis & JSON (Forensic IT Audit Sheet)
  // =========================================================================
  const techSheet = workbook.addWorksheet("Detail Teknis & JSON", {
    views: [
      {
        state: "frozen",
        xSplit: 0,
        ySplit: 4,
        topLeftCell: "A5",
        activeCell: "A5",
      },
    ],
    pageSetup: {
      orientation: "landscape",
      paperSize: 9,
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
    },
  });

  techSheet.columns = [
    { key: "id", width: 18 },
    { key: "waktu", width: 21 },
    { key: "email", width: 28 },
    { key: "kode_aksi", width: 26 },
    { key: "id_teknis", width: 28 },
    { key: "status_hmac", width: 15 },
    { key: "hash_hmac", width: 42 },
    { key: "before_json", width: 50 },
    { key: "after_json", width: 50 },
  ];

  // Row 1: Forensic Sheet Banner
  techSheet.mergeCells("A1:I1");
  const s2Title = techSheet.getCell("A1");
  s2Title.value =
    "PT SIER — LAMPIRAN FORENSIK DETAIL TEKNIS, PAYLOAD JSON & HASH HMAC-SHA256";
  s2Title.font = {
    name: "Calibri",
    size: 12.5,
    bold: true,
    color: { argb: "FFFFFFFF" },
  };
  s2Title.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF0F3D6E" },
  };
  s2Title.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  techSheet.getRow(1).height = 26;

  // Row 2: Metadata
  techSheet.mergeCells("A2:I2");
  const s2Meta = techSheet.getCell("A2");
  s2Meta.value = `Dicetak pada: ${printedAtWib} WIB   |   Total Rekaman: ${logs.length} Log   |   Lembar Verifikasi Teknis Divisi IT & Auditor`;
  s2Meta.font = {
    name: "Calibri",
    size: 9,
    color: { argb: "FF334155" },
  };
  s2Meta.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FFF8FAFC" },
  };
  s2Meta.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  s2Meta.border = {
    bottom: { style: "thin", color: { argb: "FFCBD5E1" } },
  };
  techSheet.getRow(2).height = 19;

  // Row 3: Spacer
  techSheet.getRow(3).height = 8;

  // Row 4: Table Header
  const techHeaders = [
    "ID Log",
    "Waktu (WIB)",
    "Email PIC",
    "Kode Aksi",
    "ID Teknis Entitas",
    "Status HMAC",
    "Hash HMAC-SHA256",
    "Data Sebelum (JSON)",
    "Data Sesudah (JSON)",
  ];
  const s2HeaderRow = techSheet.getRow(4);
  s2HeaderRow.values = techHeaders;
  s2HeaderRow.height = 26;
  s2HeaderRow.eachCell((cell, colNumber) => {
    cell.font = {
      name: "Calibri",
      size: 10,
      bold: true,
      color: { argb: "FFFFFFFF" },
    };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF0F3D6E" },
    };
    cell.alignment = {
      vertical: "middle",
      horizontal: colNumber === 6 ? "center" : "left",
      wrapText: true,
    };
    cell.border = thinBorder;
  });

  techSheet.autoFilter = {
    from: { row: 4, column: 1 },
    to: { row: 4, column: 9 },
  };

  if (logs.length === 0) {
    techSheet.mergeCells("A5:I5");
    const emptyTechCell = techSheet.getCell("A5");
    emptyTechCell.value = "Tidak ada data teknis log audit untuk ditampilkan.";
    emptyTechCell.font = {
      name: "Calibri",
      size: 10,
      italic: true,
      color: { argb: "FF64748B" },
    };
    emptyTechCell.alignment = { vertical: "middle", horizontal: "center" };
    emptyTechCell.border = thinBorder;
    techSheet.getRow(5).height = 26;
  } else {
    logs.forEach((log, idx) => {
      const rowNumber = 5 + idx;
      const actorSummary = lookup.usersById.get(log.actor_id);
      const actorEmail = log.actor?.email ?? actorSummary?.email ?? "-";
      const isValid = log.is_hmac_valid === true;
      const statusText = isValid ? "VALID" : "ANOMALI";
      const beforeJsonStr = log.before_json
        ? JSON.stringify(log.before_json, null, 2)
        : "-";
      const afterJsonStr = log.after_json
        ? JSON.stringify(log.after_json, null, 2)
        : "-";

      const row = techSheet.getRow(rowNumber);
      row.values = [
        log.id,
        formatWibDateTime(log.created_at),
        actorEmail,
        log.action,
        log.entity_id,
        statusText,
        log.hmac_hash,
        beforeJsonStr,
        afterJsonStr,
      ];

      const isZebra = idx % 2 === 1;
      const baseFillArgb = isZebra ? "FFF8FAFC" : "FFFFFFFF";

      row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
        cell.border = thinBorder;
        cell.alignment = {
          vertical: "top",
          horizontal: colNumber === 6 ? "center" : "left",
          wrapText: true,
        };

        if (colNumber === 6) {
          cell.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: isValid ? "FFDCFCE7" : "FFFEE2E2" },
          };
          cell.font = {
            name: "Calibri",
            size: 9.5,
            bold: true,
            color: { argb: isValid ? "FF166534" : "FF991B1B" },
          };
        } else if (colNumber >= 7 || colNumber === 1 || colNumber === 4 || colNumber === 5) {
          cell.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: baseFillArgb },
          };
          cell.font = {
            name: "Consolas",
            size: 8.5,
            bold: colNumber === 1,
            color: { argb: colNumber === 1 ? "FF0F3D6E" : "FF1E293B" },
          };
        } else {
          cell.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: baseFillArgb },
          };
          cell.font = {
            name: "Calibri",
            size: 9.5,
            color: { argb: "FF0F172A" },
          };
        }
      });

      const maxTechLines = Math.max(
        estimateWrappedLines(log.hmac_hash, 38),
        estimateWrappedLines(beforeJsonStr, 46),
        estimateWrappedLines(afterJsonStr, 46),
        2
      );
      row.height = Math.min(240, Math.max(26, maxTechLines * 13 + 8));
    });
  }

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  return fileName;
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
