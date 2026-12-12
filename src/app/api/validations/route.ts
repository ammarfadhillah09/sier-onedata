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
  compileSafeRegex,
  DEFAULT_KAVLING_PATTERN,
  DEFAULT_TENANT_PREFIX_PATTERN,
} from "@/lib/validation-rules";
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
      const result = await prisma.$transaction(
        async (tx) => {
          const byKey = new Map<string, ValidatedStagingRow[]>();
          for (const r of validRows) {
            const list = byKey.get(r.canonicalKey) ?? [];
            list.push(r);
            byKey.set(r.canonicalKey, list);
          }

          // Prefetch master data, active occupancies, and active validation rules once to avoid N+1 round-trips
          const [
            existingTenants,
            existingLocations,
            existingCodeMappings,
            existingActiveOccupancies,
            activeValidationRules,
          ] = await Promise.all([
            tx.tenant.findMany(),
            tx.location.findMany(),
            tx.codeMapping.findMany(),
            tx.locationOccupancy.findMany({
              where: { status: "ACTIVE" },
              include: {
                tenant: {
                  select: { id: true, sier_tenant_code: true, legal_name: true },
                },
              },
            }),
            tx.validationRule.findMany({
              where: { is_active: true },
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

          let tenantCounter = existingTenants.length;
          const tenantsByCode = new Map<string, (typeof existingTenants)[number]>();
          const tenantsByLowerName = new Map<
            string,
            (typeof existingTenants)[number]
          >();
          const indexTenant = (t: (typeof existingTenants)[number]) => {
            tenantsByCode.set(t.sier_tenant_code, t);
            tenantsByLowerName.set(t.legal_name.toLowerCase(), t);
          };
          for (const t of existingTenants) {
            indexTenant(t);
          }

          const locationsByKavling = new Map<
            string,
            (typeof existingLocations)[number]
          >();
          for (const l of existingLocations) {
            locationsByKavling.set(l.sier_kavling_code.toUpperCase(), l);
          }

          type CachedCodeMapping = {
            id: string | null;
            tenant_id: string;
            division: Division;
            local_code: string;
            local_name_alias: string;
          };
          const codeMappingsByDivCode = new Map<string, CachedCodeMapping>();
          for (const m of existingCodeMappings) {
            codeMappingsByDivCode.set(`${m.division}::${m.local_code}`, m);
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
          }

          const pendingNewMappings = new Map<
            string,
            Prisma.CodeMappingCreateManyInput
          >();
          const newOccupanciesToCreate: Prisma.LocationOccupancyCreateManyInput[] =
            [];
          const locationIdsToMarkOccupied = new Set<string>();
          const validationGatesToCreate: Prisma.ValidationGateCreateManyInput[] =
            [];

          let multiTenantQueued = 0;
          let formatMismatchQueued = 0;

          for (const [, groupRows] of byKey.entries()) {
            const first = groupRows[0];
            const standardName = (
              first.isNormalized ? first.normalizedName : first.suggestedName
            ).trim();
            const kavCode = first.resolvedKavling.trim().toUpperCase();

            // Dynamic rule check from validation_rules (TENANT_PREFIX & KAVLING_FORMAT)
            if (tenantPrefixRule && !dynamicTenantPrefixRegex.test(standardName)) {
              formatMismatchQueued += groupRows.length;
              validationGatesToCreate.push({
                submitted_by: auth.user.id,
                source_division: auth.user.role as Role,
                payload_json: {
                  sier_tenant_code: first.suggestedTenantCode,
                  legal_name: standardName,
                  sier_kavling_code: kavCode || first.resolvedKavling,
                  rule_code: "TENANT_PREFIX",
                  expected_pattern: tenantPrefixRule.pattern,
                } as unknown as Prisma.InputJsonObject,
                conflict_type: ConflictType.FORMAT_MISMATCH,
                conflict_detail: `Nama tenant "${standardName}" tidak memenuhi aturan Kamus Data TENANT_PREFIX (${tenantPrefixRule.pattern}).`,
                status: ValidationStatus.PENDING,
              });
              continue;
            }

            if (
              kavlingRule &&
              kavCode &&
              !dynamicKavlingRegex.test(kavCode) &&
              !sierFallbackKavlingRegex.test(kavCode)
            ) {
              formatMismatchQueued += groupRows.length;
              validationGatesToCreate.push({
                submitted_by: auth.user.id,
                source_division: auth.user.role as Role,
                payload_json: {
                  sier_tenant_code: first.suggestedTenantCode,
                  legal_name: standardName,
                  sier_kavling_code: kavCode,
                  rule_code: "KAVLING_FORMAT",
                  expected_pattern: kavlingRule.pattern,
                } as unknown as Prisma.InputJsonObject,
                conflict_type: ConflictType.FORMAT_MISMATCH,
                conflict_detail: `Kode kavling "${kavCode}" tidak memenuhi aturan Kamus Data KAVLING_FORMAT (${kavlingRule.pattern}).`,
                status: ValidationStatus.PENDING,
              });
              continue;
            }

            let tenant =
              (first.suggestedTenantCode
                ? tenantsByCode.get(first.suggestedTenantCode)
                : undefined) ?? tenantsByLowerName.get(standardName.toLowerCase());

            if (!tenant) {
              tenantCounter++;
              let code =
                first.suggestedTenantCode &&
                !first.suggestedTenantCode.includes("NEW") &&
                !tenantsByCode.has(first.suggestedTenantCode)
                  ? first.suggestedTenantCode
                  : `SIER-TNT-${String(tenantCounter).padStart(3, "0")}`;
              while (tenantsByCode.has(code)) {
                tenantCounter++;
                code = `SIER-TNT-${String(tenantCounter).padStart(3, "0")}`;
              }

              tenant = await tx.tenant.create({
                data: {
                  sier_tenant_code: code,
                  legal_name: standardName,
                  industry_sector: "Industri Kawasan SIER",
                  status: TenantStatus.ACTIVE,
                },
              });
              indexTenant(tenant);
            } else if (tenant.legal_name !== standardName) {
              const prevLower = tenant.legal_name.toLowerCase();
              tenant = await tx.tenant.update({
                where: { id: tenant.id },
                data: { legal_name: standardName },
              });
              if (tenantsByLowerName.get(prevLower)?.id === tenant.id) {
                tenantsByLowerName.delete(prevLower);
              }
              indexTenant(tenant);
              for (const occs of activeOccsByLocationId.values()) {
                for (const occ of occs) {
                  if (occ.tenantId === tenant.id) {
                    occ.tenant.legal_name = tenant.legal_name;
                  }
                }
              }
            }

            for (const r of groupRows) {
              const division = r.divisi as Division;
              const mapKey = `${division}::${r.kodeLokal}`;
              const cached = codeMappingsByDivCode.get(mapKey);

              if (!cached) {
                const payload: Prisma.CodeMappingCreateManyInput = {
                  tenant_id: tenant.id,
                  division,
                  local_code: r.kodeLokal,
                  local_name_alias: r.namaTenant,
                };
                pendingNewMappings.set(mapKey, payload);
                codeMappingsByDivCode.set(mapKey, {
                  id: null,
                  ...payload,
                });
              } else if (
                cached.tenant_id !== tenant.id ||
                cached.local_name_alias !== r.namaTenant
              ) {
                if (cached.id === null) {
                  const updatedPayload: Prisma.CodeMappingCreateManyInput = {
                    tenant_id: tenant.id,
                    division,
                    local_code: r.kodeLokal,
                    local_name_alias: r.namaTenant,
                  };
                  pendingNewMappings.set(mapKey, updatedPayload);
                  codeMappingsByDivCode.set(mapKey, {
                    id: null,
                    ...updatedPayload,
                  });
                } else {
                  const updatedMap = await tx.codeMapping.update({
                    where: { id: cached.id },
                    data: {
                      tenant_id: tenant.id,
                      local_name_alias: r.namaTenant,
                    },
                  });
                  codeMappingsByDivCode.set(mapKey, updatedMap);
                }
              }
            }

            if (kavCode) {
              let loc = locationsByKavling.get(kavCode);
              if (!loc) {
                loc = await tx.location.create({
                  data: {
                    sier_kavling_code: kavCode,
                    zone_block: "Kawasan Industri SIER",
                    area_sqm: 4500,
                    occupancy_status: OccupancyStatus.OCCUPIED,
                  },
                });
                locationsByKavling.set(kavCode, loc);
              }

              const activeOnLoc = activeOccsByLocationId.get(loc.id) ?? [];

              const contractNum = `KTR-${new Date().getFullYear()}-${tenant.sier_tenant_code.slice(-3)}-${kavCode}`;

              // Check 1: Exact duplicate (locationId + tenantId + contractNumber)
              const exactDup = activeOnLoc.find(
                (o) =>
                  o.tenantId === tenant!.id &&
                  o.contractNumber.toLowerCase() === contractNum.toLowerCase()
              );

              if (exactDup) {
                // Already recorded with exact contract; skip silently in batch
                continue;
              }

              // Check 2: Kavling occupied by a different tenant -> route to MULTI_TENANT_KAVLING gate
              const otherActive = activeOnLoc.find(
                (o) => o.tenantId !== tenant!.id
              );

              if (otherActive) {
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
                  } as unknown as Prisma.InputJsonObject,
                  conflict_type: ConflictType.MULTI_TENANT_KAVLING,
                  conflict_detail: `Kavling ${kavCode} saat ini ditempati oleh ${otherActive.tenant.legal_name}. Pengajuan baru masuk untuk ${tenant.legal_name}.`,
                  status: ValidationStatus.PENDING,
                });
              } else {
                const tenantActiveCount =
                  activeOccCountByTenantId.get(tenant.id) ?? 0;
                newOccupanciesToCreate.push({
                  locationId: loc.id,
                  tenantId: tenant.id,
                  contractNumber: contractNum,
                  occupancyRole: tenantActiveCount > 0 ? "EXPANSION" : "PRIMARY",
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
                activeOccsByLocationId.set(loc.id, activeOnLoc);
                activeOccCountByTenantId.set(tenant.id, tenantActiveCount + 1);

                if (loc.occupancy_status !== OccupancyStatus.OCCUPIED) {
                  locationIdsToMarkOccupied.add(loc.id);
                  loc.occupancy_status = OccupancyStatus.OCCUPIED;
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
              } as unknown as Prisma.InputJsonObject,
              conflict_type: ConflictType.DOUBLE_KAVLING,
              conflict_detail: detail,
              status: ValidationStatus.PENDING,
            });
          }

          if (pendingNewMappings.size > 0) {
            await tx.codeMapping.createMany({
              data: Array.from(pendingNewMappings.values()),
            });
          }

          if (newOccupanciesToCreate.length > 0) {
            await tx.locationOccupancy.createMany({
              data: newOccupanciesToCreate,
            });
          }

          if (locationIdsToMarkOccupied.size > 0) {
            await tx.location.updateMany({
              where: { id: { in: Array.from(locationIdsToMarkOccupied) } },
              data: { occupancy_status: OccupancyStatus.OCCUPIED },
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
              konflik_ditahan:
                conflictRows.length + multiTenantQueued + formatMismatchQueued,
            },
            after_json: {
              baris_valid_disimpan: validRows.length - formatMismatchQueued,
              entitas_induk_terkonsolidasi: byKey.size,
              multi_tenant_pending: multiTenantQueued,
              format_mismatch_pending: formatMismatchQueued,
              status:
                conflictRows.length === 0 &&
                multiTenantQueued === 0 &&
                formatMismatchQueued === 0
                  ? "ALL_CLEAN_SSOT"
                  : "PARTIAL_COMMIT",
            },
          });

          return {
            committedCount: validRows.length - formatMismatchQueued,
            skippedConflicts:
              conflictRows.length + multiTenantQueued + formatMismatchQueued,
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
