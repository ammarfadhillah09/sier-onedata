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
import type {
  LocationOccupancyStatus,
  LocationWithTenants,
  OccupancyRole,
  OccupancyStatus,
} from "@/types/api";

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
    ...(tenantId
      ? {
          occupancies: {
            some: { status: "ACTIVE", tenantId },
          },
        }
      : {}),
    ...(search
      ? {
          OR: [
            { sier_kavling_code: { contains: search, mode: "insensitive" } },
            { zone_block: { contains: search, mode: "insensitive" } },
            {
              occupancies: {
                some: {
                  status: "ACTIVE",
                  tenant: {
                    is: {
                      OR: [
                        {
                          sier_tenant_code: {
                            contains: search,
                            mode: "insensitive",
                          },
                        },
                        { legal_name: { contains: search, mode: "insensitive" } },
                      ],
                    },
                  },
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
          occupancies: {
            where: { status: "ACTIVE" },
            orderBy: { createdAt: "asc" },
            include: {
              tenant: {
                include: { code_mappings: true },
              },
            },
          },
        },
      }),
    ]);

    return NextResponse.json(
      {
        status: "success",
        scope_isolation: "Keuangan & SDM Terisolasi",
        total,
        ...(enabled ? { meta: buildPaginationMeta(total, page, limit) } : {}),
        data: locations.map((loc) => {
          const primaryOcc = loc.occupancies[0] ?? null;
          const primaryTenant = primaryOcc?.tenant ?? null;

          const contractShape: LocationWithTenants = {
            id: loc.id,
            kavlingCode: loc.sier_kavling_code,
            zone: loc.zone_block,
            areaSqm: loc.area_sqm,
            occupancies: loc.occupancies.map((occ) => ({
              id: occ.id,
              contractNumber: occ.contractNumber,
              occupancyRole: occ.occupancyRole as OccupancyRole,
              status: occ.status as LocationOccupancyStatus,
              tenant: {
                id: occ.tenant.id,
                standardCode: occ.tenant.sier_tenant_code,
                name: occ.tenant.legal_name,
              },
            })),
          };

          return {
            ...contractShape,
            kode_kavling: loc.sier_kavling_code,
            zona_blok: loc.zone_block,
            luas_lahan_m2: loc.area_sqm,
            status_okupansi: loc.occupancy_status,
            id_tenant: primaryTenant?.sier_tenant_code ?? null,
            nama_tenant: primaryTenant?.legal_name ?? null,
            status_tenant: primaryTenant
              ? primaryTenant.status === "ACTIVE"
                ? "Aktif"
                : "Non-Aktif"
              : null,
            mapping_kode_lokal: primaryTenant
              ? buildDivisionMappings(primaryTenant.code_mappings)
              : null,
            daftar_tenant: loc.occupancies.map((occ) => ({
              id_tenant: occ.tenant.sier_tenant_code,
              nama_tenant: occ.tenant.legal_name,
              nomor_kontrak: occ.contractNumber,
              peran: occ.occupancyRole,
              status_tenant:
                occ.tenant.status === "ACTIVE" ? "Aktif" : "Non-Aktif",
              mapping_kode_lokal: buildDivisionMappings(
                occ.tenant.code_mappings
              ),
            })),
            terakhir_diperbarui: loc.updated_at.toISOString(),
          };
        }),
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return gatewayError(
      "DATABASE_ERROR",
      err instanceof Error ? err.message : "Database error",
      500
    );
  }
}
