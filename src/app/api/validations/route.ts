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
import prisma from "@/lib/prisma";
import { requireAuth, writeAuditLog } from "@/lib/auth";
import { toValidationGateDTO } from "@/lib/mappers";
import type { ApiResponse, ValidationGateDTO } from "@/types/api";
import type { ValidatedStagingRow } from "@/types/frontend";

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

        let tenantCounter = await tx.tenant.count();

        for (const [, groupRows] of byKey.entries()) {
          const first = groupRows[0];
          const standardName = (
            first.isNormalized ? first.normalizedName : first.suggestedName
          ).trim();
          const kavCode = first.resolvedKavling.trim().toUpperCase();

          let tenant = await tx.tenant.findFirst({
            where: {
              OR: [
                { sier_tenant_code: first.suggestedTenantCode },
                { legal_name: { equals: standardName, mode: "insensitive" } },
              ],
            },
          });

          if (!tenant) {
            tenantCounter++;
            const code =
              first.suggestedTenantCode &&
              !first.suggestedTenantCode.includes("NEW")
                ? first.suggestedTenantCode
                : `SIER-TNT-${String(tenantCounter).padStart(3, "0")}`;

            tenant = await tx.tenant.create({
              data: {
                sier_tenant_code: code,
                legal_name: standardName,
                industry_sector: "Industri Kawasan SIER",
                status: TenantStatus.ACTIVE,
              },
            });
          } else if (tenant.legal_name !== standardName) {
            tenant = await tx.tenant.update({
              where: { id: tenant.id },
              data: { legal_name: standardName },
            });
          }

          for (const r of groupRows) {
            await tx.codeMapping.upsert({
              where: {
                division_local_code: {
                  division: r.divisi as Division,
                  local_code: r.kodeLokal,
                },
              },
              update: {
                tenant_id: tenant.id,
                local_name_alias: r.namaTenant,
              },
              create: {
                tenant_id: tenant.id,
                division: r.divisi as Division,
                local_code: r.kodeLokal,
                local_name_alias: r.namaTenant,
              },
            });
          }

          if (kavCode) {
            await tx.location.upsert({
              where: { sier_kavling_code: kavCode },
              update: {
                tenant_id: tenant.id,
                occupancy_status: OccupancyStatus.OCCUPIED,
              },
              create: {
                sier_kavling_code: kavCode,
                zone_block: "Kawasan Industri SIER",
                area_sqm: 4500,
                occupancy_status: OccupancyStatus.OCCUPIED,
                tenant_id: tenant.id,
              },
            });
          }
        }

        // Persist conflict rows as PENDING ValidationGate entries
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
          await tx.validationGate.create({
            data: {
              submitted_by: auth.user.id,
              source_division: auth.user.role as Role,
              payload_json: {
                sier_tenant_code: sample.suggestedTenantCode,
                legal_name: sample.suggestedName,
                peers: sample.conflictPeers ?? [],
              } as unknown as Prisma.InputJsonObject,
              conflict_type: ConflictType.DOUBLE_KAVLING,
              conflict_detail: detail,
              status: ValidationStatus.PENDING,
            },
          });
        }

        await writeAuditLog(tx, {
          actor_id: auth.user.id,
          action: "VALIDATION_COMMIT",
          entity_type: "ValidationGate",
          entity_id: `BATCH-${new Date().toISOString().slice(0, 10)}`,
          before_json: {
            total_baris_staging: rows.length,
            konflik_ditahan: conflictRows.length,
          },
          after_json: {
            baris_valid_disimpan: validRows.length,
            entitas_induk_terkonsolidasi: byKey.size,
            status:
              conflictRows.length === 0 ? "ALL_CLEAN_SSOT" : "PARTIAL_COMMIT",
          },
        });

        return {
          committedCount: validRows.length,
          skippedConflicts: conflictRows.length,
        };
      });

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

  // Single validation submission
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
    const created = await prisma.validationGate.create({
      data: {
        submitted_by: auth.user.id,
        source_division: auth.user.role as Role,
        payload_json: body.payload_json as Prisma.InputJsonObject,
        conflict_type: body.conflict_type ?? ConflictType.NONE,
        conflict_detail: body.conflict_detail ?? null,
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
