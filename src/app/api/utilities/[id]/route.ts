import { NextRequest, NextResponse } from "next/server";
import { Division, UtilityType } from "@prisma/client";
import prisma, { DEFAULT_TX_OPTIONS } from "@/lib/prisma";
import { requireAuth, writeAuditLog } from "@/lib/auth";
import { upsertDivisionCodeMapping } from "@/lib/code-mapping";
import { toUtilityRecordDTO } from "@/lib/mappers";
import type { ApiResponse, UtilityRecordDTO } from "@/types/api";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(req, ["UTILITAS"]);
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  let body: {
    utility_type?: UtilityType;
    meter_number?: string;
    monthly_usage?: number;
    billing_period?: string;
    is_active?: boolean;
    local_code_utilitas?: string | null;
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

  try {
    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.utilityRecord.findUnique({ where: { id } });
      if (!existing) return null;

      const beforeJson = {
        utility_type: existing.utility_type,
        meter_number: existing.meter_number,
        monthly_usage: existing.monthly_usage,
        billing_period: existing.billing_period,
        is_active: existing.is_active,
      };

      const nextIsActive =
        typeof body.is_active === "boolean"
          ? body.is_active
          : existing.is_active;

      const next = await tx.utilityRecord.update({
        where: { id },
        data: {
          utility_type:
            (body.utility_type as UtilityType) ?? existing.utility_type,
          meter_number:
            body.meter_number?.trim().toUpperCase() ?? existing.meter_number,
          monthly_usage:
            body.monthly_usage !== undefined
              ? Number(body.monthly_usage)
              : existing.monthly_usage,
          billing_period:
            body.billing_period?.trim() ?? existing.billing_period,
          is_active: nextIsActive,
        },
        include: {
          tenant: {
            select: {
              id: true,
              sier_tenant_code: true,
              legal_name: true,
            },
          },
          location: {
            select: {
              id: true,
              sier_kavling_code: true,
              zone_block: true,
            },
          },
        },
      });

      let savedUtilitasCode: string | null = null;
      if (next.tenant_id && body.local_code_utilitas?.trim()) {
        savedUtilitasCode = await upsertDivisionCodeMapping(tx, {
          tenantId: next.tenant_id,
          division: Division.UTILITAS,
          localCode: body.local_code_utilitas,
        });
      }

      const auditAction =
        existing.is_active !== next.is_active
          ? next.is_active
            ? "UTILITY_RESTORED"
            : "UTILITY_ARCHIVED"
          : "UTILITY_UPDATED";

      await writeAuditLog(tx, {
        actor_id: auth.user.id,
        action: auditAction,
        entity_type: "UtilityRecord",
        entity_id: next.id,
        before_json: beforeJson,
        after_json: {
          utility_type: next.utility_type,
          meter_number: next.meter_number,
          monthly_usage: next.monthly_usage,
          billing_period: next.billing_period,
          is_active: next.is_active,
          ...(savedUtilitasCode
            ? { local_code_utilitas: savedUtilitasCode }
            : {}),
        },
      });

      return next;
    }, DEFAULT_TX_OPTIONS);

    if (!updated) {
      return NextResponse.json<ApiResponse<null>>(
        {
          success: false,
          data: null,
          error: {
            code: "NOT_FOUND",
            message: "Data utilitas tidak ditemukan.",
          },
        },
        { status: 404 }
      );
    }

    return NextResponse.json<ApiResponse<UtilityRecordDTO>>({
      success: true,
      data: toUtilityRecordDTO(updated),
      error: null,
    });
  } catch (err) {
    return NextResponse.json<ApiResponse<null>>(
      {
        success: false,
        data: null,
        error: {
          code: "UPDATE_UTILITY_FAILED",
          message:
            err instanceof Error
              ? err.message
              : "Gagal memperbarui Master Utilitas.",
        },
      },
      { status: 400 }
    );
  }
}
