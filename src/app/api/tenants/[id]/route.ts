import { NextRequest, NextResponse } from "next/server";
import { TenantStatus } from "@prisma/client";
import prisma from "@/lib/prisma";
import { requireAuth, writeAuditLog } from "@/lib/auth";
import { toTenantDTO } from "@/lib/mappers";
import type { ApiResponse, TenantDTO } from "@/types/api";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(req, ["BISNIS"]);
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  let body: {
    legal_name?: string;
    nib_npwp?: string | null;
    industry_sector?: string;
    status?: TenantStatus;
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
      const existing = await tx.tenant.findUnique({ where: { id } });
      if (!existing) {
        return null;
      }

      const beforeJson = {
        legal_name: existing.legal_name,
        nib_npwp: existing.nib_npwp,
        industry_sector: existing.industry_sector,
        status: existing.status,
      };

      const next = await tx.tenant.update({
        where: { id },
        data: {
          legal_name: body.legal_name?.trim() ?? existing.legal_name,
          nib_npwp:
            body.nib_npwp !== undefined
              ? body.nib_npwp?.trim() || null
              : existing.nib_npwp,
          industry_sector:
            body.industry_sector?.trim() ?? existing.industry_sector,
          status: (body.status as TenantStatus) ?? existing.status,
        },
        include: {
          locations: true,
          code_mappings: true,
          utility_records: true,
        },
      });

      await writeAuditLog(tx, {
        actor_id: auth.user.id,
        action: "TENANT_UPDATED",
        entity_type: "Tenant",
        entity_id: next.id,
        before_json: beforeJson,
        after_json: {
          legal_name: next.legal_name,
          nib_npwp: next.nib_npwp,
          industry_sector: next.industry_sector,
          status: next.status,
        },
      });

      return next;
    });

    if (!updated) {
      return NextResponse.json<ApiResponse<null>>(
        {
          success: false,
          data: null,
          error: { code: "NOT_FOUND", message: "Tenant tidak ditemukan." },
        },
        { status: 404 }
      );
    }

    return NextResponse.json<ApiResponse<TenantDTO>>({
      success: true,
      data: toTenantDTO(updated),
      error: null,
    });
  } catch (err) {
    return NextResponse.json<ApiResponse<null>>(
      {
        success: false,
        data: null,
        error: {
          code: "UPDATE_TENANT_FAILED",
          message:
            err instanceof Error
              ? err.message
              : "Gagal memperbarui Master Tenant.",
        },
      },
      { status: 400 }
    );
  }
}
