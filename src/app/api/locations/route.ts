import { NextRequest, NextResponse } from "next/server";
import { OccupancyStatus } from "@prisma/client";
import prisma from "@/lib/prisma";
import { requireAuth, writeAuditLog } from "@/lib/auth";
import { toLocationDTO } from "@/lib/mappers";
import type { ApiResponse, LocationDTO } from "@/types/api";

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const locations = await prisma.location.findMany({
      orderBy: { sier_kavling_code: "asc" },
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

    return NextResponse.json<ApiResponse<LocationDTO[]>>({
      success: true,
      data: locations.map(toLocationDTO),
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
            err instanceof Error ? err.message : "Gagal memuat data kavling.",
        },
      },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req, ["ASET"]);
  if (auth.errorResponse) return auth.errorResponse;

  let body: {
    sier_kavling_code: string;
    zone_block: string;
    area_sqm: number;
    occupancy_status?: OccupancyStatus;
    tenant_id?: string | null;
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

  const kavCode = (body.sier_kavling_code ?? "").trim().toUpperCase();
  const zoneBlock = (body.zone_block ?? "").trim();

  if (!kavCode || !zoneBlock || !body.area_sqm) {
    return NextResponse.json<ApiResponse<null>>(
      {
        success: false,
        data: null,
        error: {
          code: "VALIDATION_ERROR",
          message: "Kode kavling, zona/blok, dan luas lahan wajib diisi.",
        },
      },
      { status: 400 }
    );
  }

  try {
    const created = await prisma.$transaction(async (tx) => {
      const location = await tx.location.create({
        data: {
          sier_kavling_code: kavCode,
          zone_block: zoneBlock,
          area_sqm: Number(body.area_sqm),
          occupancy_status:
            (body.occupancy_status as OccupancyStatus) ?? OccupancyStatus.VACANT,
          tenant_id: body.tenant_id || null,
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

      await writeAuditLog(tx, {
        actor_id: auth.user.id,
        action: "LOCATION_CREATED",
        entity_type: "Location",
        entity_id: location.id,
        before_json: null,
        after_json: {
          sier_kavling_code: location.sier_kavling_code,
          zone_block: location.zone_block,
          area_sqm: location.area_sqm,
          occupancy_status: location.occupancy_status,
          tenant_id: location.tenant_id,
        },
      });

      return location;
    });

    return NextResponse.json<ApiResponse<LocationDTO>>(
      {
        success: true,
        data: toLocationDTO(created),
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
          code: "CREATE_LOCATION_FAILED",
          message:
            err instanceof Error
              ? err.message
              : "Gagal menambah Master Lokasi.",
        },
      },
      { status: 400 }
    );
  }
}
