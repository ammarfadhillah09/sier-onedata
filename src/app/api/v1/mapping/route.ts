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
  const sierTenantCode = searchParams.get("sier_tenant_code")?.trim() || undefined;
  const localCode = searchParams.get("local_code")?.trim() || undefined;

  const where: Prisma.CodeMappingWhereInput = {
    ...(divisionParam.value ? { division: divisionParam.value } : {}),
    ...(tenantId ? { tenant_id: tenantId } : {}),
    ...(localCode
      ? { local_code: { contains: localCode, mode: "insensitive" } }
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
    ...(search
      ? {
          OR: [
            { local_code: { contains: search, mode: "insensitive" } },
            { local_name_alias: { contains: search, mode: "insensitive" } },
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

    const [total, mappings] = await Promise.all([
      prisma.codeMapping.count({ where }),
      prisma.codeMapping.findMany({
        where,
        ...(enabled ? { skip, take: limit } : {}),
        orderBy: [{ division: "asc" }, { local_code: "asc" }],
        include: {
          tenant: {
            include: {
              locations: { orderBy: { sier_kavling_code: "asc" } },
              code_mappings: true,
            },
          },
        },
      }),
    ]);

    return NextResponse.json({
      status: "success",
      scope_isolation: "Keuangan & SDM Terisolasi",
      total,
      ...(enabled ? { meta: buildPaginationMeta(total, page, limit) } : {}),
      data: mappings.map((m) => ({
        kode_lokal: m.local_code,
        divisi_asal: m.division,
        alias_lama: m.local_name_alias,
        id_tenant: m.tenant.sier_tenant_code,
        nama_tenant_baku: m.tenant.legal_name,
        kode_kavling: m.tenant.locations[0]?.sier_kavling_code ?? null,
        mapping_kode_lokal: buildDivisionMappings(m.tenant.code_mappings),
        terakhir_diperbarui: m.tenant.updated_at.toISOString(),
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
