import { NextRequest, NextResponse } from "next/server";
import {
  ConflictType,
  Division,
  OccupancyStatus,
  Prisma,
  Role,
  TenantStatus,
  ValidationStatus,
} from "@prisma/client";
import prisma, { BULK_TX_OPTIONS } from "@/lib/prisma";
import { requireAuth, writeAuditLog } from "@/lib/auth";
import { toValidationGateDTO } from "@/lib/mappers";
import {
  buildDefaultUtilityRecordCreateInput,
  generateBatchEntityId,
  getDefaultBillingPeriod,
  normalizeRowDivision,
  resolveRowIsActive,
  resolveTenantStatusFromRow,
} from "@/lib/utility-defaults";
import {
  compileSafeRegex,
  DEFAULT_KAVLING_PATTERN,
  DEFAULT_TENANT_PREFIX_PATTERN,
} from "@/lib/validation-rules";
import { canonicalizeCompanyName } from "@/lib/validationEngine";
import type { ApiResponse, ValidationGateDTO } from "@/types/api";
import type { ValidatedStagingRow } from "@/types/frontend";

export const maxDuration = 60;

const DIVISION_EXECUTION_ORDER: Record<Division, number> = {
  BISNIS: 0,
  ASET: 1,
  UTILITAS: 2,
};

