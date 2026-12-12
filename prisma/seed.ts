import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import bcrypt from "bcryptjs";
import {
  ConflictType,
  Division,
  OccupancyStatus,
  Prisma,
  PrismaClient,
  Role,
  TenantStatus,
  UtilityType,
  ValidationStatus,
} from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { generateAuditHmac, verifyAuditHmac } from "../src/lib/audit";
import { DEFAULT_VALIDATION_RULE_SEEDS } from "../src/lib/validation-rules";

// Ensure root .env is loaded deterministically before reading connection & HMAC secrets
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, "../.env") });

const connectionString = process.env.DIRECT_URL ?? process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error(
    "Missing database connection string. Set DIRECT_URL or DATABASE_URL in .env."
  );
}

if (!process.env.AUDIT_HMAC_SECRET) {
  throw new Error(
    "Missing AUDIT_HMAC_SECRET in .env. Required to generate valid audit_logs HMAC-SHA256 signatures."
  );
}

const adapter = new PrismaPg({ connectionString });
const prisma = new PrismaClient({ adapter });

async function main() {
  console.log("Starting SIER-OneData pre-demo database seed...");

  // =========================================================================
  // 1. Seed 5 Official PIC Division Users (preserve existing IDs via email)
  // =========================================================================
  const defaultPasswordHash = await bcrypt.hash("SierOneData2026!", 10);

  const usersSeed = [
    {
      email: "admin.it@sier.id",
      full_name: "Budi Santoso (Admin Sistem IT)",
      role: Role.IT_ADMIN,
    },
    {
      email: "pic.bisnis@sier.id",
      full_name: "Rina Wijaya (PIC Divisi Bisnis & Pemasaran)",
      role: Role.BISNIS,
    },
    {
      email: "pic.aset@sier.id",
      full_name: "Hendra Pratama (PIC Divisi Manajemen Aset)",
      role: Role.ASET,
    },
    {
      email: "pic.utilitas@sier.id",
      full_name: "Agus Kurniawan (PIC Divisi Utilitas & Lingkungan)",
      role: Role.UTILITAS,
    },
    {
      email: "sekretariat@sier.id",
      full_name: "Dewi Lestari (Sekretariat Perusahaan / Auditor)",
      role: Role.SEKRETARIAT,
    },
  ];

  const officialEmails = usersSeed.map((u) => u.email);
  const usersByEmail = new Map<
    string,
    { id: string; email: string; full_name: string; role: Role }
  >();

  for (const userData of usersSeed) {
    const user = await prisma.user.upsert({
      where: { email: userData.email },
      update: {
        full_name: userData.full_name,
        role: userData.role,
        password_hash: defaultPasswordHash,
        is_active: true,
        set_password_token: null,
        set_password_expires: null,
      },
      create: {
        email: userData.email,
        full_name: userData.full_name,
        role: userData.role,
        password_hash: defaultPasswordHash,
        is_active: true,
      },
    });
    usersByEmail.set(user.email, {
      id: user.id,
      email: user.email,
      full_name: user.full_name,
      role: user.role,
    });
  }

  const picBisnis = usersByEmail.get("pic.bisnis@sier.id")!;
  const picAset = usersByEmail.get("pic.aset@sier.id")!;
  const picUtilitas = usersByEmail.get("pic.utilitas@sier.id")!;

  // =========================================================================
  // 2. Purge Legacy / Ad-Hoc Test Records in Strict FK Order
  // =========================================================================
  // Clearing dependent operational & log tables ensures no leftover legacy
  // kavlings (SIER-RKT-*), joke tenants, typo code mappings, duplicate meters,
  // vg-seed-* tickets, or stale HMAC rows remain from prior manual testing.
  await prisma.auditLog.deleteMany({});
  await prisma.validationGate.deleteMany({});
  await prisma.utilityRecord.deleteMany({});
  await prisma.codeMapping.deleteMany({});
  await prisma.locationOccupancy.deleteMany({});

  // Remove any non-official test user accounts now that audit_logs & validation_gates are cleared
  await prisma.user.deleteMany({
    where: { email: { notIn: officialEmails } },
  });

  // =========================================================================
  // 3. Seed 7 Professional Master Tenants (SIER-TNT-001 s.d. SIER-TNT-007)
  // =========================================================================
  const tenantsSeed = [
    {
      sier_tenant_code: "SIER-TNT-001",
      legal_name: "PT Nusantara Pangan Sejahtera",
      nib_npwp: "01.234.567.8-609.000",
      industry_sector: "Makanan & Minuman",
      status: TenantStatus.ACTIVE,
    },
    {
      sier_tenant_code: "SIER-TNT-002",
      legal_name: "PT Dingin Logistik Nusantara",
      nib_npwp: "02.345.678.9-614.000",
      industry_sector: "Logistik Rantai Dingin",
      status: TenantStatus.ACTIVE,
    },
    {
      sier_tenant_code: "SIER-TNT-003",
      legal_name: "PT Karya Logam Presisi",
      nib_npwp: "03.456.789.0-609.000",
      industry_sector: "Manufaktur Logam",
      status: TenantStatus.ACTIVE,
    },
    {
      sier_tenant_code: "SIER-TNT-004",
      legal_name: "PT Surya Kemasan Plastindo",
      nib_npwp: "04.567.890.1-609.000",
      industry_sector: "Kemasan Plastik Industri",
      status: TenantStatus.ACTIVE,
    },
    {
      sier_tenant_code: "SIER-TNT-005",
      legal_name: "PT Farma Medika Jatim",
      nib_npwp: "05.678.901.2-618.000",
      industry_sector: "Farmasi & Alat Kesehatan",
      status: TenantStatus.ACTIVE,
    },
    {
      sier_tenant_code: "SIER-TNT-006",
      legal_name: "PT Prima Komponen Otomotif",
      nib_npwp: "06.789.012.3-624.000",
      industry_sector: "Komponen Otomotif",
      status: TenantStatus.ACTIVE,
    },
    {
      sier_tenant_code: "SIER-TNT-007",
      legal_name: "PT Petrokimia Agrindo Raya",
      nib_npwp: "07.890.123.4-618.000",
      industry_sector: "Kimia & Agroindustri",
      status: TenantStatus.ACTIVE,
    },
  ];

  const canonicalTenantCodes = tenantsSeed.map((t) => t.sier_tenant_code);

  // Remove non-canonical / test tenants (e.g., ad-hoc test company names)
  await prisma.tenant.deleteMany({
    where: { sier_tenant_code: { notIn: canonicalTenantCodes } },
  });

  // Reset NIB temporarily to prevent unique constraint swaps across existing rows
  await prisma.tenant.updateMany({
    data: { nib_npwp: null },
  });

  const tenantsByCode = new Map<
    string,
    {
      id: string;
      sier_tenant_code: string;
      legal_name: string;
      nib_npwp: string | null;
      industry_sector: string;
      status: TenantStatus;
    }
  >();

  for (const tenantData of tenantsSeed) {
    const tenant = await prisma.tenant.upsert({
      where: { sier_tenant_code: tenantData.sier_tenant_code },
      update: {
        legal_name: tenantData.legal_name,
        nib_npwp: tenantData.nib_npwp,
        industry_sector: tenantData.industry_sector,
        status: tenantData.status,
      },
      create: tenantData,
    });
    tenantsByCode.set(tenant.sier_tenant_code, {
      id: tenant.id,
      sier_tenant_code: tenant.sier_tenant_code,
      legal_name: tenant.legal_name,
      nib_npwp: tenant.nib_npwp,
      industry_sector: tenant.industry_sector,
      status: tenant.status,
    });
  }

  const tenant1 = tenantsByCode.get("SIER-TNT-001")!; // PT Nusantara Pangan Sejahtera
  const tenant2 = tenantsByCode.get("SIER-TNT-002")!; // PT Dingin Logistik Nusantara
  const tenant3 = tenantsByCode.get("SIER-TNT-003")!; // PT Karya Logam Presisi
  const tenant4 = tenantsByCode.get("SIER-TNT-004")!; // PT Surya Kemasan Plastindo
  const tenant5 = tenantsByCode.get("SIER-TNT-005")!; // PT Farma Medika Jatim
  const tenant6 = tenantsByCode.get("SIER-TNT-006")!; // PT Prima Komponen Otomotif
  const tenant7 = tenantsByCode.get("SIER-TNT-007")!; // PT Petrokimia Agrindo Raya

  // =========================================================================
  // 4. Seed 9 Standardized Kavling Locations (K-01 s.d. K-09)
  //    K-01..K-05 OCCUPIED, K-06..K-09 VACANT (zero active occupancies/utilities)
  // =========================================================================
  const locationsSeed = [
    {
      sier_kavling_code: "K-01",
      zone_block: "Rungkut Blok A",
      area_sqm: 4500,
      occupancy_status: OccupancyStatus.OCCUPIED,
    },
    {
      sier_kavling_code: "K-02",
      zone_block: "Rungkut Blok A",
      area_sqm: 6400,
      occupancy_status: OccupancyStatus.OCCUPIED,
    },
    {
      sier_kavling_code: "K-03",
      zone_block: "Rungkut Blok B",
      area_sqm: 3600,
      occupancy_status: OccupancyStatus.OCCUPIED,
    },
    {
      sier_kavling_code: "K-04",
      zone_block: "Berbek Blok C",
      area_sqm: 5800,
      occupancy_status: OccupancyStatus.OCCUPIED,
    },
    {
      sier_kavling_code: "K-05",
      zone_block: "Berbek Blok C",
      area_sqm: 5200,
      occupancy_status: OccupancyStatus.OCCUPIED,
    },
    {
      sier_kavling_code: "K-06",
      zone_block: "Rungkut Blok B",
      area_sqm: 4000,
      occupancy_status: OccupancyStatus.VACANT,
    },
    {
      sier_kavling_code: "K-07",
      zone_block: "Berbek Blok C",
      area_sqm: 4800,
      occupancy_status: OccupancyStatus.VACANT,
    },
    {
      sier_kavling_code: "K-08",
      zone_block: "PIER Blok D",
      area_sqm: 6000,
      occupancy_status: OccupancyStatus.VACANT,
    },
    {
      sier_kavling_code: "K-09",
      zone_block: "PIER Blok D",
      area_sqm: 7500,
      occupancy_status: OccupancyStatus.VACANT,
    },
  ];

  const canonicalKavlingCodes = locationsSeed.map((l) => l.sier_kavling_code);

  // Purge legacy format kavlings (SIER-RKT-*, SIER-BER-*, SIER-PIER-*, etc.)
  await prisma.location.deleteMany({
    where: { sier_kavling_code: { notIn: canonicalKavlingCodes } },
  });

  const locationsByCode = new Map<
    string,
    { id: string; sier_kavling_code: string; zone_block: string }
  >();

  for (const locData of locationsSeed) {
    const location = await prisma.location.upsert({
      where: { sier_kavling_code: locData.sier_kavling_code },
      update: {
        zone_block: locData.zone_block,
        area_sqm: locData.area_sqm,
        occupancy_status: locData.occupancy_status,
      },
      create: locData,
    });
    locationsByCode.set(location.sier_kavling_code, {
      id: location.id,
      sier_kavling_code: location.sier_kavling_code,
      zone_block: location.zone_block,
    });
  }

  const locK01 = locationsByCode.get("K-01")!;
  const locK02 = locationsByCode.get("K-02")!;
  const locK03 = locationsByCode.get("K-03")!;
  const locK04 = locationsByCode.get("K-04")!;
  const locK05 = locationsByCode.get("K-05")!;

  // =========================================================================
  // 5. Seed LocationOccupancy Pivot (Many-to-Many)
  //    - K-01: PT Surya Kemasan Plastindo (PRIMARY) -> target of Multi-Tenant Gate
  //    - K-02: Multi-Tenant (PRIMARY + CO_TENANT with distinct contractNumber)
  //    - K-03: PT Prima Komponen Otomotif (PRIMARY)
  //    - K-04 & K-05: PT Karya Logam Presisi (PRIMARY + EXPANSION)
  //    - K-06..K-09: strictly VACANT (no LocationOccupancy rows)
  // =========================================================================
  const occupanciesSeed = [
    {
      key: "K01_PRIMARY",
      locationId: locK01.id,
      tenantId: tenant4.id,
      contractNumber: "KTR-2024-001",
      occupancyRole: "PRIMARY",
      status: "ACTIVE",
      startDate: new Date("2024-01-15T00:00:00.000Z"),
    },
    {
      key: "K02_PRIMARY",
      locationId: locK02.id,
      tenantId: tenant1.id,
      contractNumber: "KTR-2024-010",
      occupancyRole: "PRIMARY",
      status: "ACTIVE",
      startDate: new Date("2024-03-01T00:00:00.000Z"),
    },
    {
      key: "K02_COTENANT",
      locationId: locK02.id,
      tenantId: tenant2.id,
      contractNumber: "KTR-2025-044",
      occupancyRole: "CO_TENANT",
      status: "ACTIVE",
      startDate: new Date("2025-02-01T00:00:00.000Z"),
    },
    {
      key: "K03_PRIMARY",
      locationId: locK03.id,
      tenantId: tenant6.id,
      contractNumber: "KTR-2024-015",
      occupancyRole: "PRIMARY",
      status: "ACTIVE",
      startDate: new Date("2024-04-01T00:00:00.000Z"),
    },
    {
      key: "K04_PRIMARY",
      locationId: locK04.id,
      tenantId: tenant3.id,
      contractNumber: "KTR-2023-008",
      occupancyRole: "PRIMARY",
      status: "ACTIVE",
      startDate: new Date("2023-06-01T00:00:00.000Z"),
    },
    {
      key: "K05_EXPANSION",
      locationId: locK05.id,
      tenantId: tenant3.id,
      contractNumber: "KTR-2026-019",
      occupancyRole: "EXPANSION",
      status: "ACTIVE",
      startDate: new Date("2026-01-10T00:00:00.000Z"),
    },
  ];

  const occupanciesByKey = new Map<string, { id: string }>();

  for (const occ of occupanciesSeed) {
    const saved = await prisma.locationOccupancy.upsert({
      where: {
        locationId_tenantId_contractNumber: {
          locationId: occ.locationId,
          tenantId: occ.tenantId,
          contractNumber: occ.contractNumber,
        },
      },
      update: {
        occupancyRole: occ.occupancyRole,
        status: occ.status,
        startDate: occ.startDate,
      },
      create: {
        locationId: occ.locationId,
        tenantId: occ.tenantId,
        contractNumber: occ.contractNumber,
        occupancyRole: occ.occupancyRole,
        status: occ.status,
        startDate: occ.startDate,
      },
    });
    occupanciesByKey.set(occ.key, { id: saved.id });
  }

  const occK02CoTenant = occupanciesByKey.get("K02_COTENANT")!;

  // =========================================================================
  // 6. Seed Standardized 3-Division Code Mappings (T-0x, AST-0x, UT-0x)
  //    Aligned 100% with UI guidance across Bisnis, Aset, Utilitas & Gateway
  // =========================================================================
  const codeMappingsSeed = [
    // SIER-TNT-001: PT Nusantara Pangan Sejahtera
    {
      tenant_id: tenant1.id,
      division: Division.BISNIS,
      local_code: "T-01",
      local_name_alias: "PT Nusantara Pangan Sejahtera",
    },
    {
      tenant_id: tenant1.id,
      division: Division.ASET,
      local_code: "AST-01",
      local_name_alias: "NUSANTARA PANGAN SEJAHTERA PT",
    },
    {
      tenant_id: tenant1.id,
      division: Division.UTILITAS,
      local_code: "UT-01",
      local_name_alias: "Nusantara Pangan Rungkut",
    },
    // SIER-TNT-002: PT Dingin Logistik Nusantara
    {
      tenant_id: tenant2.id,
      division: Division.BISNIS,
      local_code: "T-02",
      local_name_alias: "PT Dingin Logistik Nusantara",
    },
    {
      tenant_id: tenant2.id,
      division: Division.ASET,
      local_code: "AST-02",
      local_name_alias: "DINGIN LOGISTIK NUSANTARA",
    },
    {
      tenant_id: tenant2.id,
      division: Division.UTILITAS,
      local_code: "UT-02",
      local_name_alias: "Dingin Logistik Cold Storage",
    },
    // SIER-TNT-003: PT Karya Logam Presisi
    {
      tenant_id: tenant3.id,
      division: Division.BISNIS,
      local_code: "T-03",
      local_name_alias: "PT Karya Logam Presisi",
    },
    {
      tenant_id: tenant3.id,
      division: Division.ASET,
      local_code: "AST-03",
      local_name_alias: "KARYA LOGAM PRESISI PT",
    },
    {
      tenant_id: tenant3.id,
      division: Division.UTILITAS,
      local_code: "UT-03",
      local_name_alias: "Karya Logam Berbek",
    },
    // SIER-TNT-004: PT Surya Kemasan Plastindo
    {
      tenant_id: tenant4.id,
      division: Division.BISNIS,
      local_code: "T-04",
      local_name_alias: "PT Surya Kemasan Plastindo",
    },
    {
      tenant_id: tenant4.id,
      division: Division.ASET,
      local_code: "AST-04",
      local_name_alias: "SURYA KEMASAN PLASTINDO",
    },
    {
      tenant_id: tenant4.id,
      division: Division.UTILITAS,
      local_code: "UT-04",
      local_name_alias: "Surya Kemasan Blok A",
    },
    // SIER-TNT-005: PT Farma Medika Jatim
    {
      tenant_id: tenant5.id,
      division: Division.BISNIS,
      local_code: "T-05",
      local_name_alias: "PT Farma Medika Jatim",
    },
    {
      tenant_id: tenant5.id,
      division: Division.ASET,
      local_code: "AST-05",
      local_name_alias: "FARMA MEDIKA JATIM PT",
    },
    {
      tenant_id: tenant5.id,
      division: Division.UTILITAS,
      local_code: "UT-05",
      local_name_alias: "Farma Medika Industri",
    },
    // SIER-TNT-006: PT Prima Komponen Otomotif
    {
      tenant_id: tenant6.id,
      division: Division.BISNIS,
      local_code: "T-06",
      local_name_alias: "PT Prima Komponen Otomotif",
    },
    {
      tenant_id: tenant6.id,
      division: Division.ASET,
      local_code: "AST-06",
      local_name_alias: "PRIMA KOMPONEN OTOMOTIF",
    },
    {
      tenant_id: tenant6.id,
      division: Division.UTILITAS,
      local_code: "UT-06",
      local_name_alias: "Prima Komponen Rungkut",
    },
    // SIER-TNT-007: PT Petrokimia Agrindo Raya
    {
      tenant_id: tenant7.id,
      division: Division.BISNIS,
      local_code: "T-07",
      local_name_alias: "PT Petrokimia Agrindo Raya",
    },
    {
      tenant_id: tenant7.id,
      division: Division.ASET,
      local_code: "AST-07",
      local_name_alias: "PETROKIMIA AGRINDO RAYA",
    },
    {
      tenant_id: tenant7.id,
      division: Division.UTILITAS,
      local_code: "UT-07",
      local_name_alias: "Petrokimia Agrindo",
    },
  ];

  for (const mapping of codeMappingsSeed) {
    await prisma.codeMapping.upsert({
      where: {
        division_local_code: {
          division: mapping.division,
          local_code: mapping.local_code,
        },
      },
      update: {
        tenant_id: mapping.tenant_id,
        local_name_alias: mapping.local_name_alias,
      },
      create: mapping,
    });
  }

  // =========================================================================
  // 7. Seed Master Utility Records (billing_period "2026-11")
  //    - Strictly ONLY on occupied kavlings (K-01..K-05), ZERO on K-06..K-09
  //    - Strict meter prefix consistency:
  //      WATER -> MTR-WTR-*, ELECTRICITY -> MTR-ELC-*, IPAL -> MTR-IPL-*
  // =========================================================================
  const utilityRecordsSeed = [
    // K-01: PT Surya Kemasan Plastindo (SIER-TNT-004)
    {
      tenant_id: tenant4.id,
      location_id: locK01.id,
      utility_type: UtilityType.ELECTRICITY,
      meter_number: "MTR-ELC-K01-01",
      monthly_usage: 36500.0,
      billing_period: "2026-11",
    },
    {
      tenant_id: tenant4.id,
      location_id: locK01.id,
      utility_type: UtilityType.IPAL,
      meter_number: "MTR-IPL-K01-01",
      monthly_usage: 940.2,
      billing_period: "2026-11",
    },
    // K-02: PT Nusantara Pangan Sejahtera (SIER-TNT-001 - PRIMARY)
    {
      tenant_id: tenant1.id,
      location_id: locK02.id,
      utility_type: UtilityType.WATER,
      meter_number: "MTR-WTR-K02-01",
      monthly_usage: 1850.5,
      billing_period: "2026-11",
    },
    {
      tenant_id: tenant1.id,
      location_id: locK02.id,
      utility_type: UtilityType.ELECTRICITY,
      meter_number: "MTR-ELC-K02-01",
      monthly_usage: 48200.0,
      billing_period: "2026-11",
    },
    {
      tenant_id: tenant1.id,
      location_id: locK02.id,
      utility_type: UtilityType.IPAL,
      meter_number: "MTR-IPL-K02-01",
      monthly_usage: 1120.4,
      billing_period: "2026-11",
    },
    // K-02: PT Dingin Logistik Nusantara (SIER-TNT-002 - CO_TENANT)
    {
      tenant_id: tenant2.id,
      location_id: locK02.id,
      utility_type: UtilityType.ELECTRICITY,
      meter_number: "MTR-ELC-K02-02",
      monthly_usage: 62400.0,
      billing_period: "2026-11",
    },
    // K-03: PT Prima Komponen Otomotif (SIER-TNT-006)
    {
      tenant_id: tenant6.id,
      location_id: locK03.id,
      utility_type: UtilityType.WATER,
      meter_number: "MTR-WTR-K03-01",
      monthly_usage: 890.0,
      billing_period: "2026-11",
    },
    {
      tenant_id: tenant6.id,
      location_id: locK03.id,
      utility_type: UtilityType.ELECTRICITY,
      meter_number: "MTR-ELC-K03-01",
      monthly_usage: 41800.0,
      billing_period: "2026-11",
    },
    // K-04: PT Karya Logam Presisi (SIER-TNT-003 - PRIMARY)
    {
      tenant_id: tenant3.id,
      location_id: locK04.id,
      utility_type: UtilityType.WATER,
      meter_number: "MTR-WTR-K04-01",
      monthly_usage: 1260.0,
      billing_period: "2026-11",
    },
    {
      tenant_id: tenant3.id,
      location_id: locK04.id,
      utility_type: UtilityType.ELECTRICITY,
      meter_number: "MTR-ELC-K04-01",
      monthly_usage: 54300.0,
      billing_period: "2026-11",
    },
    // K-05: PT Karya Logam Presisi (SIER-TNT-003 - EXPANSION)
    {
      tenant_id: tenant3.id,
      location_id: locK05.id,
      utility_type: UtilityType.ELECTRICITY,
      meter_number: "MTR-ELC-K05-01",
      monthly_usage: 24600.0,
      billing_period: "2026-11",
    },
  ];

  for (const record of utilityRecordsSeed) {
    await prisma.utilityRecord.upsert({
      where: {
        meter_number_billing_period: {
          meter_number: record.meter_number,
          billing_period: record.billing_period,
        },
      },
      update: {
        tenant_id: record.tenant_id,
        location_id: record.location_id,
        utility_type: record.utility_type,
        monthly_usage: record.monthly_usage,
      },
      create: record,
    });
  }

  // =========================================================================
  // 8. Seed Validation Gates for Live Demo (VG-2026-001 s.d. VG-2026-004)
  //    - VG-2026-001: PENDING MULTI_TENANT_KAVLING on K-01
  //    - VG-2026-002: PENDING DOUBLE_KAVLING on K-06 vs K-07 for SIER-TNT-007
  //    - VG-2026-003: PENDING DUPLICATE_TENANT name normalization for SIER-TNT-001
  //    - VG-2026-004: APPROVED FORMAT_MISMATCH history record (no raw JSON / NONE)
  // =========================================================================
  const validationGatesSeed = [
    {
      id: "VG-2026-001",
      submitted_by: picAset.id,
      source_division: Role.ASET,
      payload_json: {
        location_id: locK01.id,
        sier_kavling_code: "K-01",
        existing_tenant_id: tenant4.id,
        existing_tenant_code: tenant4.sier_tenant_code,
        existing_tenant_name: tenant4.legal_name,
        tenant_id: tenant5.id,
        proposed_tenant_code: tenant5.sier_tenant_code,
        proposed_tenant_name: tenant5.legal_name,
        contract_number: "KTR-2026-088",
        local_code: "AST-05",
      } satisfies Prisma.InputJsonObject,
      conflict_type: ConflictType.MULTI_TENANT_KAVLING,
      conflict_detail: `Kavling K-01 saat ini ditempati oleh ${tenant4.legal_name} (${tenant4.sier_tenant_code}). Pengajuan sewa bersama (Co-Tenant) masuk untuk ${tenant5.legal_name} (${tenant5.sier_tenant_code}) dengan nomor kontrak KTR-2026-088.`,
      status: ValidationStatus.PENDING,
      reviewed_by: null,
      reviewed_at: null,
    },
    {
      id: "VG-2026-002",
      submitted_by: picAset.id,
      source_division: Role.ASET,
      payload_json: {
        tenant_id: tenant7.id,
        sier_tenant_code: tenant7.sier_tenant_code,
        proposed_tenant_code: tenant7.sier_tenant_code,
        proposed_tenant_name: tenant7.legal_name,
        legal_name: tenant7.legal_name,
        sier_kavling_code: "K-06",
        contract_number: "KTR-2026-071",
        local_code: "AST-07",
        peers: [
          { divisi: "BISNIS", kodeLokal: "T-07", kodeKavling: "K-06" },
          { divisi: "ASET", kodeLokal: "AST-07", kodeKavling: "K-07" },
          { divisi: "UTILITAS", kodeLokal: "UT-07", kodeKavling: "K-06" },
        ],
      } satisfies Prisma.InputJsonObject,
      conflict_type: ConflictType.DOUBLE_KAVLING,
      conflict_detail: `Selisih pencatatan alokasi kavling untuk ${tenant7.legal_name} (${tenant7.sier_tenant_code}): Divisi Bisnis (T-07) & Utilitas (UT-07) mencatat Kavling K-06, sedangkan Divisi Aset (AST-07) mencatat Kavling K-07.`,
      status: ValidationStatus.PENDING,
      reviewed_by: null,
      reviewed_at: null,
    },
    {
      id: "VG-2026-003",
      submitted_by: picBisnis.id,
      source_division: Role.BISNIS,
      payload_json: {
        tenant_id: tenant1.id,
        local_code: "T-01",
        sier_tenant_code: tenant1.sier_tenant_code,
        legal_name: "Nusantara Pangan Sejahtera Cabang",
        nib_npwp: tenant1.nib_npwp,
        industry_sector: tenant1.industry_sector,
        sier_kavling_code: "K-02",
        contract_number: "KTR-2024-010",
      } satisfies Prisma.InputJsonObject,
      conflict_type: ConflictType.DUPLICATE_TENANT,
      conflict_detail: `Variasi penulisan 'Nusantara Pangan Sejahtera Cabang' (tanpa awalan PT & mengandung imbuhan bebas 'Cabang') terdeteksi merujuk pada entitas induk ${tenant1.sier_tenant_code} (${tenant1.legal_name}).`,
      status: ValidationStatus.PENDING,
      reviewed_by: null,
      reviewed_at: null,
    },
    {
      id: "VG-2026-004",
      submitted_by: picUtilitas.id,
      source_division: Role.UTILITAS,
      payload_json: {
        tenant_id: tenant3.id,
        sier_tenant_code: tenant3.sier_tenant_code,
        legal_name: tenant3.legal_name,
        local_code: "UT-03",
        sier_kavling_code: "K-04",
        utility_type: "WATER",
        meter_number: "MTR-WTR-K04-01",
        monthly_usage: 1260.0,
        billing_period: "2026-11",
      } satisfies Prisma.InputJsonObject,
      conflict_type: ConflictType.FORMAT_MISMATCH,
      conflict_detail: `Standarisasi alias lokal 'Karya Logam Berbek' (UT-03) ke entitas induk ${tenant3.legal_name} (${tenant3.sier_tenant_code}) beserta verifikasi meter air industri MTR-WTR-K04-01 di Kavling K-04.`,
      status: ValidationStatus.APPROVED,
      reviewed_by: picBisnis.id,
      reviewed_at: new Date("2026-11-20T09:15:00.000Z"),
    },
  ];

  for (const gate of validationGatesSeed) {
    await prisma.validationGate.upsert({
      where: { id: gate.id },
      update: {
        submitted_by: gate.submitted_by,
        source_division: gate.source_division,
        payload_json: gate.payload_json,
        conflict_type: gate.conflict_type,
        conflict_detail: gate.conflict_detail,
        status: gate.status,
        reviewed_by: gate.reviewed_by,
        reviewed_at: gate.reviewed_at,
      },
      create: gate,
    });
  }

  // =========================================================================
  // 9. Seed Audit Logs with Deterministic HMAC-SHA256 Signatures
  //    Signed & round-trip verified against src/lib/audit.ts (100% VALID)
  // =========================================================================
  const auditLogsSeed: Array<{
    id: string;
    actor_id: string;
    action: string;
    entity_type: string;
    entity_id: string;
    before_json: Prisma.InputJsonObject | null;
    after_json: Prisma.InputJsonObject | null;
    created_at: Date;
  }> = [
    {
      id: "AUD-2026-001",
      actor_id: picBisnis.id,
      action: "USER_PASSWORD_ACTIVATED",
      entity_type: "User",
      entity_id: picBisnis.id,
      before_json: {
        email: picBisnis.email,
        is_active: false,
      },
      after_json: {
        email: picBisnis.email,
        full_name: picBisnis.full_name,
        role: picBisnis.role,
        is_active: true,
      },
      created_at: new Date("2026-11-01T08:00:00.000Z"),
    },
    {
      id: "AUD-2026-002",
      actor_id: picBisnis.id,
      action: "TENANT_CREATED",
      entity_type: "Tenant",
      entity_id: tenant1.id,
      before_json: null,
      after_json: {
        sier_tenant_code: tenant1.sier_tenant_code,
        legal_name: tenant1.legal_name,
        nib_npwp: tenant1.nib_npwp,
        industry_sector: tenant1.industry_sector,
        status: tenant1.status,
      },
      created_at: new Date("2026-11-05T09:20:00.000Z"),
    },
    {
      id: "AUD-2026-003",
      actor_id: picAset.id,
      action: "LOCATION_ASSIGNED",
      entity_type: "Location",
      entity_id: locK02.id,
      before_json: {
        occupancy_status: OccupancyStatus.VACANT,
      },
      after_json: {
        sier_kavling_code: locK02.sier_kavling_code,
        occupancy_status: OccupancyStatus.OCCUPIED,
        tenant_id: tenant1.id,
        contractNumber: "KTR-2024-010",
        occupancyRole: "PRIMARY",
      },
      created_at: new Date("2026-11-10T10:15:00.000Z"),
    },
    {
      id: "AUD-2026-004",
      actor_id: picBisnis.id,
      action: "MULTI_TENANT_APPROVED",
      entity_type: "LocationOccupancy",
      entity_id: occK02CoTenant.id,
      before_json: {
        sier_kavling_code: "K-02",
        existing_tenant_code: tenant1.sier_tenant_code,
      },
      after_json: {
        sier_kavling_code: "K-02",
        sier_tenant_code: tenant2.sier_tenant_code,
        legal_name: tenant2.legal_name,
        occupancyRole: "CO_TENANT",
        contractNumber: "KTR-2025-044",
        resolutionNote:
          "Perjanjian sewa bersama fasilitas rantai dingin terverifikasi sah oleh Divisi Bisnis.",
      },
      created_at: new Date("2026-11-14T14:05:00.000Z"),
    },
    {
      id: "AUD-2026-005",
      actor_id: picBisnis.id,
      action: "VALIDATION_APPROVED",
      entity_type: "ValidationGate",
      entity_id: "VG-2026-004",
      before_json: {
        status: ValidationStatus.PENDING,
      },
      after_json: {
        status: ValidationStatus.APPROVED,
        reviewed_by: picBisnis.id,
        resolutionNote:
          "Standarisasi alias UT-03 ke PT Karya Logam Presisi dan sinkronisasi meter MTR-WTR-K04-01 disahkan.",
      },
      created_at: new Date("2026-11-20T09:15:00.000Z"),
    },
  ];

  for (const audit of auditLogsSeed) {
    const hmacPayload = {
      actor_id: audit.actor_id,
      action: audit.action,
      entity_type: audit.entity_type,
      entity_id: audit.entity_id,
      before_json: audit.before_json,
      after_json: audit.after_json,
    };

    const hmacHash = generateAuditHmac(hmacPayload);
    if (!verifyAuditHmac(hmacPayload, hmacHash)) {
      throw new Error(
        `Pre-insert HMAC verification failed for seed audit log ${audit.id}`
      );
    }

    await prisma.auditLog.upsert({
      where: { id: audit.id },
      update: {
        actor_id: audit.actor_id,
        action: audit.action,
        entity_type: audit.entity_type,
        entity_id: audit.entity_id,
        before_json: audit.before_json ?? Prisma.DbNull,
        after_json: audit.after_json ?? Prisma.DbNull,
        hmac_hash: hmacHash,
        created_at: audit.created_at,
      },
      create: {
        id: audit.id,
        actor_id: audit.actor_id,
        action: audit.action,
        entity_type: audit.entity_type,
        entity_id: audit.entity_id,
        before_json: audit.before_json ?? Prisma.DbNull,
        after_json: audit.after_json ?? Prisma.DbNull,
        hmac_hash: hmacHash,
        created_at: audit.created_at,
      },
    });
  }

  // Post-insert round-trip check matching src/lib/mappers.ts -> toAuditLogDTO
  const storedAuditLogs = await prisma.auditLog.findMany();
  for (const row of storedAuditLogs) {
    const roundTripValid = verifyAuditHmac(
      {
        actor_id: row.actor_id,
        action: row.action,
        entity_type: row.entity_type,
        entity_id: row.entity_id,
        before_json: (row.before_json ?? null) as Record<string, unknown> | null,
        after_json: (row.after_json ?? null) as Record<string, unknown> | null,
      },
      row.hmac_hash
    );
    if (!roundTripValid) {
      throw new Error(
        `Database round-trip HMAC verification failed for audit_log ${row.id}`
      );
    }
  }

  const [
    userCount,
    tenantCount,
    locationCount,
    occupancyCount,
    codeMappingCount,
    utilityRecordCount,
    validationGateCount,
    auditLogCount,
    validationRuleCount,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.tenant.count(),
    prisma.location.count(),
    prisma.locationOccupancy.count(),
    prisma.codeMapping.count(),
    prisma.utilityRecord.count(),
    prisma.validationGate.count(),
    prisma.auditLog.count(),
    (async () => {
      for (const rule of DEFAULT_VALIDATION_RULE_SEEDS) {
        await prisma.validationRule.upsert({
          where: { code: rule.code },
          update: {
            name: rule.name,
            target_schema: rule.target_schema,
            rule_type: rule.rule_type,
            pattern: rule.pattern,
            description: rule.description,
            is_active: rule.is_active,
            is_locked: rule.is_locked,
          },
          create: rule,
        });
      }
      return prisma.validationRule.count();
    })(),
  ]);

  console.log("SIER-OneData pre-demo seed completed successfully:");
  console.log(`- users: ${userCount}`);
  console.log(`- tenants: ${tenantCount}`);
  console.log(`- locations: ${locationCount} (K-01 s.d. K-09)`);
  console.log(`- location_occupancies: ${occupancyCount}`);
  console.log(`- code_mappings: ${codeMappingCount} (T-0x, AST-0x, UT-0x)`);
  console.log(`- utility_records: ${utilityRecordCount}`);
  console.log(`- validation_gates: ${validationGateCount} (VG-2026-001..004)`);
  console.log(`- validation_rules: ${validationRuleCount}`);
  console.log(
    `- audit_logs: ${auditLogCount} (${auditLogCount}/${auditLogCount} round-trip HMAC-SHA256 verified VALID)`
  );
}

main()
  .catch((error) => {
    console.error("Error seeding SIER-OneData database:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
