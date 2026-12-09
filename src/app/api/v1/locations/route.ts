import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { verifyGatewayApiKey } from "@/lib/auth";
import {
  buildPaginationMeta,
  gatewayError,
  parseEnumParam,
  parseOptionalPagination,
  parseSearchParam,
} from "@/lib/api-response";
import { buildDivisionMappings } from "@/lib/mappers";
import type { OccupancyStatus } from "@/types/api";

const ALLOWED_OCCUPANCY_STATUSES: readonly OccupancyStatus[] = [
  "OCCUPIED",
  "VACANT",
  "RESERVED",
];

export async function GET(req: NextRequest) {
  const keyError = verifyGatewayApiKey(req);
  if (keyError) return keyError;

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
            include: { code_mappings: true },
          },
        },
      }),
    ]);

    return NextResponse.json({
      status: "success",
      scope_isolation: "Keuangan & SDM Terisolasi",
      total,
      ...(enabled ? { meta: buildPaginationMeta(total, page, limit) } : {}),
      data: locations.map((loc) => ({
        kode_kavling: loc.sier_kavling_code,
        zona_blok: loc.zone_block,
        luas_lahan_m2: loc.area_sqm,
        status_okupansi: loc.occupancy_status,
        id_tenant: loc.tenant?.sier_tenant_code ?? null,
        nama_tenant: loc.tenant?.legal_name ?? null,
        status_tenant: loc.tenant
          ? loc.tenant.status === "ACTIVE"
            ? "Aktif"
            : "Non-Aktif"
          : null,
        mapping_kode_lokal: loc.tenant
          ? buildDivisionMappings(loc.tenant.code_mappings)
          : null,
        terakhir_diperbarui: loc.updated_at.toISOString(),
      })),
    });
  } catch (err) {
    return gatewayError(
      "DATABASE_ERROR",
      err instanceof Error ? err.message : "Database error",
      500
    );
  }
}
