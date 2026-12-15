import { NextRequest, NextResponse } from "next/server";
import {
  ConflictType,
  Division,
  OccupancyStatus,
  Prisma,
  Role,
  TenantStatus,
  ValidationStatus,
} from "@prisma/client";
import prisma, { DEFAULT_TX_OPTIONS } from "@/lib/prisma";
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

const TENANT_INCLUDE = {
  occupancies: {
    where: { status: "ACTIVE" },
    orderBy: { createdAt: "asc" as const },
    include: {
      location: {
        include: {
          occupancies: {
            where: { status: "ACTIVE" },
            orderBy: { createdAt: "asc" as const },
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
};

function normalizeIdList(ids: Array<string | null | undefined>): string[] {
  const unique = new Set<string>();
  for (const id of ids) {
    const trimmed = id?.trim();
    if (trimmed) {
      unique.add(trimmed);
    }
  }
  return Array.from(unique);
}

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
  const locationId = searchParams.get("location_id")?.trim() || undefined;

  const where: Prisma.TenantWhereInput = {
    ...(statusParam.value ? { status: statusParam.value } : {}),
    ...(industrySector
      ? { industry_sector: { contains: industrySector, mode: "insensitive" } }
      : {}),
    ...(locationId
      ? {
          occupancies: {
            some: { status: "ACTIVE", locationId },
          },
        }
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
        include: TENANT_INCLUDE,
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
  const incomingLocationIds = normalizeIdList(
    Array.isArray(body.location_ids) ? body.location_ids : []
  );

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
    const outcome = await prisma.$transaction(async (tx) => {
      const foundLocations =
        incomingLocationIds.length > 0
          ? await tx.location.findMany({
              where: { id: { in: incomingLocationIds } },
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
                      },
                    },
                  },
                },
              },
            })
          : [];

      if (incomingLocationIds.length > 0) {
        const foundIds = new Set(foundLocations.map((l) => l.id));
        const missing = incomingLocationIds.filter((id) => !foundIds.has(id));
        if (missing.length > 0) {
          throw new Error(
            `Kavling dengan ID ${missing.join(", ")} tidak ditemukan di Master Lokasi.`
          );
        }
      }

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

      let routedToValidationGate = false;
      const connectedLocationIds: string[] = [];

      for (let i = 0; i < incomingLocationIds.length; i++) {
        const locId = incomingLocationIds[i];
        const loc = foundLocations.find((l) => l.id === locId);
        if (!loc) continue;

        const baseContract =
          body.contract_number?.trim() ||
          `KTR-${new Date().getFullYear()}-${sierCode.slice(-3)}-${loc.sier_kavling_code}`;

        // Check 1: Exact duplicate (locationId + tenantId + contractNumber)
        const exactDup = loc.occupancies.find(
          (o) =>
            o.tenantId === tenant.id &&
            o.contractNumber.toLowerCase() === baseContract.toLowerCase()
        );
        if (exactDup) {
          throw new Error("DUPLICATE_ENTRY");
        }

        // Check 2: Occupied by another tenant -> route to MULTI_TENANT_KAVLING ValidationGate
        const otherActive = loc.occupancies.find(
          (o) => o.tenantId !== tenant.id
        );
        if (otherActive) {
          routedToValidationGate = true;
          await tx.validationGate.create({
            data: {
              submitted_by: auth.user.id,
              source_division: auth.user.role as Role,
              payload_json: {
                location_id: loc.id,
                sier_kavling_code: loc.sier_kavling_code,
                existing_tenant_id: otherActive.tenant.id,
                existing_tenant_code: otherActive.tenant.sier_tenant_code,
                existing_tenant_name: otherActive.tenant.legal_name,
                tenant_id: tenant.id,
                proposed_tenant_code: tenant.sier_tenant_code,
                proposed_tenant_name: tenant.legal_name,
                contract_number: baseContract,
                local_code: localCode,
                assigned_division: "ASET",
              } as unknown as Prisma.InputJsonObject,
              conflict_type: ConflictType.MULTI_TENANT_KAVLING,
              conflict_detail: `Kavling ${loc.sier_kavling_code} saat ini ditempati oleh ${otherActive.tenant.legal_name}. Pengajuan baru masuk untuk ${tenant.legal_name}.`,
              status: ValidationStatus.PENDING,
            },
          });
          continue;
        }

        // Direct vacant kavling occupancy
        await tx.locationOccupancy.create({
          data: {
            locationId: loc.id,
            tenantId: tenant.id,
            contractNumber: baseContract,
            occupancyRole:
              body.occupancy_role ??
              (connectedLocationIds.length === 0 ? "PRIMARY" : "EXPANSION"),
            status: "ACTIVE",
            startDate: new Date(),
          },
        });
        connectedLocationIds.push(loc.id);

        await tx.location.update({
          where: { id: loc.id },
          data: { occupancy_status: OccupancyStatus.OCCUPIED },
        });
      }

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
          ...(connectedLocationIds.length > 0
            ? { location_ids: connectedLocationIds }
            : {}),
          ...(routedToValidationGate
            ? { multi_tenant_claim_pending: true }
            : {}),
        },
      });

      const hydrated = await tx.tenant.findUniqueOrThrow({
        where: { id: tenant.id },
        include: TENANT_INCLUDE,
      });

      return { hydrated, routedToValidationGate };
    }, DEFAULT_TX_OPTIONS);

    return NextResponse.json<ApiResponse<TenantDTO>>(
      {
        success: true,
        data: toTenantDTO(outcome.hydrated),
        ...(outcome.routedToValidationGate
          ? {
              meta: {
                routed_to_validation_gate: true,
                conflict_type: "MULTI_TENANT_KAVLING",
              },
            }
          : {}),
        error: null,
      },
      { status: 201 }
    );
  } catch (err) {
    const isDuplicateEntry =
      err instanceof Error && err.message === "DUPLICATE_ENTRY";
    return NextResponse.json<ApiResponse<null>>(
      {
        success: false,
        data: null,
        error: {
          code: isDuplicateEntry ? "DUPLICATE_ENTRY" : "CREATE_TENANT_FAILED",
          message: isDuplicateEntry
            ? "Kombinasi kavling, tenant, dan nomor kontrak sudah tercatat aktif."
            : err instanceof Error
              ? err.message
              : "Gagal menyimpan Master Tenant.",
        },
      },
      { status: isDuplicateEntry ? 409 : 400 }
    );
  }
}
