import { NextRequest, NextResponse } from "next/server";
import { Division, Prisma, TenantStatus } from "@prisma/client";
import prisma from "@/lib/prisma";
import { requireAuth, writeAuditLog } from "@/lib/auth";
import {
  buildPaginationMeta,
  parseEnumParam,
  parseOptionalPagination,
  parseSearchParam,
} from "@/lib/api-response";
import { toTenantDTO } from "@/lib/mappers";
import type {
  ApiResponse,
  CreateTenantRequest,
  TenantDTO,
  TenantStatus as ApiTenantStatus,
} from "@/types/api";

const ALLOWED_TENANT_STATUSES: readonly ApiTenantStatus[] = ["ACTIVE", "INACTIVE"];

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if (auth.errorResponse) return auth.errorResponse;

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
          locations: true,
          code_mappings: true,
          utility_records: true,
        },
      }),
    ]);

    return NextResponse.json<ApiResponse<TenantDTO[]>>(
      {
        success: true,
        data: tenants.map(toTenantDTO),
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
            err instanceof Error ? err.message : "Gagal memuat data tenant.",
        },
      },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req, ["BISNIS"]);
  if (auth.errorResponse) return auth.errorResponse;

  let body: CreateTenantRequest & { local_code_bisnis?: string };
  try {
    body = (await req.json()) as CreateTenantRequest & {
      local_code_bisnis?: string;
    };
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

  const legalName = (body.legal_name ?? "").trim();
  const industrySector = (body.industry_sector ?? "").trim();

  if (!legalName || !industrySector) {
    return NextResponse.json<ApiResponse<null>>(
      {
        success: false,
        data: null,
        error: {
          code: "VALIDATION_ERROR",
          message: "Nama perusahaan dan sektor industri wajib diisi.",
        },
      },
      { status: 400 }
    );
  }

  try {
    const created = await prisma.$transaction(async (tx) => {
      const count = await tx.tenant.count();
      const sierCode =
        body.sier_tenant_code?.trim() ||
        `SIER-TNT-${String(count + 1).padStart(3, "0")}`;

      const tenant = await tx.tenant.create({
        data: {
          sier_tenant_code: sierCode,
          legal_name: legalName,
          nib_npwp: body.nib_npwp?.trim() || null,
          industry_sector: industrySector,
          status: (body.status as TenantStatus) ?? TenantStatus.ACTIVE,
        },
      });

      const localCode =
        body.local_code_bisnis?.trim() ||
        `T-${String(count + 1).padStart(2, "0")}`;

      await tx.codeMapping.create({
        data: {
          tenant_id: tenant.id,
          division: Division.BISNIS,
          local_code: localCode,
          local_name_alias: legalName,
        },
      });

      await writeAuditLog(tx, {
        actor_id: auth.user.id,
        action: "TENANT_CREATED",
        entity_type: "Tenant",
        entity_id: tenant.id,
        before_json: null,
        after_json: {
          sier_tenant_code: tenant.sier_tenant_code,
          legal_name: tenant.legal_name,
          nib_npwp: tenant.nib_npwp,
          industry_sector: tenant.industry_sector,
          status: tenant.status,
          local_code_bisnis: localCode,
        },
      });

      return tx.tenant.findUniqueOrThrow({
        where: { id: tenant.id },
        include: {
          locations: true,
          code_mappings: true,
          utility_records: true,
        },
      });
    });

    return NextResponse.json<ApiResponse<TenantDTO>>(
      {
        success: true,
        data: toTenantDTO(created),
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
          code: "CREATE_TENANT_FAILED",
          message:
            err instanceof Error
              ? err.message
              : "Gagal menyimpan Master Tenant.",
        },
      },
      { status: 400 }
    );
  }
}
