import {
  ConflictType,
  Division,
  OccupancyStatus,
  Prisma,
  Role,
  UtilityType,
} from "@prisma/client";
import { canonicalizeCompanyName } from "@/lib/validationEngine";
import {
  ensureDefaultUtilityRecordInTx,
  isUtilityLocalCode,
  resolveCodeMappingDivision,
  resolveRowIsActive,
  resolveTenantStatusFromRow,
} from "@/lib/utility-defaults";
import type { OccupancyRole } from "@/types/api";

export interface ValidationPromotionSummary {
  tenant_code: string | null;
  kavling_code: string | null;
  occupancy_id: string | null;
  contract_number: string | null;
  mappings_upserted: number;
  utility_meter: string | null;
}

interface ValidationPeerPayload {
  divisi?: unknown;
  kodeLokal?: unknown;
  kodeKavling?: unknown;
}

const VALID_DIVISIONS: readonly Division[] = ["BISNIS", "ASET", "UTILITAS"];
const VALID_OCCUPANCY: readonly OccupancyStatus[] = [
  "OCCUPIED",
  "VACANT",
  "RESERVED",
];
const VALID_UTILITY_TYPES: readonly UtilityType[] = [
  "WATER",
  "ELECTRICITY",
  "IPAL",
];

function readString(
  payload: Record<string, unknown>,
  keys: string[]
): string | undefined {
  for (const key of keys) {
    const val = payload[key];
    if (typeof val === "string" && val.trim() !== "") {
      return val.trim();
    }
  }
  return undefined;
}

function asDivision(value: unknown): Division | null {
  if (typeof value !== "string") return null;
  const upper = value.trim().toUpperCase() as Division;
  return VALID_DIVISIONS.includes(upper) ? upper : null;
}

function asOccupancy(value: string | undefined): OccupancyStatus | null {
  if (!value) return null;
  const upper = value.trim().toUpperCase() as OccupancyStatus;
  return VALID_OCCUPANCY.includes(upper) ? upper : null;
}

function asUtilityType(value: string | undefined): UtilityType | null {
  if (!value) return null;
  const upper = value.trim().toUpperCase() as UtilityType;
  return VALID_UTILITY_TYPES.includes(upper) ? upper : null;
}

async function generateNextTenantCode(
  tx: Prisma.TransactionClient
): Promise<string> {
  let index = (await tx.tenant.count()) + 1;
  while (true) {
    const candidate = `SIER-TNT-${String(index).padStart(3, "0")}`;
    const exists = await tx.tenant.findUnique({
      where: { sier_tenant_code: candidate },
      select: { id: true },
    });
    if (!exists) return candidate;
    index += 1;
  }
}

/**
 * Promotes an approved ValidationGate entry's payload_json into standardized
 * master tables (tenants, code_mappings, locations, location_occupancies, utility_records)
 * inside the caller's database transaction.
 */
