import { NextRequest, NextResponse } from "next/server";
import { Division, OccupancyStatus, Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { requireAuth, writeAuditLog } from "@/lib/auth";
import { upsertDivisionCodeMapping } from "@/lib/code-mapping";
import {
  buildPaginationMeta,
  parseEnumParam,
  parseOptionalPagination,
  parseSearchParam,
} from "@/lib/api-response";
import { toLocationDTO } from "@/lib/mappers";
import type {
  ApiResponse,
  LocationDTO,
  OccupancyStatus as ApiOccupancyStatus,
} from "@/types/api";

const ALLOWED_OCCUPANCY_STATUSES: readonly ApiOccupancyStatus[] = [
  "OCCUPIED",
  "VACANT",
  "RESERVED",
];

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if (auth.errorResponse) return auth.errorResponse;

  const searchParams = req.nextUrl.searchParams;
  const pagination = parseOptionalPagination(searchParams);
  if (!pagination.ok) return pagination.response;

  const occupancyParam = parseEnumParam(
    searchParams.get("occupancy_status"),
    ALLOWED_OCCUPANCY_STATUSES,
    "occupancy_status"
  );
  if (!occupancyParam.ok) return occupancyParam.response;

  const search = parseSearchParam(searchParams);
  const zoneBlock = searchParams.get("zone_block")?.trim() || undefined;
  const tenantId = searchParams.get("tenant_id")?.trim() || undefined;

  const where: Prisma.LocationWhereInput = {
    ...(occupancyParam.value ? { occupancy_status: occupancyParam.value } : {}),
    ...(zoneBlock
      ? { zone_block: { contains: zoneBlock, mode: "insensitive" } }
      : {}),
    ...(tenantId ? { tenant_id: tenantId } : {}),
    ...(search
      ? {
          OR: [
            { sier_kavling_code: { contains: search, mode: "insensitive" } },
            { zone_block: { contains: search, mode: "insensitive" } },
            {
              tenant: {
                is: {
                  OR: [
                    { sier_tenant_code: { contains: search, mode: "insensitive" } },
                    { legal_name: { contains: search, mode: "insensitive" } },
                  ],
                },
              },
            },
          ],
        }
      : {}),
  };

  try {
    const { enabled, page, limit, skip } = pagination.value;

    const [total, locations] = await Promise.all([
      prisma.location.count({ where }),
      prisma.location.findMany({
        where,
        ...(enabled ? { skip, take: limit } : {}),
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
      }),
    ]);

    return NextResponse.json<ApiResponse<LocationDTO[]>>(
      {
        success: true,
        data: locations.map(toLocationDTO),
        ...(enabled ? { meta: buildPaginationMeta(total, page, limit) } : {}),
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
            err instanceof Error ? err.message : "Gagal memuat data kavling.",
        },
      },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req, ["ASET", "IT_ADMIN"]);
  if (auth.errorResponse) return auth.errorResponse;

  let body: {
    sier_kavling_code: string;
    zone_block: string;
    area_sqm: number;
    occupancy_status?: OccupancyStatus;
    tenant_id?: string | null;
    local_code_aset?: string | null;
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

      let savedAsetCode: string | null = null;
      if (location.tenant_id && body.local_code_aset?.trim()) {
        savedAsetCode = await upsertDivisionCodeMapping(tx, {
          tenantId: location.tenant_id,
          division: Division.ASET,
          localCode: body.local_code_aset,
        });
      }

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
          ...(savedAsetCode ? { local_code_aset: savedAsetCode } : {}),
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
