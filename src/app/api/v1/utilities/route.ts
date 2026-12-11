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
import type { UtilityType } from "@/types/api";

const ALLOWED_UTILITY_TYPES: readonly UtilityType[] = [
  "WATER",
  "ELECTRICITY",
  "IPAL",
];

export async function GET(req: NextRequest) {
  const keyError = verifyGatewayApiKey(req);
  if (keyError) return keyError;

  const searchParams = req.nextUrl.searchParams;
  const kavling = (searchParams.get("kavling") ?? "").trim().toUpperCase();

  const utilityTypeParam = parseEnumParam(
    searchParams.get("utility_type"),
    ALLOWED_UTILITY_TYPES,
    "utility_type"
  );
  if (!utilityTypeParam.ok) return utilityTypeParam.response;

  const billingPeriod = searchParams.get("billing_period")?.trim() || undefined;

  // Mode 1: Single kavling lookup (used by /tata-kelola REST API Gateway Live Tester)
  if (kavling) {
    try {
      const location = await prisma.location.findUnique({
        where: { sier_kavling_code: kavling },
        include: {
          occupancies: {
            where: { status: "ACTIVE" },
            orderBy: { createdAt: "asc" },
            include: { tenant: true },
          },
          utility_records: {
            where: {
              ...(utilityTypeParam.value
                ? { utility_type: utilityTypeParam.value }
                : {}),
              ...(billingPeriod ? { billing_period: billingPeriod } : {}),
            },
            orderBy: { billing_period: "desc" },
            include: {
              tenant: {
                select: {
                  sier_tenant_code: true,
                  legal_name: true,
                },
              },
            },
          },
        },
      });

      if (!location) {
        return gatewayError(
          "KAVLING_NOT_FOUND",
          `Kode kavling '${kavling}' tidak ditemukan.`,
          404
        );
      }

      const primaryTenant = location.occupancies[0]?.tenant ?? null;

      return NextResponse.json(
        {
          status: "success",
          data: {
            kode_kavling: location.sier_kavling_code,
            zona_blok: location.zone_block,
            id_tenant: primaryTenant?.sier_tenant_code ?? null,
            nama_tenant: primaryTenant?.legal_name ?? null,
            daftar_tenant: location.occupancies.map((occ) => ({
              id_tenant: occ.tenant.sier_tenant_code,
              nama_tenant: occ.tenant.legal_name,
              nomor_kontrak: occ.contractNumber,
              peran: occ.occupancyRole,
            })),
            layanan_utilitas: location.utility_records.map((u) => ({
              id_tenant: u.tenant.sier_tenant_code,
              nama_tenant: u.tenant.legal_name,
              jenis_layanan: u.utility_type,
              nomor_meter: u.meter_number,
              pemakaian_bulanan: u.monthly_usage,
              periode: u.billing_period,
            })),
            terakhir_diperbarui: location.updated_at.toISOString(),
          },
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

  // Mode 2: Collection list with optional filters & pagination
  const pagination = parseOptionalPagination(searchParams);
  if (!pagination.ok) return pagination.response;

  const search = parseSearchParam(searchParams);
  const tenantId = searchParams.get("tenant_id")?.trim() || undefined;
  const locationId = searchParams.get("location_id")?.trim() || undefined;

  const where: Prisma.UtilityRecordWhereInput = {
    ...(utilityTypeParam.value ? { utility_type: utilityTypeParam.value } : {}),
    ...(billingPeriod ? { billing_period: billingPeriod } : {}),
    ...(tenantId ? { tenant_id: tenantId } : {}),
    ...(locationId ? { location_id: locationId } : {}),
    ...(search
      ? {
          OR: [
            { meter_number: { contains: search, mode: "insensitive" } },
            { billing_period: { contains: search, mode: "insensitive" } },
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
            {
              location: {
                is: {
                  OR: [
                    { sier_kavling_code: { contains: search, mode: "insensitive" } },
                    { zone_block: { contains: search, mode: "insensitive" } },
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

    const [total, records] = await Promise.all([
      prisma.utilityRecord.count({ where }),
      prisma.utilityRecord.findMany({
        where,
        ...(enabled ? { skip, take: limit } : {}),
        orderBy: [{ billing_period: "desc" }, { meter_number: "asc" }],
        include: {
          tenant: {
            select: { sier_tenant_code: true, legal_name: true },
          },
          location: {
            select: { sier_kavling_code: true, zone_block: true },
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
        data: records.map((u) => ({
          id_utilitas: u.id,
          jenis_layanan: u.utility_type,
          nomor_meter: u.meter_number,
          pemakaian_bulanan: u.monthly_usage,
          periode: u.billing_period,
          id_tenant: u.tenant.sier_tenant_code,
          nama_tenant: u.tenant.legal_name,
          kode_kavling: u.location.sier_kavling_code,
          zona_blok: u.location.zone_block,
          terakhir_diperbarui: u.updated_at.toISOString(),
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
