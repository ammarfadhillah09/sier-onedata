import { NextRequest, NextResponse } from "next/server";
import { OccupancyStatus, Role, ValidationStatus } from "@prisma/client";
import prisma, { DEFAULT_TX_OPTIONS } from "@/lib/prisma";
import { requireAuth, writeAuditLog } from "@/lib/auth";
import { toValidationGateDTO } from "@/lib/mappers";
import { getRoleLabel, getValidationAuthorityRole } from "@/lib/rbac";
import {
  ensureDefaultUtilityRecordInTx,
  isUtilityLocalCode,
  resolveCodeMappingDivision,
} from "@/lib/utility-defaults";
import { canonicalizeCompanyName } from "@/lib/validationEngine";
import {
  promoteApprovedValidation,
  type ValidationPromotionSummary,
} from "@/lib/validation-promotion";
import type {
  ApiResponse,
  ConflictType as ApiConflictType,
  ReviewValidationRequest,
  Role as ApiRole,
  ValidationGateDTO,
} from "@/types/api";

function readPayloadStr(
  payload: Record<string, unknown>,
  keys: string[]
): string | undefined {
  for (const k of keys) {
    const v = payload[k];
    if (typeof v === "string" && v.trim().length > 0) return v.trim();
  }
  return undefined;
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(req, [
    "BISNIS",
    "ASET",
    "UTILITAS",
    "IT_ADMIN",
  ]);
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  let body: ReviewValidationRequest;

  try {
    body = (await req.json()) as ReviewValidationRequest;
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

  const isApproveMultiTenant = body.action === "APPROVE_MULTI_TENANT";
  const isRejectConflict =
    body.action === "REJECT_CONFLICT" || body.status === "REJECTED";
  const isLegacyApprove =
    !body.action &&
    (body.status === "APPROVED" || body.status === "RESOLVED");

  if (!isApproveMultiTenant && !isRejectConflict && !isLegacyApprove) {
    return NextResponse.json<ApiResponse<null>>(
      {
        success: false,
        data: null,
        error: {
          code: "VALIDATION_ERROR",
          message:
            "Aksi review tidak valid. Gunakan APPROVE_MULTI_TENANT, REJECT_CONFLICT, atau status APPROVED/REJECTED.",
        },
      },
      { status: 400 }
    );
  }

  if (isApproveMultiTenant) {
    const contractNum = body.contractNumber?.trim();
    const resNote = body.resolutionNote?.trim();
    if (!contractNum || !resNote) {
      return NextResponse.json<ApiResponse<null>>(
        {
          success: false,
          data: null,
          error: {
            code: "VALIDATION_ERROR",
            message:
              "Nomor Perjanjian / Kontrak dan Catatan Verifikasi BPO wajib diisi untuk persetujuan Multi-Tenant.",
          },
        },
        { status: 400 }
      );
    }
  }

  try {
    const outcome = await prisma.$transaction(async (tx) => {
      const existing = await tx.validationGate.findUnique({ where: { id } });
      if (!existing) {
        return { kind: "not_found" as const };
      }

      if (existing.status !== ValidationStatus.PENDING) {
        return {
          kind: "already_reviewed" as const,
          currentStatus: existing.status,
        };
      }

      const existingPayloadObj =
        existing.payload_json &&
        typeof existing.payload_json === "object" &&
        !Array.isArray(existing.payload_json)
          ? (existing.payload_json as Record<string, unknown>)
          : {};
      const requiredRole = getValidationAuthorityRole(
        existing.conflict_type as ApiConflictType,
        existingPayloadObj,
        existing.source_division as ApiRole
      );
      if (auth.user.role !== requiredRole) {
        return {
          kind: "forbidden" as const,
          requiredRole,
        };
      }

      if (isApproveMultiTenant) {
        const payload =
          existing.payload_json &&
          typeof existing.payload_json === "object" &&
          !Array.isArray(existing.payload_json)
            ? (existing.payload_json as Record<string, unknown>)
            : {};

        const contractNumber = body.contractNumber!.trim();
        const resolutionNote = body.resolutionNote!.trim();

        const locationId = readPayloadStr(payload, ["location_id"]);
        const kavCode = (
          body.resolved_kavling?.trim() ||
          readPayloadStr(payload, ["sier_kavling_code", "kode_kavling"]) ||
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

        if (!location) {
          throw new Error(
            `Kavling '${kavCode || "-"}' tidak ditemukan di Master Lokasi.`
          );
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
            where: { legal_name: { equals: tenantName, mode: "insensitive" } },
          });
        }
        if (!tenant && tenantName) {
          const standardName = canonicalizeCompanyName(tenantName).standardName;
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
          const targetKey = canonicalizeCompanyName(tenantName).canonicalKey;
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
                canonicalizeCompanyName(t.legal_name).canonicalKey === targetKey
            );
            if (matched) {
              tenant = await tx.tenant.findUnique({
                where: { id: matched.id },
              });
            }
          }
        }

        if (!tenant) {
          throw new Error(
            `Tenant pengaju '${tenantName ?? tenantCode ?? "-"}' tidak ditemukan di Master Tenant.`
          );
        }

        // Check 1: Prevent exact duplicate (locationId + tenantId + contractNumber)
        const existingExact = await tx.locationOccupancy.findUnique({
          where: {
            locationId_tenantId_contractNumber: {
              locationId: location.id,
              tenantId: tenant.id,
              contractNumber,
            },
          },
        });
        if (existingExact && existingExact.status === "ACTIVE") {
          return {
            kind: "duplicate_entry" as const,
            message: `Kombinasi kavling ${location.sier_kavling_code}, tenant ${tenant.sier_tenant_code}, dan kontrak ${contractNumber} sudah tercatat aktif.`,
          };
        }

        const occupancy = await tx.locationOccupancy.upsert({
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
            startDate: new Date(),
          },
        });

        await tx.location.update({
          where: { id: location.id },
          data: { occupancy_status: OccupancyStatus.OCCUPIED },
        });

        const localCode = readPayloadStr(payload, ["local_code", "kode_lokal"]);
        const normalizedLocalCode = localCode?.trim().toUpperCase();
        const rawStatus = readPayloadStr(payload, ["row_status", "status"]);
        const mappedDiv = resolveCodeMappingDivision(
          normalizedLocalCode,
          readPayloadStr(payload, ["source_division"]) ??
            existing.source_division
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

        let autoCreatedMeter: string | null = null;
        if (
          existing.source_division === Role.UTILITAS ||
          isUtilityLocalCode(normalizedLocalCode)
        ) {
          autoCreatedMeter = await ensureDefaultUtilityRecordInTx(tx, {
            tenantId: tenant.id,
            locationId: location.id,
            localCode: normalizedLocalCode,
            tenantCode: tenant.sier_tenant_code,
            kavlingCode: location.sier_kavling_code,
            rawStatus,
          });
        }

        const next = await tx.validationGate.update({
          where: { id },
          data: {
            status: ValidationStatus.RESOLVED,
            reviewed_by: auth.user.id,
            reviewed_at: new Date(),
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

        await writeAuditLog(tx, {
          actor_id: auth.user.id,
          action: "MULTI_TENANT_APPROVED",
          entity_type: "LocationOccupancy",
          entity_id: occupancy.id,
          before_json: {
            validation_gate_id: existing.id,
            status: existing.status,
            conflict_type: existing.conflict_type,
          },
          after_json: {
            validation_gate_id: next.id,
            status: next.status,
            sier_kavling_code: location.sier_kavling_code,
            sier_tenant_code: tenant.sier_tenant_code,
            legal_name: tenant.legal_name,
            occupancyRole: "CO_TENANT",
            contractNumber,
            resolutionNote,
            ...(autoCreatedMeter
              ? { utility_meter_created: autoCreatedMeter }
              : {}),
          },
        });

        return { kind: "ok" as const, updated: next };
      }

      // Legacy APPROVE or REJECT_CONFLICT flow
      let promoted: ValidationPromotionSummary | null = null;
      const targetStatus = isRejectConflict
        ? ValidationStatus.REJECTED
        : ValidationStatus.APPROVED;

      if (targetStatus === ValidationStatus.APPROVED) {
        promoted = await promoteApprovedValidation(tx, existing, {
          resolvedKavling: body.resolved_kavling,
          contractNumber: body.contractNumber,
        });
      }

      const next = await tx.validationGate.update({
        where: { id },
        data: {
          status: targetStatus,
          reviewed_by: auth.user.id,
          reviewed_at: new Date(),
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

      await writeAuditLog(tx, {
        actor_id: auth.user.id,
        action:
          targetStatus === ValidationStatus.APPROVED
            ? "VALIDATION_APPROVED"
            : "VALIDATION_REJECTED",
        entity_type: "ValidationGate",
        entity_id: next.id,
        before_json: { status: existing.status },
        after_json: {
          status: next.status,
          reviewed_by: auth.user.id,
          resolutionNote: body.resolutionNote ?? body.note ?? null,
          ...(promoted ? { promoted_master_data: promoted } : {}),
        },
      });

      return { kind: "ok" as const, updated: next };
    }, DEFAULT_TX_OPTIONS);

    if (outcome.kind === "not_found") {
      return NextResponse.json<ApiResponse<null>>(
        {
          success: false,
          data: null,
          error: {
            code: "NOT_FOUND",
            message: "Antrean validasi tidak ditemukan.",
          },
        },
        { status: 404 }
      );
    }

    if (outcome.kind === "already_reviewed") {
      return NextResponse.json<ApiResponse<null>>(
        {
          success: false,
          data: null,
          error: {
            code: "ALREADY_REVIEWED",
            message: `Antrean validasi sudah berstatus ${outcome.currentStatus} dan tidak dapat diproses ulang.`,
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
            message: `Wewenang eksekusi antrean ini berada pada ${getRoleLabel(outcome.requiredRole)}.`,
          },
        },
        { status: 403 }
      );
    }

    if (outcome.kind === "duplicate_entry") {
      return NextResponse.json<ApiResponse<null>>(
        {
          success: false,
          data: null,
          error: {
            code: "DUPLICATE_ENTRY",
            message: outcome.message,
          },
        },
        { status: 409 }
      );
    }

    return NextResponse.json<ApiResponse<ValidationGateDTO>>({
      success: true,
      data: toValidationGateDTO(outcome.updated),
      error: null,
    });
  } catch (err) {
    return NextResponse.json<ApiResponse<null>>(
      {
        success: false,
        data: null,
        error: {
          code: "REVIEW_FAILED",
          message:
            err instanceof Error
              ? err.message
              : "Gagal memproses review Validation Gate.",
        },
      },
      { status: 400 }
    );
  }
}
