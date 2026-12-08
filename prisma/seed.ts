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

  // 1. Seed 5 PIC Division Users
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

  const usersByEmail = new Map<string, { id: string; email: string; role: Role }>();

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
    usersByEmail.set(user.email, { id: user.id, email: user.email, role: user.role });
  }

  const adminIt = usersByEmail.get("admin.it@sier.id")!;
  const picBisnis = usersByEmail.get("pic.bisnis@sier.id")!;
  const picAset = usersByEmail.get("pic.aset@sier.id")!;
  const picUtilitas = usersByEmail.get("pic.utilitas@sier.id")!;

  // 2. Seed 5 Master Tenants (SIER-TNT-001 s/d SIER-TNT-005)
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
      legal_name: "PT Surya Kemasan Plastindo",
      nib_npwp: "02.345.678.9-609.000",
      industry_sector: "Kemasan Plastik",
      status: TenantStatus.ACTIVE,
    },
    {
      sier_tenant_code: "SIER-TNT-003",
      legal_name: "PT Farma Medika Jatim",
      nib_npwp: "03.456.789.0-614.000",
      industry_sector: "Farmasi",
      status: TenantStatus.ACTIVE,
    },
    {
      sier_tenant_code: "SIER-TNT-004",
      legal_name: "PT Dingin Logistik Nusantara",
      nib_npwp: "04.567.890.1-624.000",
      industry_sector: "Logistik Dingin",
      status: TenantStatus.ACTIVE,
    },
    {
      sier_tenant_code: "SIER-TNT-005",
      legal_name: "PT Prima Komponen Otomotif",
      nib_npwp: "05.678.901.2-624.000",
      industry_sector: "Otomotif Komponen",
      status: TenantStatus.ACTIVE,
    },
  ];

  const tenantsByCode = new Map<
    string,
    { id: string; sier_tenant_code: string; legal_name: string; status: TenantStatus }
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
      status: tenant.status,
    });
  }

  const tenant1 = tenantsByCode.get("SIER-TNT-001")!;
  const tenant2 = tenantsByCode.get("SIER-TNT-002")!;
  const tenant3 = tenantsByCode.get("SIER-TNT-003")!;
  const tenant4 = tenantsByCode.get("SIER-TNT-004")!;
  const tenant5 = tenantsByCode.get("SIER-TNT-005")!;

  // 3. Seed 6 Kavling Locations (4 OCCUPIED, 1 RESERVED, 1 VACANT)
  const locationsSeed = [
    {
      sier_kavling_code: "SIER-RKT-A01",
      zone_block: "Rungkut Blok A",
      area_sqm: 4500,
      occupancy_status: OccupancyStatus.OCCUPIED,
      tenant_id: tenant1.id,
    },
    {
      sier_kavling_code: "SIER-RKT-A02",
      zone_block: "Rungkut Blok A",
      area_sqm: 3200,
      occupancy_status: OccupancyStatus.OCCUPIED,
      tenant_id: tenant2.id,
    },
    {
      sier_kavling_code: "SIER-RKT-B04",
      zone_block: "Rungkut Blok B",
      area_sqm: 5800,
      occupancy_status: OccupancyStatus.OCCUPIED,
      tenant_id: tenant3.id,
    },
    {
      sier_kavling_code: "SIER-BER-C01",
      zone_block: "Berbek Blok C",
      area_sqm: 6400,
      occupancy_status: OccupancyStatus.OCCUPIED,
      tenant_id: tenant4.id,
    },
    {
      sier_kavling_code: "SIER-PIER-D02",
      zone_block: "PIER Blok D",
      area_sqm: 7500,
      occupancy_status: OccupancyStatus.RESERVED,
      tenant_id: tenant5.id,
    },
    {
      sier_kavling_code: "SIER-PIER-D05",
      zone_block: "PIER Blok D",
      area_sqm: 5000,
      occupancy_status: OccupancyStatus.VACANT,
      tenant_id: null,
    },
  ];

  const locationsByCode = new Map<string, { id: string; sier_kavling_code: string }>();

  for (const locData of locationsSeed) {
    const location = await prisma.location.upsert({
      where: { sier_kavling_code: locData.sier_kavling_code },
      update: {
        zone_block: locData.zone_block,
        area_sqm: locData.area_sqm,
        occupancy_status: locData.occupancy_status,
        tenant_id: locData.tenant_id,
      },
      create: locData,
    });
    locationsByCode.set(location.sier_kavling_code, {
      id: location.id,
      sier_kavling_code: location.sier_kavling_code,
    });
  }

  const locRktA01 = locationsByCode.get("SIER-RKT-A01")!;
  const locRktA02 = locationsByCode.get("SIER-RKT-A02")!;
  const locRktB04 = locationsByCode.get("SIER-RKT-B04")!;
  const locBerC01 = locationsByCode.get("SIER-BER-C01")!;

  // 4. Seed 9 Code Mappings (demonstrating cross-division data silo naming variations)
  const codeMappingsSeed = [
    // Tenant 1: PT Nusantara Pangan Sejahtera Tbk
    {
      tenant_id: tenant1.id,
      division: Division.BISNIS,
      local_code: "CRM-NPS-001",
      local_name_alias: "PT. Nusantara Pangan Sejahtera Tbk",
    },
    {
      tenant_id: tenant1.id,
      division: Division.ASET,
      local_code: "AST-RKT-A01-01",
      local_name_alias: "PT NUSANTARA PANGAN",
    },
    {
      tenant_id: tenant1.id,
      division: Division.UTILITAS,
      local_code: "UTL-NPS-101",
      local_name_alias: "Nusantara Pangan Ind.",
    },
    // Tenant 2: PT Surya Kemasan Plastindo
    {
      tenant_id: tenant2.id,
      division: Division.BISNIS,
      local_code: "CRM-SKP-002",
      local_name_alias: "PT. Surya Kemasan Plastindo",
    },
    {
      tenant_id: tenant2.id,
      division: Division.ASET,
      local_code: "AST-RKT-A02-02",
      local_name_alias: "SURYA KEMASAN PLSTK",
    },
    {
      tenant_id: tenant2.id,
      division: Division.UTILITAS,
      local_code: "UTL-SKP-102",
      local_name_alias: "Surya Kemasan Rungkut",
    },
    // Tenant 3: PT Farma Medika Jatim
    {
      tenant_id: tenant3.id,
      division: Division.BISNIS,
      local_code: "CRM-FMJ-003",
      local_name_alias: "PT Farma Medika Jatim",
    },
    {
      tenant_id: tenant3.id,
      division: Division.ASET,
      local_code: "AST-RKT-B04-03",
      local_name_alias: "FARMA MEDIKA JATIM PT",
    },
    {
      tenant_id: tenant3.id,
      division: Division.UTILITAS,
      local_code: "UTL-FMJ-103",
      local_name_alias: "Farma Medika Ind.",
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

  // 5. Seed 6 Utility Records for billing_period "2026-11"
  const utilityRecordsSeed = [
    {
      tenant_id: tenant1.id,
      location_id: locRktA01.id,
      utility_type: UtilityType.WATER,
      meter_number: "MTR-WTR-RKT-A01",
      monthly_usage: 1850.5,
      billing_period: "2026-11",
    },
    {
      tenant_id: tenant1.id,
      location_id: locRktA01.id,
      utility_type: UtilityType.ELECTRICITY,
      meter_number: "MTR-ELC-RKT-A01",
      monthly_usage: 48200.0,
      billing_period: "2026-11",
    },
    {
      tenant_id: tenant2.id,
      location_id: locRktA02.id,
      utility_type: UtilityType.IPAL,
      meter_number: "MTR-IPL-RKT-A02",
      monthly_usage: 940.2,
      billing_period: "2026-11",
    },
    {
      tenant_id: tenant3.id,
      location_id: locRktB04.id,
      utility_type: UtilityType.WATER,
      meter_number: "MTR-WTR-RKT-B04",
      monthly_usage: 1260.0,
      billing_period: "2026-11",
    },
    {
      tenant_id: tenant3.id,
      location_id: locRktB04.id,
      utility_type: UtilityType.IPAL,
      meter_number: "MTR-IPL-RKT-B04",
      monthly_usage: 615.8,
      billing_period: "2026-11",
    },
    {
      tenant_id: tenant4.id,
      location_id: locBerC01.id,
      utility_type: UtilityType.ELECTRICITY,
      meter_number: "MTR-ELC-BER-C01",
      monthly_usage: 73450.5,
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

  // 6. Seed 3 Validation Gates with deterministic IDs
  const validationGatesSeed = [
    {
      id: "vg-seed-001",
      submitted_by: picBisnis.id,
      source_division: Role.BISNIS,
      payload_json: {
        local_code: "CRM-NPS-NEW",
        legal_name: "PT. NUSANTARA PANGAN SEJAHTERA",
        nib_npwp: "01.234.567.8-609.000",
        industry_sector: "Makanan & Minuman",
        sier_kavling_code: "SIER-RKT-A01",
      } satisfies Prisma.InputJsonObject,
      conflict_type: ConflictType.DUPLICATE_TENANT,
      conflict_detail:
        "Variasi nama 'PT. NUSANTARA PANGAN SEJAHTERA' dan NIB/NPWP cocok dengan master tenant SIER-TNT-001 (PT Nusantara Pangan Sejahtera Tbk).",
      status: ValidationStatus.PENDING,
      reviewed_by: null,
      reviewed_at: null,
    },
    {
      id: "vg-seed-002",
      submitted_by: picAset.id,
      source_division: Role.ASET,
      payload_json: {
        sier_kavling_code: "SIER-RKT-A01",
        proposed_tenant_code: "SIER-TNT-005",
        proposed_tenant_name: "PT Prima Komponen Otomotif",
        requested_occupancy_status: "OCCUPIED",
        contract_ref: "SPK-ASET-2026-118",
      } satisfies Prisma.InputJsonObject,
      conflict_type: ConflictType.DOUBLE_KAVLING,
      conflict_detail:
        "Kavling SIER-RKT-A01 sudah berstatus OCCUPIED oleh tenant SIER-TNT-001 (PT Nusantara Pangan Sejahtera Tbk).",
      status: ValidationStatus.PENDING,
      reviewed_by: null,
      reviewed_at: null,
    },
    {
      id: "vg-seed-003",
      submitted_by: picUtilitas.id,
      source_division: Role.UTILITAS,
      payload_json: {
        sier_tenant_code: "SIER-TNT-004",
        sier_kavling_code: "SIER-BER-C01",
        utility_type: "ELECTRICITY",
        meter_number: "MTR-ELC-BER-C01",
        monthly_usage: 73450.5,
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

  // 7. Seed 3 Audit Logs with real HMAC-SHA256 hashes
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
      actor_id: adminIt.id,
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
      entity_id: locRktA01.id,
      before_json: {
        occupancy_status: OccupancyStatus.VACANT,
        tenant_id: null,
      },
      after_json: {
        sier_kavling_code: locRktA01.sier_kavling_code,
        occupancy_status: OccupancyStatus.OCCUPIED,
        tenant_id: tenant1.id,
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
      throw new Error(`HMAC verification failed for seed audit log ${audit.id}`);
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
    codeMappingCount,
    utilityRecordCount,
    validationGateCount,
    auditLogCount,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.tenant.count(),
    prisma.location.count(),
    prisma.codeMapping.count(),
    prisma.utilityRecord.count(),
    prisma.validationGate.count(),
    prisma.auditLog.count(),
  ]);

  console.log("SIER-OneData seed completed successfully:");
  console.log(`- users: ${userCount}`);
  console.log(`- tenants: ${tenantCount}`);
  console.log(`- locations: ${locationCount}`);
  console.log(`- code_mappings: ${codeMappingCount}`);
  console.log(`- utility_records: ${utilityRecordCount}`);
  console.log(`- validation_gates: ${validationGateCount}`);
  console.log(`- audit_logs: ${auditLogCount} (all HMAC-SHA256 verified VALID)`);
}

main()
  .catch((error) => {
    console.error("Error seeding SIER-OneData database:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
