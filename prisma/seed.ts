import "dotenv/config";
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

const connectionString = process.env.DIRECT_URL ?? process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error(
    "Missing database connection string. Set DIRECT_URL or DATABASE_URL in .env."
  );
}

const adapter = new PrismaPg({ connectionString });
const prisma = new PrismaClient({ adapter });

async function main() {
  console.log("Starting SIER-OneData database seed...");

  // 1. Seed 5 Official PIC Division Users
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

  const usersByEmail = new Map<
    string,
    { id: string; email: string; role: Role }
  >();

  for (const userData of usersSeed) {
    const user = await prisma.user.upsert({
      where: { email: userData.email },
      update: {
        full_name: userData.full_name,
        role: userData.role,
        password_hash: defaultPasswordHash,
        is_active: true,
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
      role: user.role,
    });
  }

  const adminIt = usersByEmail.get("admin.it@sier.id")!;
  const picBisnis = usersByEmail.get("pic.bisnis@sier.id")!;
  const picAset = usersByEmail.get("pic.aset@sier.id")!;
  const picUtilitas = usersByEmail.get("pic.utilitas@sier.id")!;

  // 2. Seed 6 Master Tenants (SIER-TNT-001 s/d SIER-TNT-006)
  const tenantsSeed = [
    {
      sier_tenant_code: "SIER-TNT-001",
      legal_name: "PT Nusantara Pangan Sejahtera Tbk",
      nib_npwp: "01.234.567.8-609.000",
      industry_sector: "Makanan & Minuman",
      status: TenantStatus.ACTIVE,
    },
    {
      sier_tenant_code: "SIER-TNT-002",
      legal_name: "PT Logistik Dingin Nusantara",
      nib_npwp: "02.345.678.9-624.000",
      industry_sector: "Logistik Dingin",
      status: TenantStatus.ACTIVE,
    },
    {
      sier_tenant_code: "SIER-TNT-003",
      legal_name: "PT Karya Logam",
      nib_npwp: "03.456.789.0-609.000",
      industry_sector: "Manufaktur Logam",
      status: TenantStatus.ACTIVE,
    },
    {
      sier_tenant_code: "SIER-TNT-004",
      legal_name: "PT Surya Kemasan Plastindo",
      nib_npwp: "04.567.890.1-609.000",
      industry_sector: "Kemasan Plastik",
      status: TenantStatus.ACTIVE,
    },
    {
      sier_tenant_code: "SIER-TNT-005",
      legal_name: "PT Farma Medika Jatim",
      nib_npwp: "05.678.901.2-614.000",
      industry_sector: "Farmasi",
      status: TenantStatus.ACTIVE,
    },
    {
      sier_tenant_code: "SIER-TNT-006",
      legal_name: "PT Prima Komponen Otomotif",
      nib_npwp: "06.789.012.3-624.000",
      industry_sector: "Otomotif Komponen",
      status: TenantStatus.ACTIVE,
    },
  ];

  const tenantsByCode = new Map<
    string,
    {
      id: string;
      sier_tenant_code: string;
      legal_name: string;
      nib_npwp: string | null;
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
      status: tenant.status,
    });
  }

  const tenant1 = tenantsByCode.get("SIER-TNT-001")!; // PT Nusantara Pangan Sejahtera Tbk
  const tenant2 = tenantsByCode.get("SIER-TNT-002")!; // PT Logistik Dingin Nusantara
  const tenant3 = tenantsByCode.get("SIER-TNT-003")!; // PT Karya Logam
  const tenant4 = tenantsByCode.get("SIER-TNT-004")!; // PT Surya Kemasan Plastindo
  const tenant5 = tenantsByCode.get("SIER-TNT-005")!; // PT Farma Medika Jatim
  const tenant6 = tenantsByCode.get("SIER-TNT-006")!; // PT Prima Komponen Otomotif

  // 3. Seed 6 Kavling Locations (K-01..K-05 OCCUPIED, K-06 VACANT)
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
      area_sqm: 3200,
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
      zone_block: "PIER Blok D",
      area_sqm: 5000,
      occupancy_status: OccupancyStatus.VACANT,
    },
  ];

  const locationsByCode = new Map<
    string,
    { id: string; sier_kavling_code: string }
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
    });
  }

  const locK01 = locationsByCode.get("K-01")!;
  const locK02 = locationsByCode.get("K-02")!;
  const locK03 = locationsByCode.get("K-03")!;
  const locK04 = locationsByCode.get("K-04")!;
  const locK05 = locationsByCode.get("K-05")!;

  // 4. Seed LocationOccupancy pivot rows (Many-to-Many Scenarios 1 & 2 + baseline)
  const occupanciesSeed = [
    // Baseline K-01 occupied by PT Surya Kemasan Plastindo (subject of PENDING MULTI_TENANT_KAVLING claim in ValidationGate)
    {
      locationId: locK01.id,
      tenantId: tenant4.id,
      contractNumber: "KTR-2024-001",
      occupancyRole: "PRIMARY",
      status: "ACTIVE",
      startDate: new Date("2024-01-15T00:00:00.000Z"),
    },
    // Scenario 1: 1 Kavling > 1 Tenant (K-02 shared by PT Nusantara Pangan Sejahtera Tbk & PT Logistik Dingin Nusantara)
    {
      locationId: locK02.id,
      tenantId: tenant1.id,
      contractNumber: "KTR-2024-010",
      occupancyRole: "PRIMARY",
      status: "ACTIVE",
      startDate: new Date("2024-03-01T00:00:00.000Z"),
    },
    {
      locationId: locK02.id,
      tenantId: tenant2.id,
      contractNumber: "KTR-2025-044",
      occupancyRole: "CO_TENANT",
      status: "ACTIVE",
      startDate: new Date("2025-02-01T00:00:00.000Z"),
    },
    // Baseline K-03 occupied by PT Prima Komponen Otomotif
    {
      locationId: locK03.id,
      tenantId: tenant6.id,
      contractNumber: "KTR-2024-015",
      occupancyRole: "PRIMARY",
      status: "ACTIVE",
      startDate: new Date("2024-04-01T00:00:00.000Z"),
    },
    // Scenario 2: 1 Tenant > 1 Kavling (PT Karya Logam occupies K-04 PRIMARY & K-05 EXPANSION)
    {
      locationId: locK04.id,
      tenantId: tenant3.id,
      contractNumber: "KTR-2023-008",
      occupancyRole: "PRIMARY",
      status: "ACTIVE",
      startDate: new Date("2023-06-01T00:00:00.000Z"),
    },
    {
      locationId: locK05.id,
      tenantId: tenant3.id,
      contractNumber: "KTR-2026-019",
      occupancyRole: "EXPANSION",
      status: "ACTIVE",
      startDate: new Date("2026-01-10T00:00:00.000Z"),
    },
  ];

  for (const occ of occupanciesSeed) {
    await prisma.locationOccupancy.upsert({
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
      create: occ,
    });
  }

  // 5. Seed Code Mappings across 3 operational divisions (T-xx, AST-xx, UT-xx)
  const codeMappingsSeed = [
    {
      tenant_id: tenant1.id,
      division: Division.BISNIS,
      local_code: "T-01",
      local_name_alias: "PT. Nusantara Pangan Sejahtera Tbk",
    },
    {
      tenant_id: tenant1.id,
      division: Division.ASET,
      local_code: "AST-01",
      local_name_alias: "PT NUSANTARA PANGAN",
    },
    {
      tenant_id: tenant1.id,
      division: Division.UTILITAS,
      local_code: "UT-01",
      local_name_alias: "Nusantara Pangan Ind.",
    },
    {
      tenant_id: tenant2.id,
      division: Division.BISNIS,
      local_code: "T-02",
      local_name_alias: "PT Logistik Dingin Nusantara",
    },
    {
      tenant_id: tenant2.id,
      division: Division.ASET,
      local_code: "AST-02",
      local_name_alias: "LOGISTIK DINGIN NUSANTARA",
    },
    {
      tenant_id: tenant2.id,
      division: Division.UTILITAS,
      local_code: "UT-02",
      local_name_alias: "Logistik Dingin",
    },
    {
      tenant_id: tenant3.id,
      division: Division.BISNIS,
      local_code: "T-03",
      local_name_alias: "PT Karya Logam",
    },
    {
      tenant_id: tenant3.id,
      division: Division.ASET,
      local_code: "AST-03",
      local_name_alias: "KARYA LOGAM PT",
    },
    {
      tenant_id: tenant3.id,
      division: Division.UTILITAS,
      local_code: "UT-03",
      local_name_alias: "Karya Logam Ind.",
    },
    {
      tenant_id: tenant4.id,
      division: Division.BISNIS,
      local_code: "T-04",
      local_name_alias: "PT. Surya Kemasan Plastindo",
    },
    {
      tenant_id: tenant4.id,
      division: Division.ASET,
      local_code: "AST-04",
      local_name_alias: "SURYA KEMASAN PLSTK",
    },
    {
      tenant_id: tenant4.id,
      division: Division.UTILITAS,
      local_code: "UT-04",
      local_name_alias: "Surya Kemasan Rungkut",
    },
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
      local_name_alias: "Farma Medika Ind.",
    },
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
      local_name_alias: "PRIMA KOMPONEN",
    },
    {
      tenant_id: tenant6.id,
      division: Division.UTILITAS,
      local_code: "UT-06",
      local_name_alias: "Prima Komponen Oto",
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

  // 6. Seed 6 Utility Records for billing_period "2026-11"
  const utilityRecordsSeed = [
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
      tenant_id: tenant2.id,
      location_id: locK02.id,
      utility_type: UtilityType.ELECTRICITY,
      meter_number: "MTR-ELC-K02-02",
      monthly_usage: 39450.5,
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

  // 7. Seed Validation Gates including Scenario 3 (PENDING claim on occupied K-01 by different company)
  const validationGatesSeed = [
    {
      id: "vg-seed-multi-001",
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
      conflict_detail: `Kavling K-01 saat ini ditempati oleh ${tenant4.legal_name}. Pengajuan baru masuk untuk ${tenant5.legal_name}.`,
      status: ValidationStatus.PENDING,
      reviewed_by: null,
      reviewed_at: null,
    },
    {
      id: "vg-seed-001",
      submitted_by: picBisnis.id,
      source_division: Role.BISNIS,
      payload_json: {
        local_code: "T-01-ALT",
        sier_tenant_code: tenant1.sier_tenant_code,
        legal_name: "Nusantara Pangan Sejahtera Tbk Cabang",
        nib_npwp: tenant1.nib_npwp,
        industry_sector: "Makanan & Minuman",
        sier_kavling_code: "K-02",
      } satisfies Prisma.InputJsonObject,
      conflict_type: ConflictType.DUPLICATE_TENANT,
      conflict_detail: `Variasi nama 'Nusantara Pangan Sejahtera Tbk Cabang' cocok dengan master tenant ${tenant1.sier_tenant_code} (${tenant1.legal_name}).`,
      status: ValidationStatus.PENDING,
      reviewed_by: null,
      reviewed_at: null,
    },
    {
      id: "vg-seed-003",
      submitted_by: picUtilitas.id,
      source_division: Role.UTILITAS,
      payload_json: {
        sier_tenant_code: tenant3.sier_tenant_code,
        sier_kavling_code: "K-04",
        utility_type: "WATER",
        meter_number: "MTR-WTR-K04-01",
        monthly_usage: 1260.0,
        billing_period: "2026-11",
      } satisfies Prisma.InputJsonObject,
      conflict_type: ConflictType.NONE,
      conflict_detail: null,
      status: ValidationStatus.APPROVED,
      reviewed_by: adminIt.id,
      reviewed_at: new Date("2026-11-15T08:30:00.000Z"),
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

  // 8. Seed Audit Logs with real HMAC-SHA256 hashes
  const auditLogsSeed: Array<{
    id: string;
    actor_id: string;
    action: string;
    entity_type: string;
    entity_id: string;
    before_json: Prisma.InputJsonObject | null;
    after_json: Prisma.InputJsonObject | null;
  }> = [
    {
      id: "aud-seed-001",
      actor_id: picBisnis.id,
      action: "TENANT_CREATED",
      entity_type: "Tenant",
      entity_id: tenant1.id,
      before_json: null,
      after_json: {
        sier_tenant_code: tenant1.sier_tenant_code,
        legal_name: tenant1.legal_name,
        status: tenant1.status,
      },
    },
    {
      id: "aud-seed-002",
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
    },
    {
      id: "aud-seed-003",
      actor_id: adminIt.id,
      action: "VALIDATION_APPROVED",
      entity_type: "ValidationGate",
      entity_id: "vg-seed-003",
      before_json: {
        status: ValidationStatus.PENDING,
      },
      after_json: {
        status: ValidationStatus.APPROVED,
        reviewed_by: adminIt.id,
      },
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
        `HMAC verification failed for seed audit log ${audit.id}`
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
      },
    });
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
  ] = await Promise.all([
    prisma.user.count(),
    prisma.tenant.count(),
    prisma.location.count(),
    prisma.locationOccupancy.count(),
    prisma.codeMapping.count(),
    prisma.utilityRecord.count(),
    prisma.validationGate.count(),
    prisma.auditLog.count(),
  ]);

  console.log("SIER-OneData seed completed successfully:");
  console.log(`- users: ${userCount}`);
  console.log(`- tenants: ${tenantCount}`);
  console.log(`- locations: ${locationCount}`);
  console.log(`- location_occupancies: ${occupancyCount}`);
  console.log(`- code_mappings: ${codeMappingCount}`);
  console.log(`- utility_records: ${utilityRecordCount}`);
  console.log(`- validation_gates: ${validationGateCount}`);
  console.log(
    `- audit_logs: ${auditLogCount} (all HMAC-SHA256 verified VALID)`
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
