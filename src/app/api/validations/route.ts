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
import { canonicalizeCompanyName } from "@/lib/validationEngine";
import {
  buildDefaultUtilityRecordInput,
  buildUtilityMeterPeriodKey,
  buildUtilityTenantLocationKey,
  isExcelRowActive,
  isUtilityDivisionRow,
} from "@/lib/utility-defaults";
import type { ApiResponse, ValidationGateDTO } from "@/types/api";
import type { ValidatedStagingRow } from "@/types/frontend";

export const maxDuration = 60;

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

    return NextResponse.json<ApiResponse<ValidationGateDTO[]>>({
      success: true,
      data: gates.map(toValidationGateDTO),
      error: null,
    });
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

  // Batch commit of validated Excel staging rows
  if (Array.isArray(body.rows)) {
    const rows = body.rows;
    const validRows = rows.filter((r) => r.statusValidasi !== "CONFLICT");
    const conflictRows = rows.filter((r) => r.statusValidasi === "CONFLICT");

    try {
      const result = await prisma.$transaction(async (tx) => {
        const byKey = new Map<string, ValidatedStagingRow[]>();
        for (const r of validRows) {
          const list = byKey.get(r.canonicalKey) ?? [];
          list.push(r);
          byKey.set(r.canonicalKey, list);
        }

        // Prefetch existing master tables & utilities in parallel (zero N+1 queries)
        const [
          existingTenants,
          existingLocations,
          existingOccupancies,
          existingMappings,
          existingUtilities,
        ] = await Promise.all([
          tx.tenant.findMany(),
          tx.location.findMany(),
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
          tx.codeMapping.findMany(),
          tx.utilityRecord.findMany({
            select: {
              id: true,
              tenant_id: true,
              location_id: true,
              meter_number: true,
              billing_period: true,
            },
          }),
        ]);

        // Build in-memory lookup structures
        const tenantByCode = new Map<string, (typeof existingTenants)[number]>();
        const tenantByName = new Map<string, (typeof existingTenants)[number]>();
        const tenantByCanonicalKey = new Map<
          string,
          (typeof existingTenants)[number]
        >();
        const usedTenantCodes = new Set<string>();
        for (const t of existingTenants) {
          const codeKey = t.sier_tenant_code.trim().toUpperCase();
          usedTenantCodes.add(codeKey);
          tenantByCode.set(codeKey, t);
          tenantByName.set(t.legal_name.trim().toLowerCase(), t);
          const { canonicalKey } = canonicalizeCompanyName(t.legal_name);
          if (canonicalKey && !tenantByCanonicalKey.has(canonicalKey)) {
            tenantByCanonicalKey.set(canonicalKey, t);
          }
        }

        const locationByCode = new Map<
          string,
          (typeof existingLocations)[number]
        >();
        for (const l of existingLocations) {
          locationByCode.set(l.sier_kavling_code.trim().toUpperCase(), l);
        }

        const activeOccupanciesByLocationId = new Map<
          string,
          Array<{
            tenantId: string;
            contractNumber: string;
            tenant: { id: string; sier_tenant_code: string; legal_name: string };
          }>
        >();
        const activeOccupancyCountByTenantId = new Map<string, number>();
        const firstLocationIdByTenantId = new Map<string, string>();

        for (const occ of existingOccupancies) {
          const list = activeOccupanciesByLocationId.get(occ.locationId) ?? [];
          list.push({
            tenantId: occ.tenantId,
            contractNumber: occ.contractNumber,
            tenant: occ.tenant,
          });
          activeOccupanciesByLocationId.set(occ.locationId, list);

          activeOccupancyCountByTenantId.set(
            occ.tenantId,
            (activeOccupancyCountByTenantId.get(occ.tenantId) ?? 0) + 1
          );
          if (!firstLocationIdByTenantId.has(occ.tenantId)) {
            firstLocationIdByTenantId.set(occ.tenantId, occ.locationId);
          }
        }

        const codeMappingByDivCode = new Map<
          string,
          (typeof existingMappings)[number]
        >();
        for (const m of existingMappings) {
          codeMappingByDivCode.set(
            `${m.division}::${m.local_code.trim().toUpperCase()}`,
            m
          );
        }

        const existingUtilityMeterPeriodKeys = new Set<string>();
        const existingUtilityMeterNumbers = new Set<string>();
        const existingUtilityTenantLocationKeys = new Set<string>();
        for (const u of existingUtilities) {
          existingUtilityMeterPeriodKeys.add(
            buildUtilityMeterPeriodKey(u.meter_number, u.billing_period)
          );
          existingUtilityMeterNumbers.add(u.meter_number.trim().toUpperCase());
          existingUtilityTenantLocationKeys.add(
            buildUtilityTenantLocationKey(u.tenant_id, u.location_id)
          );
        }

        // Phase A: Batch-create missing Tenants (BISNIS only) and Locations (ASET only)
        let tenantCounter = existingTenants.length;
        const tenantsToCreate: Prisma.TenantCreateManyInput[] = [];
        const createdTenantCodes: string[] = [];
        const tenantsToRename: Array<{ id: string; legal_name: string }> = [];
        const missingLocationCodes = new Set<string>();

        const groupEntries = Array.from(byKey.entries());
        const resolvedGroupMeta: Array<{
          key: string;
          groupRows: ValidatedStagingRow[];
          bisnisRows: ValidatedStagingRow[];
          asetRows: ValidatedStagingRow[];
          utilityRows: ValidatedStagingRow[];
          standardName: string;
          kavCode: string;
          assignedCode: string;
        }> = [];

        for (const [key, groupRows] of groupEntries) {
          const first = groupRows[0];
          const bisnisRows = groupRows.filter((r) => r.divisi === "BISNIS");
          const asetRows = groupRows.filter((r) => r.divisi === "ASET");
          const utilityRows = groupRows.filter((r) =>
            isUtilityDivisionRow(r.divisi, r.kodeLokal)
          );
          const standardName = (
            first.isNormalized ? first.normalizedName : first.suggestedName
          ).trim();
          const kavCode = first.resolvedKavling.trim().toUpperCase();
          const suggestedCodeUpper = (first.suggestedTenantCode ?? "")
            .trim()
            .toUpperCase();

          const byCodeCandidate = suggestedCodeUpper
            ? tenantByCode.get(suggestedCodeUpper)
            : undefined;
          const existingTenant =
            tenantByName.get(standardName.toLowerCase()) ??
            tenantByCanonicalKey.get(key) ??
            (byCodeCandidate &&
            canonicalizeCompanyName(byCodeCandidate.legal_name).canonicalKey ===
              key
              ? byCodeCandidate
              : undefined);

          let assignedCode = "";
          if (existingTenant) {
            assignedCode = existingTenant.sier_tenant_code;
            if (
              bisnisRows.length > 0 &&
              existingTenant.id &&
              existingTenant.legal_name !== standardName
            ) {
              tenantsToRename.push({
                id: existingTenant.id,
                legal_name: standardName,
              });
            }
          } else if (bisnisRows.length > 0) {
            // Only Divisi Bisnis is authorized to auto-create new Tenants
            let candidate =
              suggestedCodeUpper && !suggestedCodeUpper.includes("NEW")
                ? suggestedCodeUpper
                : "";
            while (!candidate || usedTenantCodes.has(candidate)) {
              tenantCounter += 1;
              candidate = `SIER-TNT-${String(tenantCounter).padStart(3, "0")}`;
            }
            usedTenantCodes.add(candidate);
            assignedCode = candidate;
            createdTenantCodes.push(candidate);

            const status = isExcelRowActive(bisnisRows[0].status)
              ? TenantStatus.ACTIVE
              : TenantStatus.INACTIVE;

            tenantsToCreate.push({
              sier_tenant_code: candidate,
              legal_name: standardName,
              industry_sector: "Industri Kawasan SIER",
              status,
            });
            const reservedStub = {
              id: "",
              sier_tenant_code: candidate,
              legal_name: standardName,
              nib_npwp: null,
              industry_sector: "Industri Kawasan SIER",
              status,
              created_at: new Date(),
              updated_at: new Date(),
            };
            tenantByName.set(standardName.toLowerCase(), reservedStub);
            tenantByCanonicalKey.set(key, reservedStub);
          }

          // Only Divisi Aset is authorized to auto-create new Locations
          if (asetRows.length > 0 && kavCode && !locationByCode.has(kavCode)) {
            missingLocationCodes.add(kavCode);
          }

          resolvedGroupMeta.push({
            key,
            groupRows,
            bisnisRows,
            asetRows,
            utilityRows,
            standardName,
            kavCode,
            assignedCode,
          });
        }

        if (tenantsToCreate.length > 0) {
          await tx.tenant.createMany({
            data: tenantsToCreate,
            skipDuplicates: true,
          });
          const newlyCreatedTenants = await tx.tenant.findMany({
            where: { sier_tenant_code: { in: createdTenantCodes } },
          });
          for (const t of newlyCreatedTenants) {
            tenantByCode.set(t.sier_tenant_code.trim().toUpperCase(), t);
            tenantByName.set(t.legal_name.trim().toLowerCase(), t);
            const { canonicalKey } = canonicalizeCompanyName(t.legal_name);
            if (canonicalKey) {
              tenantByCanonicalKey.set(canonicalKey, t);
            }
          }
        }

        for (const item of tenantsToRename) {
          const updatedTenant = await tx.tenant.update({
            where: { id: item.id },
            data: { legal_name: item.legal_name },
          });
          tenantByCode.set(
            updatedTenant.sier_tenant_code.trim().toUpperCase(),
            updatedTenant
          );
          tenantByName.set(
            updatedTenant.legal_name.trim().toLowerCase(),
            updatedTenant
          );
          const { canonicalKey } = canonicalizeCompanyName(
            updatedTenant.legal_name
          );
          if (canonicalKey) {
            tenantByCanonicalKey.set(canonicalKey, updatedTenant);
          }
        }

        let createdLocationsCount = 0;
        if (missingLocationCodes.size > 0) {
          const codes = Array.from(missingLocationCodes);
          const locRes = await tx.location.createMany({
            data: codes.map((code) => ({
              sier_kavling_code: code,
              zone_block: "Kawasan Industri SIER",
              area_sqm: 4500,
              occupancy_status: OccupancyStatus.VACANT,
            })),
            skipDuplicates: true,
          });
          createdLocationsCount = locRes.count;
          const newlyCreatedLocations = await tx.location.findMany({
            where: { sier_kavling_code: { in: codes } },
          });
          for (const l of newlyCreatedLocations) {
            locationByCode.set(l.sier_kavling_code.trim().toUpperCase(), l);
          }
        }

        // Phase B: Prepare CodeMappings, LocationOccupancies, ValidationGates, and UtilityRecords
        const codeMappingsToCreate: Prisma.CodeMappingCreateManyInput[] = [];
        const codeMappingsToUpdate: Array<{
          id: string;
          tenant_id: string;
          local_name_alias: string;
        }> = [];
        const occupanciesToCreate: Prisma.LocationOccupancyCreateManyInput[] = [];
        const locationIdsToMarkOccupied = new Set<string>();
        const validationGatesToCreate: Prisma.ValidationGateCreateManyInput[] =
          [];
        const utilityRecordsToCreate: Prisma.UtilityRecordCreateManyInput[] =
          [];

        let multiTenantQueued = 0;
        let skippedMissingTenant = 0;
        let skippedMissingLocation = 0;
        const currentYear = new Date().getFullYear();

        for (const meta of resolvedGroupMeta) {
          const {
            key,
            groupRows,
            bisnisRows,
            asetRows,
            utilityRows,
            standardName,
            kavCode,
            assignedCode,
          } = meta;
          const first = groupRows[0];

          const tenant =
            (assignedCode
              ? tenantByCode.get(assignedCode.trim().toUpperCase())
              : undefined) ??
            tenantByName.get(standardName.toLowerCase()) ??
            tenantByCanonicalKey.get(key);

          // If Tenant does not exist (e.g., ASET/UTILITAS uploaded before BISNIS),
          // Location (created in Phase A for ASET) remains VACANT; no CodeMapping/Occupancy/UtilityRecord is created.
          if (!tenant || !tenant.id) {
            if (utilityRows.length > 0) {
              skippedMissingTenant += utilityRows.length;
            }
            continue;
          }

          for (const r of groupRows) {
            const divKey = `${r.divisi}::${r.kodeLokal.trim().toUpperCase()}`;
            const existingMap = codeMappingByDivCode.get(divKey);
            if (!existingMap) {
              codeMappingsToCreate.push({
                tenant_id: tenant.id,
                division: r.divisi as Division,
                local_code: r.kodeLokal,
                local_name_alias: r.namaTenant,
              });
              codeMappingByDivCode.set(divKey, {
                id: "",
                tenant_id: tenant.id,
                division: r.divisi as Division,
                local_code: r.kodeLokal,
                local_name_alias: r.namaTenant,
                created_at: new Date(),
                updated_at: new Date(),
              });
            } else if (
              existingMap.id &&
              (existingMap.tenant_id !== tenant.id ||
                existingMap.local_name_alias !== r.namaTenant)
            ) {
              codeMappingsToUpdate.push({
                id: existingMap.id,
                tenant_id: tenant.id,
                local_name_alias: r.namaTenant,
              });
            }
          }

          const loc = kavCode ? locationByCode.get(kavCode) : undefined;
          let routedToMultiTenant = false;

          if (loc) {
            const activeOnLoc = activeOccupanciesByLocationId.get(loc.id) ?? [];
            const contractNum = `KTR-${currentYear}-${tenant.sier_tenant_code.slice(-3)}-${kavCode}`;
            const sameTenantActive = activeOnLoc.find(
              (o) => o.tenantId === tenant.id
            );
            const otherActive = activeOnLoc.find(
              (o) => o.tenantId !== tenant.id
            );

            if (!sameTenantActive && otherActive) {
              routedToMultiTenant = true;
              multiTenantQueued++;
              validationGatesToCreate.push({
                submitted_by: auth.user.id,
                source_division: auth.user.role as Role,
                payload_json: {
                  location_id: loc.id,
                  sier_kavling_code: kavCode,
                  existing_tenant_id: otherActive.tenant.id,
                  existing_tenant_code: otherActive.tenant.sier_tenant_code,
                  existing_tenant_name: otherActive.tenant.legal_name,
                  tenant_id: tenant.id,
                  proposed_tenant_code: tenant.sier_tenant_code,
                  proposed_tenant_name: tenant.legal_name,
                  contract_number: contractNum,
                  local_code: first.kodeLokal,
                  ...(utilityRows[0]
                    ? { utility_local_code: utilityRows[0].kodeLokal }
                    : {}),
                  row_status: first.status,
                } as unknown as Prisma.InputJsonObject,
                conflict_type: ConflictType.MULTI_TENANT_KAVLING,
                conflict_detail: `Kavling ${kavCode} saat ini ditempati oleh ${otherActive.tenant.legal_name}. Pengajuan baru masuk untuk ${tenant.legal_name}.`,
                status: ValidationStatus.PENDING,
              });
            } else if (
              !sameTenantActive &&
              !otherActive &&
              (bisnisRows.length > 0 || asetRows.length > 0)
            ) {
              const existingCount =
                activeOccupancyCountByTenantId.get(tenant.id) ?? 0;
              const occupancyRole = existingCount > 0 ? "EXPANSION" : "PRIMARY";

              occupanciesToCreate.push({
                locationId: loc.id,
                tenantId: tenant.id,
                contractNumber: contractNum,
                occupancyRole,
                status: "ACTIVE",
                startDate: new Date(),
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
              activeOccupanciesByLocationId.set(loc.id, activeOnLoc);
              activeOccupancyCountByTenantId.set(tenant.id, existingCount + 1);
              if (!firstLocationIdByTenantId.has(tenant.id)) {
                firstLocationIdByTenantId.set(tenant.id, loc.id);
              }
              if (loc.occupancy_status !== OccupancyStatus.OCCUPIED) {
                locationIdsToMarkOccupied.add(loc.id);
              }
            } else if (
              sameTenantActive &&
              loc.occupancy_status !== OccupancyStatus.OCCUPIED
            ) {
              locationIdsToMarkOccupied.add(loc.id);
            }
          }

          // Idempotent auto-create UtilityRecord for Divisi Utilitas rows
          // Runs unconditionally even when tenant, location, occupancy, and code_mapping already exist
          if (!routedToMultiTenant && utilityRows.length > 0) {
            const targetLocationId =
              loc?.id ?? firstLocationIdByTenantId.get(tenant.id);

            if (!targetLocationId) {
              skippedMissingLocation += utilityRows.length;
            } else {
              for (const uRow of utilityRows) {
                const recordInput = buildDefaultUtilityRecordInput({
                  tenantId: tenant.id,
                  locationId: targetLocationId,
                  localCode: uRow.kodeLokal,
                  tenantCode: tenant.sier_tenant_code,
                  kavlingCode: loc?.sier_kavling_code ?? kavCode,
                  status: uRow.status,
                });

                const meterUpper = recordInput.meter_number.toUpperCase();
                const meterPeriodKey = buildUtilityMeterPeriodKey(
                  recordInput.meter_number,
                  recordInput.billing_period
                );
                const tenantLocKey = buildUtilityTenantLocationKey(
                  tenant.id,
                  targetLocationId
                );

                if (
                  !existingUtilityMeterPeriodKeys.has(meterPeriodKey) &&
                  !existingUtilityMeterNumbers.has(meterUpper) &&
                  !existingUtilityTenantLocationKeys.has(tenantLocKey)
                ) {
                  utilityRecordsToCreate.push(recordInput);
                  existingUtilityMeterPeriodKeys.add(meterPeriodKey);
                  existingUtilityMeterNumbers.add(meterUpper);
                  existingUtilityTenantLocationKeys.add(tenantLocKey);
                }
              }
            }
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
              peers: sample.conflictPeers ?? [],
              row_status: sample.status,
            } as unknown as Prisma.InputJsonObject,
            conflict_type: ConflictType.DOUBLE_KAVLING,
            conflict_detail: detail,
            status: ValidationStatus.PENDING,
          });
        }

        if (codeMappingsToCreate.length > 0) {
          await tx.codeMapping.createMany({
            data: codeMappingsToCreate,
            skipDuplicates: true,
          });
        }

        for (const m of codeMappingsToUpdate) {
          await tx.codeMapping.update({
            where: { id: m.id },
            data: {
              tenant_id: m.tenant_id,
              local_name_alias: m.local_name_alias,
            },
          });
        }

        if (occupanciesToCreate.length > 0) {
          await tx.locationOccupancy.createMany({
            data: occupanciesToCreate,
            skipDuplicates: true,
          });
        }

        if (locationIdsToMarkOccupied.size > 0) {
          await tx.location.updateMany({
            where: { id: { in: Array.from(locationIdsToMarkOccupied) } },
            data: { occupancy_status: OccupancyStatus.OCCUPIED },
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

        await writeAuditLog(tx, {
          actor_id: auth.user.id,
          action: "VALIDATION_COMMIT",
          entity_type: "ValidationGate",
          entity_id: `BATCH-${new Date().toISOString().slice(0, 10)}`,
          before_json: {
            total_baris_staging: rows.length,
            konflik_ditahan: conflictRows.length + multiTenantQueued,
          },
          after_json: {
            baris_valid_disimpan: validRows.length,
            entitas_induk_terkonsolidasi: byKey.size,
            tenants_created: tenantsToCreate.length,
            locations_created: createdLocationsCount,
            multi_tenant_pending: multiTenantQueued,
            utility_records_created: utilityRecordsToCreate.length,
            skipped_missing_tenant: skippedMissingTenant,
            skipped_missing_location: skippedMissingLocation,
            status:
              conflictRows.length === 0 && multiTenantQueued === 0
                ? "ALL_CLEAN_SSOT"
                : "PARTIAL_COMMIT",
          },
        });

        return {
          committedCount: validRows.length,
          skippedConflicts: conflictRows.length + multiTenantQueued,
        };
      }, BULK_TX_OPTIONS);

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
