import { NextRequest, NextResponse } from "next/server";
import * as XLSX from "xlsx";
import type { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { canExportReports } from "@/lib/rbac";
import {
  jsonError,
  parseEnumParam,
  parseSearchParam,
} from "@/lib/api-response";
import {
  buildDashboardExcelWorkbook,
  computeExportStats,
} from "@/lib/excel-workbook";
import {
  toLocationDTO,
  toTenantDTO,
  toUtilityRecordDTO,
  toValidationGateDTO,
} from "@/lib/mappers";
import type { OccupancyStatus, TenantStatus } from "@/types/api";

export const maxDuration = 60;

const ALLOWED_TENANT_STATUSES: readonly TenantStatus[] = ["ACTIVE", "INACTIVE"];
const ALLOWED_OCCUPANCY_STATUSES: readonly OccupancyStatus[] = [
  "OCCUPIED",
  "VACANT",
  "RESERVED",
];

/**
 * GET /api/export/excel
 * Server-side Excel (.xlsx) report generator protected by JWT session & RBAC.
 */
export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if (auth.errorResponse) return auth.errorResponse;

  if (!canExportReports(auth.user.role)) {
    return jsonError(
      "FORBIDDEN",
      "Role Anda tidak memiliki izin untuk mengekspor laporan.",
      403
    );
  }

  const searchParams = req.nextUrl.searchParams;
  const statusParam = parseEnumParam(
    searchParams.get("status"),
    ALLOWED_TENANT_STATUSES,
    "status"
  );
  if (!statusParam.ok) return statusParam.response;

  const occupancyParam = parseEnumParam(
    searchParams.get("occupancy_status"),
    ALLOWED_OCCUPANCY_STATUSES,
    "occupancy_status"
  );
  if (!occupancyParam.ok) return occupancyParam.response;

  const billingPeriod = searchParams.get("billing_period")?.trim() || undefined;
  const search = parseSearchParam(searchParams);

  const tenantWhere: Prisma.TenantWhereInput = {
    ...(statusParam.value ? { status: statusParam.value } : {}),
    ...(search
      ? {
          OR: [
            { sier_tenant_code: { contains: search, mode: "insensitive" } },
            { legal_name: { contains: search, mode: "insensitive" } },
            { industry_sector: { contains: search, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const locationWhere: Prisma.LocationWhereInput = {
    ...(occupancyParam.value ? { occupancy_status: occupancyParam.value } : {}),
    ...(search
      ? {
          OR: [
            { sier_kavling_code: { contains: search, mode: "insensitive" } },
            { zone_block: { contains: search, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const utilityWhere: Prisma.UtilityRecordWhereInput = {
    ...(billingPeriod ? { billing_period: billingPeriod } : {}),
    ...(search
      ? {
          OR: [
            { meter_number: { contains: search, mode: "insensitive" } },
            { billing_period: { contains: search, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  try {
    const [tenantRows, locationRows, utilityRows, validationRows] =
      await Promise.all([
        prisma.tenant.findMany({
          where: tenantWhere,
          orderBy: { sier_tenant_code: "asc" },
          include: {
            occupancies: {
              where: { status: "ACTIVE" },
              orderBy: { createdAt: "asc" },
              include: {
                location: {
                  include: {
                    occupancies: {
                      where: { status: "ACTIVE" },
                      orderBy: { createdAt: "asc" },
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
                    },
                  },
                },
              },
            },
            code_mappings: true,
            utility_records: true,
          },
        }),
        prisma.location.findMany({
          where: locationWhere,
          orderBy: { sier_kavling_code: "asc" },
          include: {
            occupancies: {
              where: { status: "ACTIVE" },
              orderBy: { createdAt: "asc" },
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
            },
          },
        }),
        prisma.utilityRecord.findMany({
          where: utilityWhere,
          orderBy: [{ billing_period: "desc" }, { meter_number: "asc" }],
          include: {
            tenant: {
              select: {
                id: true,
                sier_tenant_code: true,
                legal_name: true,
              },
            },
            location: {
              select: {
                id: true,
                sier_kavling_code: true,
                zone_block: true,
              },
            },
          },
        }),
        prisma.validationGate.findMany({
          orderBy: { created_at: "desc" },
        }),
      ]);

    const tenants = tenantRows.map(toTenantDTO);
    const locations = locationRows.map(toLocationDTO);
    const utilities = utilityRows.map(toUtilityRecordDTO);
    const validations = validationRows.map(toValidationGateDTO);

    const stats = computeExportStats(tenants, locations, validations);
    const workbook = buildDashboardExcelWorkbook(
      tenants,
      locations,
      utilities,
      stats,
      stats.divisionCompliance
    );

    const buffer = XLSX.write(workbook, {
      type: "buffer",
      bookType: "xlsx",
    }) as Buffer;

    const safePeriod = billingPeriod?.replace(/[^a-zA-Z0-9_-]/g, "");
    const filename = safePeriod
      ? `SIER-OneData_Laporan_${safePeriod}.xlsx`
      : "SIER-OneData_Laporan_Bulanan.xlsx";

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("[GET /api/export/excel] Error:", err);
    return jsonError(
      "EXPORT_ERROR",
      err instanceof Error ? err.message : "Gagal mengekspor laporan Excel.",
      500
    );
  }
}