export async function promoteApprovedValidation(
  tx: Prisma.TransactionClient,
  gate: {
    source_division: Role;
    conflict_type: ConflictType;
    payload_json: Prisma.JsonValue;
  },
  options?: {
    resolvedKavling?: string;
    contractNumber?: string;
    occupancyRole?: OccupancyRole;
  }
): Promise<ValidationPromotionSummary> {
  const payload =
    gate.payload_json &&
    typeof gate.payload_json === "object" &&
    !Array.isArray(gate.payload_json)
      ? (gate.payload_json as Record<string, unknown>)
      : {};

  const rawTenantCode = readString(payload, [
    "proposed_tenant_code",
    "sier_tenant_code",
  ]);
  const rawTenantName = readString(payload, [
    "proposed_tenant_name",
    "legal_name",
    "nama_tenant",
  ]);
  const nibNpwp = readString(payload, ["nib_npwp"]);
  const industrySector =
    readString(payload, ["industry_sector"]) ?? "Industri Kawasan SIER";
  const rawStatus = readString(payload, ["row_status", "status"]);
  const rawPeers = Array.isArray(payload.peers)
    ? (payload.peers as ValidationPeerPayload[])
    : [];

  const canCreateTenant =
    gate.source_division === Role.BISNIS ||
    rawPeers.some((p) => asDivision(p.divisi) === Division.BISNIS);
  const canCreateLocation =
    gate.source_division === Role.ASET ||
    gate.conflict_type === ConflictType.DOUBLE_KAVLING ||
    rawPeers.some((p) => asDivision(p.divisi) === Division.ASET);

  const standardName = rawTenantName
    ? canonicalizeCompanyName(rawTenantName).standardName
    : undefined;

  // 1. Resolve existing Master Tenant (zero-duplication) or create one
  const payloadTenantId = readString(payload, ["tenant_id"]);
  let tenant = payloadTenantId
    ? await tx.tenant.findUnique({ where: { id: payloadTenantId } })
    : null;

  if (!tenant && (standardName || rawTenantName || nibNpwp)) {
    tenant = await tx.tenant.findFirst({
      where: {
        OR: [
          ...(nibNpwp ? [{ nib_npwp: nibNpwp }] : []),
          ...(standardName
            ? [
                {
                  legal_name: {
                    equals: standardName,
                    mode: "insensitive" as const,
                  },
                },
              ]
            : []),
          ...(rawTenantName
            ? [
                {
                  legal_name: {
                    equals: rawTenantName,
                    mode: "insensitive" as const,
                  },
                },
              ]
            : []),
        ],
      },
    });
  }

  if (!tenant && rawTenantName) {
    const targetKey = canonicalizeCompanyName(rawTenantName).canonicalKey;
    if (targetKey) {
      const allTenants = await tx.tenant.findMany({
        select: { id: true, legal_name: true },
      });
      const matched = allTenants.find(
        (t) => canonicalizeCompanyName(t.legal_name).canonicalKey === targetKey
      );
      if (matched) {
        tenant = await tx.tenant.findUnique({ where: { id: matched.id } });
      }
    }
  }

  if (!tenant && rawTenantCode) {
    tenant = await tx.tenant.findFirst({
      where: {
        sier_tenant_code: {
          equals: rawTenantCode,
          mode: "insensitive",
        },
      },
    });
  }

  if (!tenant && canCreateTenant && (standardName || rawTenantCode)) {
    const code =
      rawTenantCode && !rawTenantCode.toUpperCase().includes("NEW")
        ? rawTenantCode.toUpperCase()
        : await generateNextTenantCode(tx);

    tenant = await tx.tenant.create({
      data: {
        sier_tenant_code: code,
        legal_name: standardName ?? code,
        nib_npwp: nibNpwp ?? null,
        industry_sector: industrySector,
        status: resolveTenantStatusFromRow(rawStatus),
      },
    });
  }

  // 2. Upsert local division code mappings (single local_code and/or conflict peers)
  let mappingsUpserted = 0;
  const localCode = readString(payload, ["local_code", "kode_lokal"])
    ?.trim()
    .toUpperCase();
  const sourceDiv = resolveCodeMappingDivision(
    localCode,
    readString(payload, ["source_division"]) ?? gate.source_division
  );

  if (tenant && localCode && sourceDiv) {
    await tx.codeMapping.upsert({
      where: {
        division_local_code: {
          division: sourceDiv,
          local_code: localCode,
        },
      },
      update: {
        tenant_id: tenant.id,
        local_name_alias: rawTenantName ?? tenant.legal_name,
      },
      create: {
        tenant_id: tenant.id,
        division: sourceDiv,
        local_code: localCode,
        local_name_alias: rawTenantName ?? tenant.legal_name,
      },
    });
    mappingsUpserted += 1;
  }

  if (tenant && rawPeers.length > 0) {
    for (const peer of rawPeers) {
      const peerLocalCode =
        typeof peer.kodeLokal === "string"
          ? peer.kodeLokal.trim().toUpperCase()
          : "";
      const div = resolveCodeMappingDivision(peerLocalCode, peer.divisi);
      if (!div || !peerLocalCode) continue;

      await tx.codeMapping.upsert({
        where: {
          division_local_code: {
            division: div,
            local_code: peerLocalCode,
          },
        },
        update: {
          tenant_id: tenant.id,
          local_name_alias: rawTenantName ?? tenant.legal_name,
        },
        create: {
          tenant_id: tenant.id,
          division: div,
          local_code: peerLocalCode,
          local_name_alias: rawTenantName ?? tenant.legal_name,
        },
      });
      mappingsUpserted += 1;
    }
  }

  // 3. Upsert Location + LocationOccupancy pivot record when specified
  const kavlingFromPayload = readString(payload, [
    "sier_kavling_code",
    "kode_kavling",
  ]);
  const kavlingFromPeer = rawPeers.find(
    (p) => typeof p.kodeKavling === "string" && p.kodeKavling.trim() !== ""
  )?.kodeKavling;
  const resolvedKavling = (
    options?.resolvedKavling?.trim() ||
    kavlingFromPayload ||
    (typeof kavlingFromPeer === "string" ? kavlingFromPeer.trim() : undefined)
  )?.toUpperCase();

  let updatedKavlingCode: string | null = null;
  let resolvedLocationId: string | null =
    readString(payload, ["location_id"]) ?? null;
  let occupancyId: string | null = null;
  let resolvedContractNumber: string | null = null;

  if (resolvedKavling || resolvedLocationId) {
    const requestedOccupancy = asOccupancy(
      readString(payload, ["requested_occupancy_status", "occupancy_status"])
    );
    const existingLoc = resolvedLocationId
      ? await tx.location.findUnique({ where: { id: resolvedLocationId } })
      : await tx.location.findUnique({
          where: { sier_kavling_code: resolvedKavling! },
        });

    if (!existingLoc && resolvedKavling && canCreateLocation) {
      const rawZone = readString(payload, ["zone_block", "zone"]);
      const resolvedZone = rawZone && rawZone !== "-" ? rawZone : "-";
      const rawArea =
        typeof payload.area_sqm === "number"
          ? payload.area_sqm
          : Number(payload.area_sqm);
      const resolvedArea =
        Number.isFinite(rawArea) && rawArea > 0 ? rawArea : 0;

      const createdLoc = await tx.location.create({
        data: {
          sier_kavling_code: resolvedKavling,
          zone_block: resolvedZone,
          area_sqm: resolvedArea,
          occupancy_status:
            requestedOccupancy ??
            (tenant ? OccupancyStatus.OCCUPIED : OccupancyStatus.VACANT),
          is_active: resolveRowIsActive(rawStatus),
        },
      });
      resolvedLocationId = createdLoc.id;
      updatedKavlingCode = createdLoc.sier_kavling_code;
    } else if (existingLoc) {
      resolvedLocationId = existingLoc.id;
      updatedKavlingCode = existingLoc.sier_kavling_code;
      if (tenant) {
        await tx.location.update({
          where: { id: existingLoc.id },
          data: {
            occupancy_status: requestedOccupancy ?? OccupancyStatus.OCCUPIED,
          },
        });
      }
    }

    if (tenant && resolvedLocationId && updatedKavlingCode) {
      const contractNumber =
        options?.contractNumber?.trim() ||
        readString(payload, ["contractNumber", "contract_number", "contract_ref"]) ||
        `KTR-${new Date().getFullYear()}-${tenant.sier_tenant_code.slice(-3)}-${updatedKavlingCode}`;

      const [activeOnLoc, activeForTenant] = await Promise.all([
        tx.locationOccupancy.findMany({
          where: { locationId: resolvedLocationId, status: "ACTIVE" },
        }),
        tx.locationOccupancy.findMany({
          where: { tenantId: tenant.id, status: "ACTIVE" },
        }),
      ]);

      const exactDuplicate = activeOnLoc.find(
        (o) =>
          o.tenantId === tenant!.id &&
          o.contractNumber.toLowerCase() === contractNumber.toLowerCase()
      );

      if (exactDuplicate) {
        occupancyId = exactDuplicate.id;
        resolvedContractNumber = exactDuplicate.contractNumber;
      } else {
        const hasOtherTenant = activeOnLoc.some(
          (o) => o.tenantId !== tenant!.id
        );
        const role: OccupancyRole =
          options?.occupancyRole ??
          (hasOtherTenant
            ? "CO_TENANT"
            : activeForTenant.length > 0
              ? "EXPANSION"
              : "PRIMARY");

        const createdOcc = await tx.locationOccupancy.upsert({
          where: {
            locationId_tenantId_contractNumber: {
              locationId: resolvedLocationId,
              tenantId: tenant.id,
              contractNumber,
            },
          },
          update: {
            occupancyRole: role,
            status: "ACTIVE",
            endDate: null,
          },
          create: {
            locationId: resolvedLocationId,
            tenantId: tenant.id,
            contractNumber,
            occupancyRole: role,
            status: "ACTIVE",
            startDate: new Date(),
          },
        });
        occupancyId = createdOcc.id;
        resolvedContractNumber = createdOcc.contractNumber;
      }
    }
  }

  // 4. Upsert UtilityRecord when utility fields are present
  let utilityMeter: string | null = null;
  const meterNumber = readString(payload, ["meter_number"]);
  const utilityType = asUtilityType(readString(payload, ["utility_type"]));
  const billingPeriod = readString(payload, ["billing_period"]);
  const monthlyUsage =
    typeof payload.monthly_usage === "number"
      ? payload.monthly_usage
      : Number(payload.monthly_usage);

  if (
    tenant &&
    resolvedLocationId &&
    meterNumber &&
    utilityType &&
    billingPeriod &&
    Number.isFinite(monthlyUsage)
  ) {
    const savedUtility = await tx.utilityRecord.upsert({
      where: {
        meter_number_billing_period: {
          meter_number: meterNumber,
          billing_period: billingPeriod,
        },
      },
      update: {
        tenant_id: tenant.id,
        location_id: resolvedLocationId,
        utility_type: utilityType,
        monthly_usage: monthlyUsage,
      },
      create: {
        tenant_id: tenant.id,
        location_id: resolvedLocationId,
        utility_type: utilityType,
        meter_number: meterNumber,
        monthly_usage: monthlyUsage,
        billing_period: billingPeriod,
      },
    });
    utilityMeter = savedUtility.meter_number;
  } else if (tenant && resolvedLocationId) {
    const utilityPeer = rawPeers.find(
      (p) =>
        asDivision(p.divisi) === Division.UTILITAS ||
        (typeof p.kodeLokal === "string" && isUtilityLocalCode(p.kodeLokal))
    );
    const peerUtCode =
      utilityPeer && typeof utilityPeer.kodeLokal === "string"
        ? utilityPeer.kodeLokal.trim()
        : undefined;
    const isUtilitasGate =
      gate.source_division === Role.UTILITAS ||
      isUtilityLocalCode(localCode) ||
      Boolean(utilityPeer);

    if (isUtilitasGate) {
      const effectiveUtCode = isUtilityLocalCode(localCode)
        ? localCode
        : peerUtCode ?? localCode;
      utilityMeter = await ensureDefaultUtilityRecordInTx(tx, {
        tenantId: tenant.id,
        locationId: resolvedLocationId,
        localCode: effectiveUtCode,
        tenantCode: tenant.sier_tenant_code,
        kavlingCode: updatedKavlingCode,
        rawStatus,
      });
    }
  }

  return {
    tenant_code: tenant?.sier_tenant_code ?? null,
    kavling_code: updatedKavlingCode,
    occupancy_id: occupancyId,
    contract_number: resolvedContractNumber,
    mappings_upserted: mappingsUpserted,
    utility_meter: utilityMeter,
  };
}
