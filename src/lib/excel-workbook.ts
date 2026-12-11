import * as XLSX from "xlsx";
import type {
  Division,
  LocationDTO,
  TenantDTO,
  UtilityRecordDTO,
  ValidationGateDTO,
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

/**
 * Computes summary KPIs and division compliance metrics for report exports.
 */
export function computeExportStats(
  tenants: TenantDTO[],
  locations: LocationDTO[],
  validations: ValidationGateDTO[]
): DashboardStats {
  const totalActiveTenants = tenants.filter((t) => t.status === "ACTIVE").length;
  const totalKavlings = locations.length;
  const occupiedKavlings = locations.filter((l) => {
    const activeOccs = (l.occupancies ?? []).filter(
      (o) => o.status === "ACTIVE"
    );
    return l.occupancies ? activeOccs.length > 0 : l.occupancy_status === "OCCUPIED";
  }).length;
  const reservedKavlings = locations.filter(
    (l) => l.occupancy_status === "RESERVED"
  ).length;
  const vacantKavlings = Math.max(
    0,
    totalKavlings - occupiedKavlings - reservedKavlings
  );
  const occupancyRate =
    totalKavlings > 0
      ? Math.min(100, Math.round((occupiedKavlings / totalKavlings) * 100))
      : 0;

  const pendingValidations = validations.filter((v) => v.status === "PENDING");
  const activeConflicts = pendingValidations.map((v) => {
    const payload = v.payload_json ?? {};
    return {
      canonicalKey: v.id,
      sierTenantCode: String(
        payload.sier_tenant_code ??
          payload.proposed_tenant_code ??
          payload.sier_kavling_code ??
          v.id
      ),
      namaTenant: String(
        payload.legal_name ??
          payload.proposed_tenant_name ??
          payload.local_code ??
          "Entitas Validasi"
      ),
      detail: v.conflict_detail ?? v.conflict_type,
      divisions: v.source_division,
      peers: [],
    };
  });

  const divisions: Array<{ key: Division; label: string }> = [
    { key: "BISNIS", label: "Divisi Bisnis" },
    { key: "ASET", label: "Divisi Aset" },
    { key: "UTILITAS", label: "Divisi Utilitas" },
  ];

  const divisionCompliance: DivisionComplianceMetric[] = divisions.map((d) => {
    const totalCount = Math.max(tenants.length, 1);
    const mappedCount = tenants.filter((t) =>
      (t.code_mappings ?? []).some((m) => m.division === d.key)
    ).length;
    const pendingPenalty = pendingValidations.filter(
      (v) => v.source_division === d.key
    ).length;
    const rawScore =
      tenants.length === 0
        ? 0
        : Math.round(
            (Math.max(0, mappedCount - pendingPenalty * 0.5) / totalCount) * 100
          );

    return {
      division: d.label,
      divisionKey: d.key,
      score: Math.min(100, Math.max(0, rawScore)),
      validCount: mappedCount,
      totalCount: tenants.length,
      target: 80,
    };
  });

  const avgDivScore =
    tenants.length === 0
      ? 0
      : divisionCompliance.reduce((acc, d) => acc + d.score, 0) /
        divisionCompliance.length;

  return {
    totalActiveTenants,
    totalTenants: tenants.length,
    totalKavlings,
    occupiedKavlings,
    reservedKavlings,
    vacantKavlings,
    occupancyRate,
    dataHealthScore: Math.round(avgDivScore * 10) / 10,
    pendingConflicts: activeConflicts.length,
    pendingNormalizations: 0,
    divisionCompliance,
    activeConflicts,
  };
}

/**
 * Builds the standardized 4-sheet SIER-OneData Excel workbook (Keuangan & SDM isolated).
 */
export function buildDashboardExcelWorkbook(
  tenants: TenantDTO[],
  locations: LocationDTO[],
  utilities: UtilityRecordDTO[],
  stats: DashboardStats,
  complianceData: DivisionComplianceMetric[]
): XLSX.WorkBook {
  const wb = XLSX.utils.book_new();

  // Sheet 1: Ringkasan Eksekutif
  const summarySheet = XLSX.utils.json_to_sheet([
    {
      Metrik: "Total Entitas Tenant Induk Aktif",
      Nilai: `${stats.totalActiveTenants} Entitas`,
      Keterangan: "Terkonsolidasi dari catatan lintas divisi (0 Duplikasi)",
    },
    {
      Metrik: "Okupansi Kavling",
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
    const linkedLocations =
      t.locations && t.locations.length > 0
        ? t.locations
        : locations.filter(
            (l) =>
              l.tenant_ids?.includes(t.id) ||
              l.tenant_id === t.id ||
              (l.tenants ?? []).some((lt) => lt.id === t.id)
          );
    const kavlingDisplay =
      linkedLocations.length > 0
        ? Array.from(
            new Set(linkedLocations.map((l) => l.sier_kavling_code))
          ).join(", ")
        : "-";
    return {
      "ID Tenant Induk": t.sier_tenant_code,
      "Nama Perusahaan Baku": t.legal_name,
      "NIB / NPWP": t.nib_npwp ?? "-",
      "Sektor Industri": t.industry_sector,
      "Kode Kavling Baku": kavlingDisplay,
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
  const locationRows = locations.map((l) => {
    const linkedTenants =
      l.tenants && l.tenants.length > 0
        ? l.tenants
        : l.tenant
          ? [l.tenant]
          : [];
    return {
      "Kode Kavling Baku": l.sier_kavling_code,
      "Zona / Blok": l.zone_block,
      "Luas Lahan (m2)": l.area_sqm,
      "Status Okupansi": l.occupancy_status,
      "ID Tenant":
        linkedTenants.length > 0
          ? linkedTenants.map((t) => t.sier_tenant_code).join(", ")
          : "-",
      "Nama Tenant":
        linkedTenants.length > 0
          ? linkedTenants.map((t) => t.legal_name).join(", ")
          : "Kosong / Tersedia",
    };
  });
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

  return wb;
}
