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
  OccupancyRole,
  TenantStatus,
  TenantWithLocations,
} from "@/types/api";

const ALLOWED_TENANT_STATUSES: readonly TenantStatus[] = ["ACTIVE", "INACTIVE"];

export async function GET(req: NextRequest) {
  const keyError = verifyGatewayApiKey(req);
  if (keyError) return keyError;

  const searchParams = req.nextUrl.searchParams;
  const pagination = parseOptionalPagination(searchParams);
  if (!pagination.ok) return pagination.response;

  const statusParam = parseEnumParam(
    searchParams.get("status"),
    ALLOWED_TENANT_STATUSES,
    "status"
  );
  if (!statusParam.ok) return statusParam.response;

  const search = parseSearchParam(searchParams);
  const industrySector = searchParams.get("industry_sector")?.trim() || undefined;

  const where: Prisma.TenantWhereInput = {
    ...(statusParam.value ? { status: statusParam.value } : {}),
    ...(industrySector
      ? { industry_sector: { contains: industrySector, mode: "insensitive" } }
      : {}),
    ...(search
      ? {
          OR: [
            { sier_tenant_code: { contains: search, mode: "insensitive" } },
            { legal_name: { contains: search, mode: "insensitive" } },
            { nib_npwp: { contains: search, mode: "insensitive" } },
            { industry_sector: { contains: search, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  try {
    const { enabled, page, limit, skip } = pagination.value;

    const [total, tenants] = await Promise.all([
      prisma.tenant.count({ where }),
      prisma.tenant.findMany({
        where,
        ...(enabled ? { skip, take: limit } : {}),
        orderBy: { sier_tenant_code: "asc" },
        include: {
          occupancies: {
            where: { status: "ACTIVE" },
            orderBy: { createdAt: "asc" },
            include: { location: true },
          },
          code_mappings: true,
        },
      }),
    ]);

    return NextResponse.json(
      {
        status: "success",
        scope_isolation: "Keuangan & SDM Terisolasi",
        total,
        ...(enabled ? { meta: buildPaginationMeta(total, page, limit) } : {}),
        data: tenants.map((t) => {
          const contractShape: TenantWithLocations = {
            id: t.id,
            standardCode: t.sier_tenant_code,
            name: t.legal_name,
            occupancies: t.occupancies.map((occ) => ({
              id: occ.id,
              contractNumber: occ.contractNumber,
              occupancyRole: occ.occupancyRole as OccupancyRole,
              status: occ.status as LocationOccupancyStatus,
              location: {
                id: occ.location.id,
                kavlingCode: occ.location.sier_kavling_code,
                zone: occ.location.zone_block,
                areaSqm: occ.location.area_sqm,
              },
            })),
          };

          return {
            ...contractShape,
            id_tenant: t.sier_tenant_code,
            nama_tenant: t.legal_name,
            nib_npwp: t.nib_npwp,
            sektor_industri: t.industry_sector,
            kode_kavling: t.occupancies[0]?.location.sier_kavling_code ?? null,
            daftar_kavling: t.occupancies.map(
              (o) => o.location.sier_kavling_code
            ),
            status_tenant: t.status === "ACTIVE" ? "Aktif" : "Non-Aktif",
            mapping_kode_lokal: buildDivisionMappings(t.code_mappings),
            terakhir_diperbarui: t.updated_at.toISOString(),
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
