import { NextRequest, NextResponse } from "next/server";
import { Division, Prisma, UtilityType } from "@prisma/client";
import prisma, { DEFAULT_TX_OPTIONS } from "@/lib/prisma";
import { requireAuth, writeAuditLog } from "@/lib/auth";
import { upsertDivisionCodeMapping } from "@/lib/code-mapping";
import {
  buildPaginationMeta,
  parseEnumParam,
  parseOptionalPagination,
  parseSearchParam,
} from "@/lib/api-response";
import { toUtilityRecordDTO } from "@/lib/mappers";
import type {
  ApiResponse,
  UtilityRecordDTO,
  UtilityType as ApiUtilityType,
} from "@/types/api";

const ALLOWED_UTILITY_TYPES: readonly ApiUtilityType[] = [
  "WATER",
  "ELECTRICITY",
  "IPAL",
];

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if (auth.errorResponse) return auth.errorResponse;

  const searchParams = req.nextUrl.searchParams;
  const pagination = parseOptionalPagination(searchParams);
  if (!pagination.ok) return pagination.response;

  const utilityTypeParam = parseEnumParam(
    searchParams.get("utility_type"),
    ALLOWED_UTILITY_TYPES,
    "utility_type"
  );
  if (!utilityTypeParam.ok) return utilityTypeParam.response;

  const search = parseSearchParam(searchParams);
  const billingPeriod = searchParams.get("billing_period")?.trim() || undefined;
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
    ]);

    return NextResponse.json<ApiResponse<UtilityRecordDTO[]>>(
      {
        success: true,
        data: records.map(toUtilityRecordDTO),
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
            err instanceof Error
              ? err.message
              : "Gagal memuat data utilitas.",
        },
      },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req, ["UTILITAS"]);
  if (auth.errorResponse) return auth.errorResponse;

  let body: {
    tenant_id: string;
    location_id: string;
    utility_type: UtilityType;
    meter_number: string;
    monthly_usage: number;
    billing_period: string;
    local_code_utilitas?: string | null;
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

  if (
    !body.tenant_id ||
    !body.location_id ||
    !body.meter_number ||
    !body.billing_period
  ) {
    return NextResponse.json<ApiResponse<null>>(
      {
        success: false,
        data: null,
        error: {
          code: "VALIDATION_ERROR",
          message:
            "Tenant, kavling, nomor meter, dan periode tagih wajib diisi.",
        },
      },
      { status: 400 }
    );
  }

  try {
    const created = await prisma.$transaction(async (tx) => {
      const [tenantExists, locationExists] = await Promise.all([
        tx.tenant.findUnique({
          where: { id: body.tenant_id },
          select: { id: true },
        }),
        tx.location.findUnique({
          where: { id: body.location_id },
          select: { id: true },
        }),
      ]);

      if (!tenantExists) {
        throw new Error("Tenant tidak ditemukan di Master Tenant.");
      }
      if (!locationExists) {
        throw new Error("Kavling tidak ditemukan di Master Lokasi.");
      }

      const record = await tx.utilityRecord.create({
        data: {
          tenant_id: body.tenant_id,
          location_id: body.location_id,
          utility_type: body.utility_type as UtilityType,
          meter_number: body.meter_number.trim().toUpperCase(),
          monthly_usage: Number(body.monthly_usage),
          billing_period: body.billing_period.trim(),
        },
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
      });

      let savedUtilitasCode: string | null = null;
      if (record.tenant_id && body.local_code_utilitas?.trim()) {
        savedUtilitasCode = await upsertDivisionCodeMapping(tx, {
          tenantId: record.tenant_id,
          division: Division.UTILITAS,
          localCode: body.local_code_utilitas,
        });
      }

      await writeAuditLog(tx, {
        actor_id: auth.user.id,
        action: "UTILITY_CREATED",
        entity_type: "UtilityRecord",
        entity_id: record.id,
        before_json: null,
        after_json: {
          tenant_id: record.tenant_id,
          location_id: record.location_id,
          utility_type: record.utility_type,
          meter_number: record.meter_number,
          monthly_usage: record.monthly_usage,
          billing_period: record.billing_period,
          ...(savedUtilitasCode
            ? { local_code_utilitas: savedUtilitasCode }
            : {}),
        },
      });

      return record;
    }, DEFAULT_TX_OPTIONS);

    return NextResponse.json<ApiResponse<UtilityRecordDTO>>(
      {
        success: true,
        data: toUtilityRecordDTO(created),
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
          code: "CREATE_UTILITY_FAILED",
          message:
            err instanceof Error
              ? err.message
              : "Gagal menyimpan Master Utilitas.",
        },
      },
      { status: 400 }
    );
  }
}
