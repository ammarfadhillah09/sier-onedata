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
import type { Division } from "@/types/api";

const ALLOWED_DIVISIONS: readonly Division[] = ["BISNIS", "ASET", "UTILITAS"];

export async function GET(req: NextRequest) {
  const keyError = verifyGatewayApiKey(req);
  if (keyError) return keyError;

  const searchParams = req.nextUrl.searchParams;
  const pagination = parseOptionalPagination(searchParams);
  if (!pagination.ok) return pagination.response;

  const divisionParam = parseEnumParam(
    searchParams.get("division"),
    ALLOWED_DIVISIONS,
    "division"
  );
  if (!divisionParam.ok) return divisionParam.response;

  const search = parseSearchParam(searchParams);
  const tenantId = searchParams.get("tenant_id")?.trim() || undefined;
  const sierTenantCode =
    searchParams.get("sier_tenant_code")?.trim() || undefined;
  const localCode = searchParams.get("local_code")?.trim() || undefined;
  const kavlingCode = searchParams.get("kavling_code")?.trim() || undefined;

  const where: Prisma.LocationOccupancyWhereInput = {
    status: "ACTIVE",
    ...(tenantId ? { tenantId } : {}),
    ...(kavlingCode
      ? {
          location: {
            is: {
              sier_kavling_code: { equals: kavlingCode, mode: "insensitive" },
            },
          },
        }
      : {}),
    ...(sierTenantCode
      ? {
          tenant: {
            is: {
              sier_tenant_code: { equals: sierTenantCode, mode: "insensitive" },
            },
          },
        }
      : {}),
    ...(divisionParam.value || localCode
      ? {
          tenant: {
            is: {
              code_mappings: {
                some: {
                  ...(divisionParam.value
                    ? { division: divisionParam.value }
                    : {}),
                  ...(localCode
                    ? { local_code: { contains: localCode, mode: "insensitive" } }
                    : {}),
                },
              },
            },
          },
        }
      : {}),
    ...(search
      ? {
          OR: [
            { contractNumber: { contains: search, mode: "insensitive" } },
            {
              location: {
                is: {
                  OR: [
                    {
                      sier_kavling_code: {
                        contains: search,
                        mode: "insensitive",
                      },
                    },
                    { zone_block: { contains: search, mode: "insensitive" } },
                  ],
                },
              },
            },
            {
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
                    {
                      code_mappings: {
                        some: {
                          OR: [
                            {
                              local_code: {
                                contains: search,
                                mode: "insensitive",
                              },
                            },
                            {
                              local_name_alias: {
                                contains: search,
                                mode: "insensitive",
                              },
                            },
                          ],
                        },
                      },
                    },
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

    const [total, occupancies] = await Promise.all([
      prisma.locationOccupancy.count({ where }),
      prisma.locationOccupancy.findMany({
        where,
        ...(enabled ? { skip, take: limit } : {}),
        orderBy: [
          { location: { sier_kavling_code: "asc" } },
          { createdAt: "asc" },
        ],
        include: {
          location: true,
          tenant: {
            include: {
              code_mappings: true,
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
        data: occupancies.map((occ) => ({
          id: occ.id,
          kavlingCode: occ.location.sier_kavling_code,
          standardCode: occ.tenant.sier_tenant_code,
          contractNumber: occ.contractNumber,
          occupancyRole: occ.occupancyRole,
          status: occ.status,
          zone: occ.location.zone_block,
          areaSqm: occ.location.area_sqm,
          id_tenant: occ.tenant.sier_tenant_code,
          nama_tenant_baku: occ.tenant.legal_name,
          kode_kavling: occ.location.sier_kavling_code,
          mapping_kode_lokal: buildDivisionMappings(occ.tenant.code_mappings),
          terakhir_diperbarui: occ.updatedAt.toISOString(),
        })),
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
