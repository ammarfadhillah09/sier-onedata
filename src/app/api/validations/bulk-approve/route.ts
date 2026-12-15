import { NextRequest, NextResponse } from "next/server";
import {
  ConflictType,
  OccupancyStatus,
  Role,
  ValidationStatus,
} from "@prisma/client";
import prisma, { BULK_TX_OPTIONS } from "@/lib/prisma";
import { requireAuth, writeAuditLog } from "@/lib/auth";
import { getRoleLabel, getValidationAuthorityRole } from "@/lib/rbac";
import {
  ensureDefaultUtilityRecordInTx,
  isUtilityLocalCode,
  resolveCodeMappingDivision,
} from "@/lib/utility-defaults";
import { canonicalizeCompanyName } from "@/lib/validationEngine";
import { promoteApprovedValidation } from "@/lib/validation-promotion";
import type {
  ApiResponse,
  BulkApproveValidationRequest,
  BulkApproveValidationResponseDTO,
  ConflictType as ApiConflictType,
  Role as ApiRole,
} from "@/types/api";

export const maxDuration = 60;

const DEFAULT_BULK_NOTE =
  "Terverifikasi massal oleh PIC divisi berwenang";

function parsePayloadObj(raw: unknown): Record<string, unknown> {
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    return raw as Record<string, unknown>;
  }
  return {};
}

