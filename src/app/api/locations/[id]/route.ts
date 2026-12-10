import { NextRequest, NextResponse } from "next/server";
import { Division, OccupancyStatus } from "@prisma/client";
import prisma from "@/lib/prisma";
import { requireAuth, writeAuditLog } from "@/lib/auth";
import { upsertDivisionCodeMapping } from "@/lib/code-mapping";
import { toLocationDTO } from "@/lib/mappers";
import type { ApiResponse, LocationDTO, UpdateLocationRequest } from "@/types/api";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(req, ["ASET", "IT_ADMIN"]);
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  let body: UpdateLocationRequest;

  try {
    body = (await req.json()) as UpdateLocationRequest;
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
      const existing = await tx.location.findUnique({ where: { id } });
      if (!existing) return null;

      const beforeJson = {
        zone_block: existing.zone_block,
        area_sqm: existing.area_sqm,
        occupancy_status: existing.occupancy_status,
        tenant_id: existing.tenant_id,
      };

      const next = await tx.location.update({
        where: { id },
        data: {
          zone_block: body.zone_block?.trim() ?? existing.zone_block,
          area_sqm:
            body.area_sqm !== undefined
              ? Number(body.area_sqm)
              : existing.area_sqm,
          occupancy_status:
            (body.occupancy_status as OccupancyStatus) ??
            existing.occupancy_status,
          tenant_id:
            body.tenant_id !== undefined
              ? body.tenant_id || null
              : existing.tenant_id,
        },
        include: {
          tenant: {
            select: {
              id: true,
              sier_tenant_code: true,
              legal_name: true,
              status: true,
            },
          },
        },
      });

      let savedAsetCode: string | null = null;
      if (next.tenant_id && body.local_code_aset?.trim()) {
        savedAsetCode = await upsertDivisionCodeMapping(tx, {
          tenantId: next.tenant_id,
          division: Division.ASET,
          localCode: body.local_code_aset,
        });
      }

      await writeAuditLog(tx, {
        actor_id: auth.user.id,
        action: "LOCATION_UPDATED",
        entity_type: "Location",
        entity_id: next.id,
        before_json: beforeJson,
        after_json: {
          sier_kavling_code: next.sier_kavling_code,
          zone_block: next.zone_block,
          area_sqm: next.area_sqm,
          occupancy_status: next.occupancy_status,
          tenant_id: next.tenant_id,
          ...(savedAsetCode ? { local_code_aset: savedAsetCode } : {}),
        },
      });

      return next;
    });

    if (!updated) {
      return NextResponse.json<ApiResponse<null>>(
        {
          success: false,
          data: null,
          error: { code: "NOT_FOUND", message: "Kavling tidak ditemukan." },
        },
        { status: 404 }
      );
    }

    return NextResponse.json<ApiResponse<LocationDTO>>({
      success: true,
      data: toLocationDTO(updated),
      error: null,
    });
  } catch (err) {
    return NextResponse.json<ApiResponse<null>>(
      {
        success: false,
        data: null,
        error: {
          code: "UPDATE_LOCATION_FAILED",
          message:
            err instanceof Error
              ? err.message
              : "Gagal memperbarui Master Lokasi.",
        },
      },
      { status: 400 }
    );
  }
}