function readPayloadString(
  payload: Record<string, unknown>,
  keys: string[]
): string | undefined {
  for (const key of keys) {
    const val = payload[key];
    if (typeof val === "string" && val.trim().length > 0) {
      return val.trim();
    }
  }
  return undefined;
}

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const gates = await prisma.validationGate.findMany({
      orderBy: { created_at: "desc" },
      include: {
        submitter: {
          select: { id: true, email: true, full_name: true, role: true },
        },
        reviewer: {
          select: { id: true, email: true, full_name: true, role: true },
        },
      },
    });

    return NextResponse.json<ApiResponse<ValidationGateDTO[]>>(
      {
        success: true,
        data: gates.map(toValidationGateDTO),
        error: null,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json<ApiResponse<null>>(
      {
        success: false,
        data: null,
        error: {
          code: "DATABASE_ERROR",
          message:
            err instanceof Error
              ? err.message
              : "Gagal memuat antrean Validation Gate.",
        },
      },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req, ["BISNIS", "ASET", "UTILITAS"]);
  if (auth.errorResponse) return auth.errorResponse;

  let body: {
    rows?: ValidatedStagingRow[];
    payload_json?: Record<string, unknown>;
    conflict_type?: ConflictType;
    conflict_detail?: string | null;
  };

  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json<ApiResponse<null>>(
      {
        success: false,
        data: null,
        error: { code: "BAD_REQUEST", message: "Format JSON tidak valid." },
      },
      { status: 400 }
    );
  }

  // Batch commit of validated Excel staging rows with strict division ownership:
  // BISNIS -> Tenant (+ CodeMapping T-XX, links occupancy ONLY if Location exists)
  // ASET   -> Location (+ CodeMapping AST-XX & Occupancy ONLY if Tenant exists)
  // UTILITAS -> CodeMapping UT-XX + idempotent UtilityRecord ONLY on existing Tenant & Location
  if (Array.isArray(body.rows)) {
    const rows = body.rows;
    const validRows = rows.filter((r) => r.statusValidasi !== "CONFLICT");
    const conflictRows = rows.filter((r) => r.statusValidasi === "CONFLICT");

    try {
      const result = await prisma.$transaction(
        async (tx) => {
          // 1. Single parallel prefetch of all master tables & active rules (0 N+1 queries)
          const [
            existingTenants,
            existingLocations,
            existingCodeMappings,
            existingActiveOccupancies,
            existingUtilities,
            activeValidationRules,
            existingPendingGates,
          ] = await Promise.all([
            tx.tenant.findMany(),
            tx.location.findMany(),
            tx.codeMapping.findMany(),
            tx.locationOccupancy.findMany({
              where: { status: "ACTIVE" },
              include: {
                tenant: {
                  select: {
                    id: true,
                    sier_tenant_code: true,
                    legal_name: true,
                  },
                },
              },
            }),
            tx.utilityRecord.findMany({
              select: {
                id: true,
                tenant_id: true,
                location_id: true,
                meter_number: true,
                billing_period: true,
              },
            }),
            tx.validationRule.findMany({
              where: { is_active: true },
            }),
            tx.validationGate.findMany({
              where: {
                status: ValidationStatus.PENDING,
                conflict_type: {
                  in: [
                    ConflictType.MULTI_TENANT_KAVLING,
                    ConflictType.DOUBLE_KAVLING,
                    ConflictType.FORMAT_MISMATCH,
                  ],
                },
              },
              select: {
                id: true,
                conflict_type: true,
                payload_json: true,
              },
            }),
          ]);

          const activeRulesByCode = new Map(
            activeValidationRules.map((r) => [r.code, r])
          );
          const kavlingRule = activeRulesByCode.get("KAVLING_FORMAT");
          const tenantPrefixRule = activeRulesByCode.get("TENANT_PREFIX");
          const dynamicKavlingRegex = compileSafeRegex(
            kavlingRule?.pattern,
            new RegExp(DEFAULT_KAVLING_PATTERN, "i")
          );
          const dynamicTenantPrefixRegex = compileSafeRegex(
            tenantPrefixRule?.pattern,
            new RegExp(DEFAULT_TENANT_PREFIX_PATTERN, "i")
          );
          const sierFallbackKavlingRegex = /^SIER-[A-Z0-9-]+$/i;

          type CachedTenant = {
            id: string;
            sier_tenant_code: string;
            legal_name: string;
            status: TenantStatus;
          };

          let tenantCounter = existingTenants.length;
          const tenantsById = new Map<string, CachedTenant>();
          const tenantsByCode = new Map<string, CachedTenant>();
          const tenantsByLowerName = new Map<string, CachedTenant>();
          const tenantsByCanonicalKey = new Map<string, CachedTenant>();

          const indexTenant = (t: CachedTenant) => {
            tenantsById.set(t.id, t);
            tenantsByCode.set(t.sier_tenant_code.toUpperCase(), t);
            tenantsByLowerName.set(t.legal_name.trim().toLowerCase(), t);
            const { canonicalKey } = canonicalizeCompanyName(t.legal_name);
            if (canonicalKey) {
              tenantsByCanonicalKey.set(canonicalKey.toLowerCase(), t);
            }
          };
          for (const t of existingTenants) {
            indexTenant(t);
          }

          type CachedLocation = {
            id: string;
            sier_kavling_code: string;
            zone_block: string;
            area_sqm: number;
            occupancy_status: OccupancyStatus;
            is_active: boolean;
            createPayload?: Prisma.LocationCreateManyInput;
          };

          const locationsById = new Map<string, CachedLocation>();
          const locationsByKavling = new Map<string, CachedLocation>();
          const indexLocation = (loc: CachedLocation) => {
            locationsById.set(loc.id, loc);
            locationsByKavling.set(loc.sier_kavling_code.toUpperCase(), loc);
          };
          for (const l of existingLocations) {
            indexLocation({
              id: l.id,
              sier_kavling_code: l.sier_kavling_code,
              zone_block: l.zone_block,
              area_sqm: l.area_sqm,
              occupancy_status: l.occupancy_status,
              is_active: l.is_active,
            });
          }

          type CachedCodeMapping = {
            id: string;
            tenant_id: string;
            division: Division;
            local_code: string;
            local_name_alias: string;
          };
          const codeMappingsByDivCode = new Map<string, CachedCodeMapping>();
          for (const m of existingCodeMappings) {
            codeMappingsByDivCode.set(
              `${m.division}::${m.local_code.trim().toUpperCase()}`,
              {
                id: m.id,
                tenant_id: m.tenant_id,
                division: m.division,
                local_code: m.local_code,
                local_name_alias: m.local_name_alias,
              }
            );
          }

          type CachedActiveOccupancy = {
            tenantId: string;
            contractNumber: string;
            tenant: {
              id: string;
              sier_tenant_code: string;
              legal_name: string;
            };
          };
          const activeOccsByLocationId = new Map<
            string,
            CachedActiveOccupancy[]
          >();
          const activeOccCountByTenantId = new Map<string, number>();
          const firstActiveLocationIdByTenantId = new Map<string, string>();

          for (const occ of existingActiveOccupancies) {
            const locList = activeOccsByLocationId.get(occ.locationId) ?? [];
            locList.push({
              tenantId: occ.tenantId,
              contractNumber: occ.contractNumber,
              tenant: occ.tenant,
            });
            activeOccsByLocationId.set(occ.locationId, locList);
            activeOccCountByTenantId.set(
              occ.tenantId,
              (activeOccCountByTenantId.get(occ.tenantId) ?? 0) + 1
            );
            if (!firstActiveLocationIdByTenantId.has(occ.tenantId)) {
              firstActiveLocationIdByTenantId.set(
                occ.tenantId,
                occ.locationId
              );
            }
          }

          const existingUtilityMeterNumbers = new Set<string>();
          const existingUtilityTenantLocationPairs = new Set<string>();
          for (const ut of existingUtilities) {
            existingUtilityMeterNumbers.add(
              ut.meter_number.trim().toUpperCase()
            );
            existingUtilityTenantLocationPairs.add(
              `${ut.tenant_id}::${ut.location_id}`
            );
          }

          // Batch write accumulators
          const tenantsToCreate: Prisma.TenantCreateManyInput[] = [];
          const locationsToCreate: Prisma.LocationCreateManyInput[] = [];
          const pendingNewMappings = new Map<
            string,
            Prisma.CodeMappingCreateManyInput
          >();
          const codeMappingsToUpdate = new Map<
            string,
            {
              id: string;
              tenant_id: string;
              local_code: string;
              local_name_alias: string;
            }
          >();
          const newOccupanciesToCreate: Prisma.LocationOccupancyCreateManyInput[] =
            [];
          const utilityRecordsToCreate: Prisma.UtilityRecordCreateManyInput[] =
            [];
          const locationIdsToMarkOccupied = new Set<string>();
          const validationGatesToCreate: Prisma.ValidationGateCreateManyInput[] =
            [];

          const queuedMultiTenantKeys = new Set<string>();
          const queuedFormatMismatchKeys = new Set<string>();

          for (const pendingGate of existingPendingGates) {
            const pObj =
              pendingGate.payload_json &&
              typeof pendingGate.payload_json === "object" &&
              !Array.isArray(pendingGate.payload_json)
                ? (pendingGate.payload_json as Record<string, unknown>)
                : {};
            if (pendingGate.conflict_type === ConflictType.MULTI_TENANT_KAVLING) {
              const pTenantId = readPayloadString(pObj, ["tenant_id"]);
              const pLocId = readPayloadString(pObj, ["location_id"]);
              const pKavCode = readPayloadString(pObj, [
                "sier_kavling_code",
                "kode_kavling",
              ])?.toUpperCase();
              if (pTenantId && pLocId) {
                queuedMultiTenantKeys.add(`${pLocId}::${pTenantId}`);
              }
              if (pTenantId && pKavCode) {
                queuedMultiTenantKeys.add(`${pKavCode}::${pTenantId}`);
              }
            }
          }

          const now = new Date();
          const currentYear = now.getFullYear();
          const defaultBillingPeriod = getDefaultBillingPeriod(now);

          let committedRowsCount = 0;
          let multiTenantQueued = 0;
          let formatMismatchQueued = 0;
          let unlinkedUtilitySkipped = 0;

          const findExistingTenant = (
            standardName: string,
            canonicalKey: string,
            division: Division,
            kodeLokal: string,
            rawName?: string
          ): CachedTenant | undefined => {
            if (standardName) {
              const byLower = tenantsByLowerName.get(
                standardName.toLowerCase()
              );
              if (byLower) return byLower;
            }
            if (rawName) {
              const byRawLower = tenantsByLowerName.get(
                rawName.trim().toLowerCase()
              );
              if (byRawLower) return byRawLower;
              const rawCanon = canonicalizeCompanyName(rawName).canonicalKey;
              if (rawCanon) {
                const byRawCanon = tenantsByCanonicalKey.get(
                  rawCanon.toLowerCase()
                );
                if (byRawCanon) return byRawCanon;
              }
            }
            if (canonicalKey) {
              const byCanon = tenantsByCanonicalKey.get(
                canonicalKey.toLowerCase()
              );
              if (byCanon) return byCanon;
            }
            if (kodeLokal) {
              const mapped = codeMappingsByDivCode.get(
                `${division}::${kodeLokal.trim().toUpperCase()}`
              );
              if (mapped) {
                return tenantsById.get(mapped.tenant_id);
              }
            }
            return undefined;
          };

          const queueCodeMappingIfMissing = (
            tenantId: string,
            division: Division,
            kodeLokal: string,
            aliasName: string
          ) => {
            const normalizedCode = kodeLokal.trim().toUpperCase();
            if (!normalizedCode) return;
            const mapKey = `${division}::${normalizedCode}`;
            const existing = codeMappingsByDivCode.get(mapKey);
            if (existing) {
              if (existing.tenant_id === tenantId) {
                // Preserve existing mapping without overwriting manual UI edits
                return;
              }
              if (existing.id) {
                codeMappingsToUpdate.set(mapKey, {
                  id: existing.id,
                  tenant_id: tenantId,
                  local_code: normalizedCode,
                  local_name_alias: aliasName,
                });
                codeMappingsByDivCode.set(mapKey, {
                  ...existing,
                  tenant_id: tenantId,
                  local_code: normalizedCode,
                  local_name_alias: aliasName,
                });
              }
              return;
            }
            const payload: Prisma.CodeMappingCreateManyInput = {
              tenant_id: tenantId,
              division,
              local_code: normalizedCode,
              local_name_alias: aliasName,
            };
            pendingNewMappings.set(mapKey, payload);
            codeMappingsByDivCode.set(mapKey, {
              id: "",
              tenant_id: tenantId,
              division,
              local_code: normalizedCode,
              local_name_alias: aliasName,
            });
          };

          const markLocationOccupied = (loc: CachedLocation) => {
            if (loc.occupancy_status === OccupancyStatus.OCCUPIED) return;
            loc.occupancy_status = OccupancyStatus.OCCUPIED;
            if (loc.createPayload) {
              loc.createPayload.occupancy_status = OccupancyStatus.OCCUPIED;
            } else {
              locationIdsToMarkOccupied.add(loc.id);
            }
          };

          const linkOccupancyOrQueueMultiTenant = (params: {
            loc: CachedLocation;
            tenant: CachedTenant;
            sourceDivision: Division;
            kodeLokal: string;
            rawStatus: string;
          }): "already_linked" | "created_occupancy" | "queued_multi_tenant" => {
            const { loc, tenant, sourceDivision, kodeLokal, rawStatus } =
              params;
            const activeOnLoc = activeOccsByLocationId.get(loc.id) ?? [];

            // Tenant already occupies this kavling actively -> idempotent skip
            const alreadyOnLoc = activeOnLoc.find(
              (o) => o.tenantId === tenant.id
            );
            if (alreadyOnLoc) {
              markLocationOccupied(loc);
              return "already_linked";
            }

            // Kavling is actively occupied by a different tenant -> MULTI_TENANT_KAVLING gate
            const otherActive = activeOnLoc.find(
              (o) => o.tenantId !== tenant.id
            );
            const contractNum = `KTR-${currentYear}-${tenant.sier_tenant_code.slice(-3)}-${loc.sier_kavling_code}`;

            if (otherActive) {
              const mtIdKey = `${loc.id}::${tenant.id}`;
              const mtKavKey = `${loc.sier_kavling_code.toUpperCase()}::${tenant.id}`;
              if (
                !queuedMultiTenantKeys.has(mtIdKey) &&
                !queuedMultiTenantKeys.has(mtKavKey)
              ) {
                queuedMultiTenantKeys.add(mtIdKey);
                queuedMultiTenantKeys.add(mtKavKey);
                multiTenantQueued++;
                validationGatesToCreate.push({
                  submitted_by: auth.user.id,
                  source_division: sourceDivision as unknown as Role,
                  payload_json: {
                    location_id: loc.id,
                    sier_kavling_code: loc.sier_kavling_code,
                    existing_tenant_id: otherActive.tenant.id,
                    existing_tenant_code: otherActive.tenant.sier_tenant_code,
                    existing_tenant_name: otherActive.tenant.legal_name,
                    tenant_id: tenant.id,
                    proposed_tenant_code: tenant.sier_tenant_code,
                    proposed_tenant_name: tenant.legal_name,
                    contract_number: contractNum,
                    local_code: kodeLokal.trim().toUpperCase(),
                    source_division: sourceDivision,
                    row_status: rawStatus,
                    assigned_division: "ASET",
                  } as unknown as Prisma.InputJsonObject,
                  conflict_type: ConflictType.MULTI_TENANT_KAVLING,
                  conflict_detail: `Kavling ${loc.sier_kavling_code} saat ini ditempati oleh ${otherActive.tenant.legal_name}. Pengajuan baru masuk untuk ${tenant.legal_name}.`,
                  status: ValidationStatus.PENDING,
                });
              }
              return "queued_multi_tenant";
            }

            // Vacant kavling -> create active LocationOccupancy
            const tenantActiveCount =
              activeOccCountByTenantId.get(tenant.id) ?? 0;
            newOccupanciesToCreate.push({
              locationId: loc.id,
              tenantId: tenant.id,
              contractNumber: contractNum,
              occupancyRole: tenantActiveCount > 0 ? "EXPANSION" : "PRIMARY",
              status: "ACTIVE",
              startDate: now,
            });
            activeOnLoc.push({
              tenantId: tenant.id,
              contractNumber: contractNum,
              tenant: {
                id: tenant.id,
                sier_tenant_code: tenant.sier_tenant_code,
                legal_name: tenant.legal_name,
              },
            });
            activeOccsByLocationId.set(loc.id, activeOnLoc);
            activeOccCountByTenantId.set(tenant.id, tenantActiveCount + 1);
            if (!firstActiveLocationIdByTenantId.has(tenant.id)) {
              firstActiveLocationIdByTenantId.set(tenant.id, loc.id);
            }
            markLocationOccupied(loc);

            return "created_occupancy";
          };

          // Sort rows in canonical division order (BISNIS -> ASET -> UTILITAS)
          // while preserving original row order within each division.
          const orderedValidRows = validRows
            .map((row, index) => {
              const div =
                normalizeRowDivision(row.divisi, row.kodeLokal) ??
                (auth.user.role === "ASET"
                  ? Division.ASET
                  : auth.user.role === "UTILITAS"
                    ? Division.UTILITAS
                    : Division.BISNIS);
              return { row, index, div };
            })
            .sort(
              (a, b) =>
                DIVISION_EXECUTION_ORDER[a.div] -
                  DIVISION_EXECUTION_ORDER[b.div] || a.index - b.index
            );

          for (const { row: r, div: rowDiv } of orderedValidRows) {
            const rawTenantName = (r.namaTenant ?? "").trim();
            const parsedName = rawTenantName
              ? canonicalizeCompanyName(rawTenantName)
              : null;
            const standardName = (
              (r.isNormalized ? r.normalizedName : r.suggestedName) ||
              parsedName?.standardName ||
              ""
            ).trim();
            const canonicalKey = (
              r.canonicalKey ||
              parsedName?.canonicalKey ||
              ""
            )
              .trim()
              .toLowerCase();
            const kavCode = (r.resolvedKavling || r.kodeKavling || "")
              .trim()
              .toUpperCase();
            const kodeLokal = (r.kodeLokal ?? "").trim();

            // Dynamic rule validation (TENANT_PREFIX & KAVLING_FORMAT)
            if (
              tenantPrefixRule &&
              standardName &&
              !dynamicTenantPrefixRegex.test(standardName)
            ) {
              formatMismatchQueued++;
              const fmKey = `${rowDiv}::TENANT_PREFIX::${canonicalKey || standardName.toLowerCase()}`;
              if (!queuedFormatMismatchKeys.has(fmKey)) {
                queuedFormatMismatchKeys.add(fmKey);
                validationGatesToCreate.push({
                  submitted_by: auth.user.id,
                  source_division: rowDiv as unknown as Role,
                  payload_json: {
                    sier_tenant_code: r.suggestedTenantCode,
                    legal_name: standardName,
                    sier_kavling_code: kavCode || r.resolvedKavling,
                    local_code: kodeLokal,
                    row_status: r.status,
                    rule_code: "TENANT_PREFIX",
                    expected_pattern: tenantPrefixRule.pattern,
                  } as unknown as Prisma.InputJsonObject,
                  conflict_type: ConflictType.FORMAT_MISMATCH,
                  conflict_detail: `Nama tenant "${standardName}" tidak memenuhi aturan Kamus Data TENANT_PREFIX (${tenantPrefixRule.pattern}).`,
                  status: ValidationStatus.PENDING,
                });
              }
              continue;
            }

            if (
              kavlingRule &&
              kavCode &&
              !dynamicKavlingRegex.test(kavCode) &&
              !sierFallbackKavlingRegex.test(kavCode)
            ) {
              formatMismatchQueued++;
              const fmKey = `${rowDiv}::KAVLING_FORMAT::${kavCode}`;
              if (!queuedFormatMismatchKeys.has(fmKey)) {
                queuedFormatMismatchKeys.add(fmKey);
                validationGatesToCreate.push({
                  submitted_by: auth.user.id,
                  source_division: rowDiv as unknown as Role,
                  payload_json: {
                    sier_tenant_code: r.suggestedTenantCode,
                    legal_name: standardName,
                    sier_kavling_code: kavCode,
                    local_code: kodeLokal,
                    row_status: r.status,
                    rule_code: "KAVLING_FORMAT",
                    expected_pattern: kavlingRule.pattern,
                  } as unknown as Prisma.InputJsonObject,
                  conflict_type: ConflictType.FORMAT_MISMATCH,
                  conflict_detail: `Kode kavling "${kavCode}" tidak memenuhi aturan Kamus Data KAVLING_FORMAT (${kavlingRule.pattern}).`,
                  status: ValidationStatus.PENDING,
                });
              }
              continue;
            }

            // =================================================================
            // 1. DIVISI BISNIS: Exclusive owner of Tenant (+ CodeMapping T-XX).
            //    NEVER auto-creates Location if kode_kavling is not in DB yet.
            // =================================================================
            if (rowDiv === Division.BISNIS) {
              if (!standardName) continue;

              let tenant = findExistingTenant(
                standardName,
                canonicalKey,
                Division.BISNIS,
                kodeLokal,
                rawTenantName
              );

              if (!tenant) {
                tenantCounter++;
                const suggestedUpper = (r.suggestedTenantCode ?? "")
                  .trim()
                  .toUpperCase();
                let code =
                  suggestedUpper &&
                  !suggestedUpper.includes("NEW") &&
                  !tenantsByCode.has(suggestedUpper)
                    ? suggestedUpper
                    : `SIER-TNT-${String(tenantCounter).padStart(3, "0")}`;
                while (tenantsByCode.has(code.toUpperCase())) {
                  tenantCounter++;
                  code = `SIER-TNT-${String(tenantCounter).padStart(3, "0")}`;
                }

                const newTenantPayload: Prisma.TenantCreateManyInput = {
                  id: generateBatchEntityId(),
                  sier_tenant_code: code,
                  legal_name: standardName,
                  industry_sector: "Industri Kawasan SIER",
                  status: resolveTenantStatusFromRow(r.status),
                };
                tenantsToCreate.push(newTenantPayload);
                tenant = {
                  id: newTenantPayload.id!,
                  sier_tenant_code: newTenantPayload.sier_tenant_code,
                  legal_name: newTenantPayload.legal_name,
                  status: newTenantPayload.status ?? TenantStatus.ACTIVE,
                };
                indexTenant(tenant);
              }

              queueCodeMappingIfMissing(
                tenant.id,
                Division.BISNIS,
                kodeLokal,
                rawTenantName || tenant.legal_name
              );

              const existingLoc = kavCode
                ? locationsByKavling.get(kavCode)
                : undefined;

              if (existingLoc) {
                const occOutcome = linkOccupancyOrQueueMultiTenant({
                  loc: existingLoc,
                  tenant,
                  sourceDivision: Division.BISNIS,
                  kodeLokal,
                  rawStatus: r.status,
                });
                if (occOutcome !== "queued_multi_tenant") {
                  committedRowsCount++;
                }
              } else {
                // Location not yet registered by Divisi Aset -> keep Tenant unallocated
                committedRowsCount++;
              }
              continue;
            }

            // =================================================================
            // 2. DIVISI ASET: Exclusive owner of Location (+ CodeMapping AST-XX).
            //    NEVER auto-creates Tenant; if Tenant is absent, saves VACANT.
            // =================================================================
            if (rowDiv === Division.ASET) {
              if (!kavCode) continue;

              let loc = locationsByKavling.get(kavCode);
              if (!loc) {
                const parsedArea =
                  typeof r.areaSqm === "number"
                    ? r.areaSqm
                    : Number(r.areaSqm);
                const resolvedArea =
                  Number.isFinite(parsedArea) && parsedArea > 0
                    ? parsedArea
                    : 0;
                const parsedZone =
                  typeof r.zoneBlock === "string" ? r.zoneBlock.trim() : "";
                const resolvedZone =
                  parsedZone && parsedZone !== "-" ? parsedZone : "-";

                const newLocPayload: Prisma.LocationCreateManyInput = {
                  id: generateBatchEntityId(),
                  sier_kavling_code: kavCode,
                  zone_block: resolvedZone,
                  area_sqm: resolvedArea,
                  occupancy_status: OccupancyStatus.VACANT,
                  is_active: resolveRowIsActive(r.status),
                };
                locationsToCreate.push(newLocPayload);
                loc = {
                  id: newLocPayload.id!,
                  sier_kavling_code: newLocPayload.sier_kavling_code,
                  zone_block: newLocPayload.zone_block,
                  area_sqm: newLocPayload.area_sqm,
                  occupancy_status: OccupancyStatus.VACANT,
                  is_active: newLocPayload.is_active ?? true,
                  createPayload: newLocPayload,
                };
                indexLocation(loc);
              }

              const existingTenant = findExistingTenant(
                standardName,
                canonicalKey,
                Division.ASET,
                kodeLokal,
                rawTenantName
              );

              if (existingTenant) {
                queueCodeMappingIfMissing(
                  existingTenant.id,
                  Division.ASET,
                  kodeLokal,
                  rawTenantName || existingTenant.legal_name
                );

                const occOutcome = linkOccupancyOrQueueMultiTenant({
                  loc,
                  tenant: existingTenant,
                  sourceDivision: Division.ASET,
                  kodeLokal,
                  rawStatus: r.status,
                });
                if (occOutcome !== "queued_multi_tenant") {
                  committedRowsCount++;
                }
              } else {
                // Tenant not yet registered by Divisi Bisnis -> Location stays VACANT
                committedRowsCount++;
              }
              continue;
            }

            // =================================================================
            // 3. DIVISI UTILITAS: Exclusive owner of UtilityRecord (+ UT-XX).
            //    NEVER auto-creates Tenant or Location. Always runs idempotent
            //    UtilityRecord check even if CodeMapping UT-XX already existed.
            // =================================================================
            if (rowDiv === Division.UTILITAS) {
              const existingTenant = findExistingTenant(
                standardName,
                canonicalKey,
                Division.UTILITAS,
                kodeLokal,
                rawTenantName
              );

              if (!existingTenant) {
                unlinkedUtilitySkipped++;
                continue;
              }

              queueCodeMappingIfMissing(
                existingTenant.id,
                Division.UTILITAS,
                kodeLokal,
                rawTenantName || existingTenant.legal_name
              );

              const existingLoc = kavCode
                ? locationsByKavling.get(kavCode)
                : locationsById.get(
                    firstActiveLocationIdByTenantId.get(existingTenant.id) ?? ""
                  );

              if (!existingLoc) {
                // Location not yet created by Divisi Aset -> keep CodeMapping UT-XX only
                unlinkedUtilitySkipped++;
                committedRowsCount++;
                continue;
              }

              const activeOnLoc =
                activeOccsByLocationId.get(existingLoc.id) ?? [];
              const alreadyOnLoc = activeOnLoc.some(
                (o) => o.tenantId === existingTenant.id
              );
              const otherActive = activeOnLoc.find(
                (o) => o.tenantId !== existingTenant.id
              );

              if (otherActive && !alreadyOnLoc) {
                linkOccupancyOrQueueMultiTenant({
                  loc: existingLoc,
                  tenant: existingTenant,
                  sourceDivision: Division.UTILITAS,
                  kodeLokal,
                  rawStatus: r.status,
                });
                continue;
              }

              const utilityInput = buildDefaultUtilityRecordCreateInput({
                tenantId: existingTenant.id,
                locationId: existingLoc.id,
                localCode: kodeLokal,
                tenantCode: existingTenant.sier_tenant_code,
                kavlingCode: existingLoc.sier_kavling_code,
                rawStatus: r.status,
                billingPeriod: defaultBillingPeriod,
              });
              const meterKey = utilityInput.meter_number.trim().toUpperCase();
              const tenantLocKey = `${existingTenant.id}::${existingLoc.id}`;

              if (
                !existingUtilityMeterNumbers.has(meterKey) &&
                !existingUtilityTenantLocationPairs.has(tenantLocKey)
              ) {
                utilityRecordsToCreate.push(utilityInput);
                existingUtilityMeterNumbers.add(meterKey);
                existingUtilityTenantLocationPairs.add(tenantLocKey);
              }

              committedRowsCount++;
            }
          }

          // Persist cross-division conflict rows as PENDING ValidationGate entries
          const conflictByKey = new Map<string, ValidatedStagingRow[]>();
          for (const r of conflictRows) {
            const list = conflictByKey.get(r.canonicalKey) ?? [];
            list.push(r);
            conflictByKey.set(r.canonicalKey, list);
          }

          for (const [, cRows] of conflictByKey.entries()) {
            const sample = cRows[0];
            const detail =
              sample.issues.map((i) => i.message).join(" ") ||
              "Konflik kode kavling lintas divisi";
            validationGatesToCreate.push({
              submitted_by: auth.user.id,
              source_division: auth.user.role as Role,
              payload_json: {
                sier_tenant_code: sample.suggestedTenantCode,
                legal_name: sample.suggestedName,
                sier_kavling_code: sample.resolvedKavling,
                local_code: sample.kodeLokal,
                row_status: sample.status,
                peers: sample.conflictPeers ?? [],
              } as unknown as Prisma.InputJsonObject,
              conflict_type: ConflictType.DOUBLE_KAVLING,
              conflict_detail: detail,
              status: ValidationStatus.PENDING,
            });
          }

          // Execute batch writes in strict foreign-key order
          if (tenantsToCreate.length > 0) {
            await tx.tenant.createMany({
              data: tenantsToCreate,
              skipDuplicates: true,
            });
          }

          if (locationsToCreate.length > 0) {
            await tx.location.createMany({
              data: locationsToCreate,
              skipDuplicates: true,
            });
          }

          if (locationIdsToMarkOccupied.size > 0) {
            await tx.location.updateMany({
              where: { id: { in: Array.from(locationIdsToMarkOccupied) } },
              data: { occupancy_status: OccupancyStatus.OCCUPIED },
            });
          }

          if (pendingNewMappings.size > 0) {
            await tx.codeMapping.createMany({
              data: Array.from(pendingNewMappings.values()),
              skipDuplicates: true,
            });
          }

          if (codeMappingsToUpdate.size > 0) {
            for (const upd of codeMappingsToUpdate.values()) {
              await tx.codeMapping.update({
                where: { id: upd.id },
                data: {
                  tenant_id: upd.tenant_id,
                  local_code: upd.local_code,
                  local_name_alias: upd.local_name_alias,
                },
              });
            }
          }

          if (newOccupanciesToCreate.length > 0) {
            await tx.locationOccupancy.createMany({
              data: newOccupanciesToCreate,
              skipDuplicates: true,
            });
          }

          if (utilityRecordsToCreate.length > 0) {
            await tx.utilityRecord.createMany({
              data: utilityRecordsToCreate,
              skipDuplicates: true,
            });
          }

          if (validationGatesToCreate.length > 0) {
            await tx.validationGate.createMany({
              data: validationGatesToCreate,
            });
          }

          const totalHeld =
            conflictRows.length + multiTenantQueued + formatMismatchQueued;

          await writeAuditLog(tx, {
            actor_id: auth.user.id,
            action: "VALIDATION_COMMIT",
            entity_type: "ValidationGate",
            entity_id: `BATCH-${now.toISOString().slice(0, 10)}`,
            before_json: {
              total_baris_staging: rows.length,
              konflik_ditahan: totalHeld,
            },
            after_json: {
              baris_valid_disimpan: committedRowsCount,
              tenants_baru: tenantsToCreate.length,
              locations_baru: locationsToCreate.length,
              occupancies_baru: newOccupanciesToCreate.length,
              code_mappings_baru: pendingNewMappings.size,
              code_mappings_diperbarui: codeMappingsToUpdate.size,
              utility_records_baru: utilityRecordsToCreate.length,
              utilitas_belum_tertaut_dilewati: unlinkedUtilitySkipped,
              multi_tenant_pending: multiTenantQueued,
              format_mismatch_pending: formatMismatchQueued,
              status:
                totalHeld === 0 && unlinkedUtilitySkipped === 0
                  ? "ALL_CLEAN_SSOT"
                  : "PARTIAL_COMMIT",
            },
          });

          return {
            committedCount: committedRowsCount,
            skippedConflicts: totalHeld,
          };
        },
        BULK_TX_OPTIONS
      );

      return NextResponse.json<
        ApiResponse<{ committedCount: number; skippedConflicts: number }>
      >({
        success: true,
        data: result,
        error: null,
      });
    } catch (err) {
      return NextResponse.json<ApiResponse<null>>(
        {
          success: false,
          data: null,
          error: {
            code: "VALIDATION_COMMIT_FAILED",
            message:
              err instanceof Error
                ? err.message
                : "Gagal menyimpan batch Validation Gate ke Master Data.",
          },
        },
        { status: 400 }
      );
    }
  }

  // Single validation submission with Check 1 (DUPLICATE_ENTRY) & Check 2 (MULTI_TENANT_KAVLING)
  if (!body.payload_json) {
    return NextResponse.json<ApiResponse<null>>(
      {
        success: false,
        data: null,
        error: {
          code: "VALIDATION_ERROR",
          message: "Payload validasi wajib disertakan.",
        },
      },
      { status: 400 }
    );
  }

  try {
    const payload = { ...body.payload_json };
    const locationIdParam = readPayloadString(payload, ["location_id"]);
    const kavCodeParam = readPayloadString(payload, [
      "sier_kavling_code",
      "kode_kavling",
    ])?.toUpperCase();
    const tenantIdParam = readPayloadString(payload, ["tenant_id"]);
    const tenantCodeParam = readPayloadString(payload, [
      "proposed_tenant_code",
      "sier_tenant_code",
    ]);
    const contractNumberParam = readPayloadString(payload, [
      "contractNumber",
      "contract_number",
    ]);

    const targetLoc = locationIdParam
      ? await prisma.location.findUnique({
          where: { id: locationIdParam },
          include: {
            occupancies: {
              where: { status: "ACTIVE" },
              include: {
                tenant: {
                  select: {
                    id: true,
                    sier_tenant_code: true,
                    legal_name: true,
                  },
                },
              },
            },
          },
        })
      : kavCodeParam
        ? await prisma.location.findUnique({
            where: { sier_kavling_code: kavCodeParam },
            include: {
              occupancies: {
                where: { status: "ACTIVE" },
                include: {
                  tenant: {
                    select: {
                      id: true,
                      sier_tenant_code: true,
                      legal_name: true,
                    },
                  },
                },
              },
            },
          })
        : null;

    const targetTenant = tenantIdParam
      ? await prisma.tenant.findUnique({ where: { id: tenantIdParam } })
      : tenantCodeParam
        ? await prisma.tenant.findUnique({
            where: { sier_tenant_code: tenantCodeParam },
          })
        : null;

    let derivedConflictType: ConflictType =
      body.conflict_type ?? ConflictType.NONE;
    let derivedDetail: string | null = body.conflict_detail ?? null;

    if (targetLoc) {
      // Check 1: Identical active (locationId + tenantId + contractNumber) -> DUPLICATE_ENTRY
      if (targetTenant && contractNumberParam) {
        const duplicate = targetLoc.occupancies.find(
          (o) =>
            o.tenantId === targetTenant.id &&
            o.contractNumber.toLowerCase() ===
              contractNumberParam.toLowerCase()
        );
        if (duplicate) {
          return NextResponse.json<ApiResponse<null>>(
            {
              success: false,
              data: null,
              error: {
                code: "DUPLICATE_ENTRY",
                message: `DUPLICATE_ENTRY: Kombinasi kavling ${targetLoc.sier_kavling_code}, tenant ${targetTenant.sier_tenant_code}, dan kontrak ${contractNumberParam} sudah tercatat aktif.`,
              },
            },
            { status: 409 }
          );
        }
      }

      // Check 2: Location occupied by another active tenant -> queue as MULTI_TENANT_KAVLING
      const otherActive = targetLoc.occupancies.find((o) =>
        targetTenant ? o.tenantId !== targetTenant.id : true
      );
      if (otherActive && derivedConflictType === ConflictType.NONE) {
        const proposedName =
          targetTenant?.legal_name ??
          readPayloadString(payload, [
            "proposed_tenant_name",
            "legal_name",
            "nama_tenant",
          ]) ??
          "Tenant Baru";

        derivedConflictType = ConflictType.MULTI_TENANT_KAVLING;
        derivedDetail =
          derivedDetail ??
          `Kavling ${targetLoc.sier_kavling_code} saat ini ditempati oleh ${otherActive.tenant.legal_name}. Pengajuan baru masuk untuk ${proposedName}.`;
        payload.location_id = targetLoc.id;
        payload.sier_kavling_code = targetLoc.sier_kavling_code;
        payload.existing_tenant_id = otherActive.tenant.id;
        payload.existing_tenant_code = otherActive.tenant.sier_tenant_code;
        payload.existing_tenant_name = otherActive.tenant.legal_name;
        payload.assigned_division = "ASET";
        if (targetTenant) {
          payload.tenant_id = targetTenant.id;
          payload.proposed_tenant_code = targetTenant.sier_tenant_code;
          payload.proposed_tenant_name = targetTenant.legal_name;
        }
      }
    }

    const created = await prisma.validationGate.create({
      data: {
        submitted_by: auth.user.id,
        source_division: auth.user.role as Role,
        payload_json: payload as Prisma.InputJsonObject,
        conflict_type: derivedConflictType,
        conflict_detail: derivedDetail,
        status: ValidationStatus.PENDING,
      },
      include: {
        submitter: {
          select: { id: true, email: true, full_name: true, role: true },
        },
        reviewer: {
          select: { id: true, email: true, full_name: true, role: true },
        },
      },
    });

    return NextResponse.json<ApiResponse<ValidationGateDTO>>(
      {
        success: true,
        data: toValidationGateDTO(created),
        error: null,
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json<ApiResponse<null>>(
      {
        success: false,
        data: null,
        error: {
          code: "CREATE_VALIDATION_FAILED",
          message:
            err instanceof Error
              ? err.message
              : "Gagal mengirim entri validasi.",
        },
      },
      { status: 400 }
    );
  }
}