function readPayloadStr(
  payload: Record<string, unknown>,
  keys: string[]
): string | undefined {
  for (const k of keys) {
    const v = payload[k];
    if (typeof v === "string" && v.trim().length > 0) {
      return v.trim();
    }
  }
  return undefined;
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req, [
    "BISNIS",
    "ASET",
    "UTILITAS",
    "IT_ADMIN",
  ]);
  if (auth.errorResponse) return auth.errorResponse;

  let body: BulkApproveValidationRequest;
  try {
    body = (await req.json()) as BulkApproveValidationRequest;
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

  if (!Array.isArray(body.ids) || body.ids.length === 0) {
    return NextResponse.json<ApiResponse<null>>(
      {
        success: false,
        data: null,
        error: {
          code: "VALIDATION_ERROR",
          message: "Daftar ID tiket validasi wajib disertakan.",
        },
      },
      { status: 400 }
    );
  }

  const uniqueIds = Array.from(
    new Set(
      body.ids
        .map((id) => (typeof id === "string" ? id.trim() : ""))
        .filter((id) => id.length > 0)
    )
  );

  if (uniqueIds.length === 0) {
    return NextResponse.json<ApiResponse<null>>(
      {
        success: false,
        data: null,
        error: {
          code: "VALIDATION_ERROR",
          message: "Daftar ID tiket validasi tidak valid.",
        },
      },
      { status: 400 }
    );
  }

  const verificationNote =
    body.verificationNote?.trim() || DEFAULT_BULK_NOTE;
  const contractOverrides =
    body.contractOverrides && typeof body.contractOverrides === "object"
      ? body.contractOverrides
      : {};

  try {
    const outcome = await prisma.$transaction(
      async (tx) => {
        const pendingGates = await tx.validationGate.findMany({
          where: {
            id: { in: uniqueIds },
            status: ValidationStatus.PENDING,
          },
          orderBy: { created_at: "asc" },
        });

        if (pendingGates.length === 0) {
          return { kind: "no_pending_found" as const };
        }

        const authorizedGates = pendingGates.filter((gate) => {
          const payloadObj = parsePayloadObj(gate.payload_json);
          const requiredRole = getValidationAuthorityRole(
            gate.conflict_type as ApiConflictType,
            payloadObj,
            gate.source_division as ApiRole
          );
          return auth.user.role === requiredRole;
        });

        if (authorizedGates.length === 0) {
          return { kind: "forbidden" as const };
        }

        const now = new Date();
        const currentYear = now.getFullYear();
        const resolvedMultiTenantIds: string[] = [];
        const approvedStandardIds: string[] = [];
        const approvedIds: string[] = [];
        const skippedCount = uniqueIds.length - authorizedGates.length;

        for (const gate of authorizedGates) {
          const payload = parsePayloadObj(gate.payload_json);

          if (gate.conflict_type === ConflictType.MULTI_TENANT_KAVLING) {
            const locationId = readPayloadStr(payload, ["location_id"]);
            const kavCode = (
              readPayloadStr(payload, ["sier_kavling_code", "kode_kavling"]) ??
              ""
            ).toUpperCase();

            let location = locationId
              ? await tx.location.findUnique({ where: { id: locationId } })
              : null;
            if (!location && kavCode) {
              location = await tx.location.findUnique({
                where: { sier_kavling_code: kavCode },
              });
            }

            const tenantId = readPayloadStr(payload, ["tenant_id"]);
            const tenantCode = readPayloadStr(payload, [
              "proposed_tenant_code",
              "sier_tenant_code",
            ]);
            const tenantName = readPayloadStr(payload, [
              "proposed_tenant_name",
              "legal_name",
              "nama_tenant",
            ]);

            let tenant = tenantId
              ? await tx.tenant.findUnique({ where: { id: tenantId } })
              : null;
            if (!tenant && tenantName) {
              tenant = await tx.tenant.findFirst({
                where: {
                  legal_name: { equals: tenantName, mode: "insensitive" },
                },
              });
            }
            if (!tenant && tenantName) {
              const standardName =
                canonicalizeCompanyName(tenantName).standardName;
              if (
                standardName &&
                standardName.toLowerCase() !== tenantName.toLowerCase()
              ) {
                tenant = await tx.tenant.findFirst({
                  where: {
                    legal_name: { equals: standardName, mode: "insensitive" },
                  },
                });
              }
            }
            if (!tenant && tenantCode) {
              tenant = await tx.tenant.findUnique({
                where: { sier_tenant_code: tenantCode },
              });
            }
            if (!tenant && tenantName) {
              const targetKey =
                canonicalizeCompanyName(tenantName).canonicalKey;
              if (targetKey) {
                const allTenants = await tx.tenant.findMany({
                  select: {
                    id: true,
                    sier_tenant_code: true,
                    legal_name: true,
                  },
                });
                const matched = allTenants.find(
                  (t) =>
                    canonicalizeCompanyName(t.legal_name).canonicalKey ===
                    targetKey
                );
                if (matched) {
                  tenant = await tx.tenant.findUnique({
                    where: { id: matched.id },
                  });
                }
              }
            }

            if (!location) {
              throw new Error(
                `Kavling '${kavCode || locationId || gate.id}' tidak ditemukan di Master Lokasi.`
              );
            }
            if (!tenant) {
              throw new Error(
                `Tenant pengaju '${tenantName ?? tenantCode ?? tenantId ?? gate.id}' tidak ditemukan di Master Tenant.`
              );
            }

            const overrideContract = contractOverrides[gate.id]?.trim();
            const defaultContract = readPayloadStr(payload, [
              "contract_number",
              "contractNumber",
            ]);
            const contractNumber =
              overrideContract ||
              defaultContract ||
              `KTR-${currentYear}-${tenant.sier_tenant_code.slice(-3)}-${location.sier_kavling_code}`;

            const existingActiveOcc = await tx.locationOccupancy.findFirst({
              where: {
                locationId: location.id,
                tenantId: tenant.id,
                status: "ACTIVE",
              },
            });
            if (!existingActiveOcc) {
              await tx.locationOccupancy.upsert({
                where: {
                  locationId_tenantId_contractNumber: {
                    locationId: location.id,
                    tenantId: tenant.id,
                    contractNumber,
                  },
                },
                update: {
                  occupancyRole: "CO_TENANT",
                  status: "ACTIVE",
                  endDate: null,
                },
                create: {
                  locationId: location.id,
                  tenantId: tenant.id,
                  contractNumber,
                  occupancyRole: "CO_TENANT",
                  status: "ACTIVE",
                  startDate: now,
                },
              });
            }

            if (location.occupancy_status !== OccupancyStatus.OCCUPIED) {
              await tx.location.update({
                where: { id: location.id },
                data: { occupancy_status: OccupancyStatus.OCCUPIED },
              });
            }

            const localCode = readPayloadStr(payload, [
              "local_code",
              "kode_lokal",
            ]);
            const normalizedLocalCode = localCode?.trim().toUpperCase();
            const rawStatus = readPayloadStr(payload, ["row_status", "status"]);
            const mappedDiv = resolveCodeMappingDivision(
              normalizedLocalCode,
              readPayloadStr(payload, ["source_division"]) ??
                gate.source_division
            );

            if (normalizedLocalCode && mappedDiv) {
              await tx.codeMapping.upsert({
                where: {
                  division_local_code: {
                    division: mappedDiv,
                    local_code: normalizedLocalCode,
                  },
                },
                update: {
                  tenant_id: tenant.id,
                  local_name_alias: tenantName ?? tenant.legal_name,
                },
                create: {
                  tenant_id: tenant.id,
                  division: mappedDiv,
                  local_code: normalizedLocalCode,
                  local_name_alias: tenantName ?? tenant.legal_name,
                },
              });
            }

            if (
              gate.source_division === Role.UTILITAS ||
              isUtilityLocalCode(normalizedLocalCode)
            ) {
              await ensureDefaultUtilityRecordInTx(tx, {
                tenantId: tenant.id,
                locationId: location.id,
                localCode: normalizedLocalCode,
                tenantCode: tenant.sier_tenant_code,
                kavlingCode: location.sier_kavling_code,
                rawStatus,
              });
            }

            resolvedMultiTenantIds.push(gate.id);
            approvedIds.push(gate.id);
            continue;
          }

          // Standard promotion (DUPLICATE_TENANT, FORMAT_MISMATCH, DOUBLE_KAVLING, DUPLICATE_ENTRY, NONE)
          const rawPeers = Array.isArray(payload.peers)
            ? (payload.peers as Array<{
                divisi?: unknown;
                kodeKavling?: unknown;
              }>)
            : [];
          const asetPeerKavling = rawPeers.find(
            (p) =>
              typeof p.divisi === "string" &&
              p.divisi.trim().toUpperCase() === "ASET" &&
              typeof p.kodeKavling === "string" &&
              p.kodeKavling.trim().length > 0
          )?.kodeKavling as string | undefined;
          const firstPeerKavling = rawPeers.find(
            (p) =>
              typeof p.kodeKavling === "string" &&
              p.kodeKavling.trim().length > 0
          )?.kodeKavling as string | undefined;

          const resolvedKavling =
            readPayloadStr(payload, ["sier_kavling_code", "kode_kavling"]) ||
            asetPeerKavling?.trim() ||
            firstPeerKavling?.trim();

          const overrideContract = contractOverrides[gate.id]?.trim();

          await promoteApprovedValidation(tx, gate, {
            resolvedKavling,
            contractNumber: overrideContract || undefined,
          });

          approvedStandardIds.push(gate.id);
          approvedIds.push(gate.id);
        }

        if (resolvedMultiTenantIds.length > 0) {
          await tx.validationGate.updateMany({
            where: { id: { in: resolvedMultiTenantIds } },
            data: {
              status: ValidationStatus.RESOLVED,
              reviewed_by: auth.user.id,
              reviewed_at: now,
            },
          });
        }

        if (approvedStandardIds.length > 0) {
          await tx.validationGate.updateMany({
            where: { id: { in: approvedStandardIds } },
            data: {
              status: ValidationStatus.APPROVED,
              reviewed_by: auth.user.id,
              reviewed_at: now,
            },
          });
        }

        if (approvedIds.length > 0) {
          await writeAuditLog(tx, {
            actor_id: auth.user.id,
            action: "VALIDATION_BULK_APPROVED",
            entity_type: "ValidationGate",
            entity_id: `BULK-${now.toISOString().slice(0, 10)}`,
            before_json: {
              requested_count: uniqueIds.length,
              pending_found: pendingGates.length,
            },
            after_json: {
              approved_count: approvedIds.length,
              skipped_count: skippedCount,
              multi_tenant_resolved: resolvedMultiTenantIds.length,
              standard_approved: approvedStandardIds.length,
              approved_ids: approvedIds,
              reviewer_division: auth.user.role,
              verification_note: verificationNote,
            },
          });
        }

        return {
          kind: "ok" as const,
          approvedCount: approvedIds.length,
          skippedCount,
          approvedIds,
        };
      },
      BULK_TX_OPTIONS
    );

    if (outcome.kind === "no_pending_found") {
      return NextResponse.json<ApiResponse<null>>(
        {
          success: false,
          data: null,
          error: {
            code: "NO_PENDING_TICKETS",
            message:
              "Tidak ada tiket berstatus PENDING dari daftar ID yang dikirim.",
          },
        },
        { status: 409 }
      );
    }

    if (outcome.kind === "forbidden") {
      return NextResponse.json<ApiResponse<null>>(
        {
          success: false,
          data: null,
          error: {
            code: "FORBIDDEN",
            message: `${getRoleLabel(auth.user.role)} tidak memiliki wewenang untuk menyetujui tiket yang dipilih.`,
          },
        },
        { status: 403 }
      );
    }

    const message =
      outcome.skippedCount > 0
        ? `${outcome.approvedCount} tiket berhasil disetujui massal dan dicatat ke Audit Log (${outcome.skippedCount} tiket dilewati karena di luar wewenang atau sudah diproses).`
        : `${outcome.approvedCount} tiket berhasil disetujui massal dan dicatat ke Audit Log.`;

    return NextResponse.json<ApiResponse<BulkApproveValidationResponseDTO>>({
      success: true,
      data: {
        approvedCount: outcome.approvedCount,
        skippedCount: outcome.skippedCount,
        approvedIds: outcome.approvedIds,
        message,
      },
      error: null,
    });
  } catch (err) {
    return NextResponse.json<ApiResponse<null>>(
      {
        success: false,
        data: null,
        error: {
          code: "BULK_APPROVE_FAILED",
          message:
            err instanceof Error
              ? err.message
              : "Gagal memproses persetujuan massal Validation Gate.",
        },
      },
      { status: 400 }
    );
  }
}
