import { NextRequest, NextResponse } from "next/server";
import { UtilityType } from "@prisma/client";
import prisma from "@/lib/prisma";
import { requireAuth, writeAuditLog } from "@/lib/auth";
import { toUtilityRecordDTO } from "@/lib/mappers";
import type { ApiResponse, UtilityRecordDTO } from "@/types/api";

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const records = await prisma.utilityRecord.findMany({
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
    });

    return NextResponse.json<ApiResponse<UtilityRecordDTO[]>>({
      success: true,
      data: records.map(toUtilityRecordDTO),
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
        },
      });

      return record;
    });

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
