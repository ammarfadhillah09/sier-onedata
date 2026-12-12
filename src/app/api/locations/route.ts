import { NextRequest, NextResponse } from "next/server";
import { Division, OccupancyStatus, Prisma } from "@prisma/client";
import prisma, { DEFAULT_TX_OPTIONS } from "@/lib/prisma";
import { requireAuth, writeAuditLog } from "@/lib/auth";
import { upsertDivisionCodeMapping } from "@/lib/code-mapping";
import {
  buildPaginationMeta,
  parseEnumParam,
  parseOptionalPagination,
  parseSearchParam,
} from "@/lib/api-response";
import { toLocationDTO } from "@/lib/mappers";
import type {
  ApiResponse,
  CreateLocationRequest,
  LocationDTO,
  OccupancyStatus as ApiOccupancyStatus,
} from "@/types/api";

const ALLOWED_OCCUPANCY_STATUSES: readonly ApiOccupancyStatus[] = [
  "OCCUPIED",
  "VACANT",
  "RESERVED",
];

const LOCATION_OCCUPANCIES_INCLUDE = {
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
        include: LOCATION_OCCUPANCIES_INCLUDE,
      }),
    ]);

    return NextResponse.json<ApiResponse<LocationDTO[]>>(
      {
        success: true,
        data: locations.map(toLocationDTO),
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
            err instanceof Error ? err.message : "Gagal memuat data kavling.",
        },
      },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req, ["ASET"]);
  if (auth.errorResponse) return auth.errorResponse;

  let body: CreateLocationRequest;

  try {
    body = (await req.json()) as CreateLocationRequest;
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

  const kavCode = (body.sier_kavling_code ?? "").trim().toUpperCase();
  const zoneBlock = (body.zone_block ?? "").trim();
  const areaSqm = Number(body.area_sqm);
  const incomingTenantIds = normalizeIdList([
    ...(Array.isArray(body.tenant_ids) ? body.tenant_ids : []),
    body.tenant_id,
  ]);

  if (!kavCode) {
    return NextResponse.json<ApiResponse<null>>(
      {
        success: false,
        data: null,
        error: {
          code: "VALIDATION_ERROR",
          message: "Kode kavling wajib diisi.",
        },
      },
      { status: 400 }
    );
  }

  try {
    const outcome = await prisma.$transaction(async (tx) => {
      if (incomingTenantIds.length > 0) {
        const foundTenants = await tx.tenant.findMany({
          where: { id: { in: incomingTenantIds } },
          select: { id: true },
        });
        const foundIds = new Set(foundTenants.map((t) => t.id));
        const missing = incomingTenantIds.filter((id) => !foundIds.has(id));
        if (missing.length > 0) {
          throw new Error(
            `Tenant dengan ID ${missing.join(", ")} tidak ditemukan di Master Tenant.`
          );
        }
      }

      const existingLocation = await tx.location.findUnique({
        where: { sier_kavling_code: kavCode },
        include: {
          occupancies: {
            where: { status: "ACTIVE" },
          },
        },
      });

      if (existingLocation) {
        if (incomingTenantIds.length === 0) {
          return { kind: "duplicate_no_tenants" as const };
        }

        const beforeTenantIds = existingLocation.occupancies.map(
          (o) => o.tenantId
        );
        const existingSet = new Set(beforeTenantIds);
        const addedTenantIds = incomingTenantIds.filter(
          (id) => !existingSet.has(id)
        );
        const nextOccupancyStatus =
          body.occupancy_status === OccupancyStatus.RESERVED
            ? OccupancyStatus.RESERVED
            : OccupancyStatus.OCCUPIED;

        await tx.location.update({
          where: { id: existingLocation.id },
          data: {
            ...(zoneBlock ? { zone_block: zoneBlock } : {}),
            ...(Number.isFinite(areaSqm) && areaSqm > 0
              ? { area_sqm: areaSqm }
              : {}),
            occupancy_status: nextOccupancyStatus,
          },
        });

        for (let i = 0; i < incomingTenantIds.length; i++) {
          const tId = incomingTenantIds[i];
          const alreadyActive = existingLocation.occupancies.find(
            (o) => o.tenantId === tId
          );
          if (alreadyActive && !body.contract_number?.trim()) continue;

          const contractNum =
            body.contract_number?.trim() ||
            `KTR-${new Date().getFullYear()}-${kavCode}-${existingLocation.occupancies.length + i + 1}`;
          const role =
            body.occupancy_role ??
            (existingLocation.occupancies.length > 0 || i > 0
              ? "CO_TENANT"
              : "PRIMARY");

          await tx.locationOccupancy.upsert({
            where: {
              locationId_tenantId_contractNumber: {
                locationId: existingLocation.id,
                tenantId: tId,
                contractNumber: contractNum,
              },
            },
            update: { status: "ACTIVE", occupancyRole: role, endDate: null },
            create: {
              locationId: existingLocation.id,
              tenantId: tId,
              contractNumber: contractNum,
              occupancyRole: role,
              status: "ACTIVE",
              startDate: new Date(),
            },
          });
        }

        const updated = await tx.location.findUniqueOrThrow({
          where: { id: existingLocation.id },
          include: LOCATION_OCCUPANCIES_INCLUDE,
        });

        let savedAsetCode: string | null = null;
        const targetTenantForCode =
          body.tenant_id?.trim() || incomingTenantIds[0];
        if (targetTenantForCode && body.local_code_aset?.trim()) {
          savedAsetCode = await upsertDivisionCodeMapping(tx, {
            tenantId: targetTenantForCode,
            division: Division.ASET,
            localCode: body.local_code_aset,
          });
        }

        await writeAuditLog(tx, {
          actor_id: auth.user.id,
          action: "LOCATION_ASSIGNED",
          entity_type: "Location",
          entity_id: updated.id,
          before_json: {
            occupancy_status: existingLocation.occupancy_status,
            tenant_ids: beforeTenantIds,
          },
          after_json: {
            sier_kavling_code: updated.sier_kavling_code,
            zone_block: updated.zone_block,
            area_sqm: updated.area_sqm,
            occupancy_status: updated.occupancy_status,
            tenant_ids: updated.occupancies.map((o) => o.tenantId),
            added_tenant_ids: addedTenantIds,
            ...(savedAsetCode ? { local_code_aset: savedAsetCode } : {}),
          },
        });

        return { kind: "assigned" as const, location: updated };
      }

      if (!zoneBlock || !Number.isFinite(areaSqm) || areaSqm <= 0) {
        return { kind: "invalid_new_location" as const };
      }

      const nextOccupancyStatus =
        incomingTenantIds.length > 0
          ? body.occupancy_status === OccupancyStatus.RESERVED
            ? OccupancyStatus.RESERVED
            : OccupancyStatus.OCCUPIED
          : (body.occupancy_status as OccupancyStatus) ?? OccupancyStatus.VACANT;

      const createdLocation = await tx.location.create({
        data: {
          sier_kavling_code: kavCode,
          zone_block: zoneBlock,
          area_sqm: areaSqm,
          occupancy_status: nextOccupancyStatus,
        },
      });

      for (let i = 0; i < incomingTenantIds.length; i++) {
        const tId = incomingTenantIds[i];
        const contractNum =
          body.contract_number?.trim() ||
          `KTR-${new Date().getFullYear()}-${kavCode}-${i + 1}`;
        const role =
          body.occupancy_role ?? (i === 0 ? "PRIMARY" : "CO_TENANT");

        await tx.locationOccupancy.create({
          data: {
            locationId: createdLocation.id,
            tenantId: tId,
            contractNumber: contractNum,
            occupancyRole: role,
            status: "ACTIVE",
            startDate: new Date(),
          },
        });
      }

      const created = await tx.location.findUniqueOrThrow({
        where: { id: createdLocation.id },
        include: LOCATION_OCCUPANCIES_INCLUDE,
      });

      let savedAsetCode: string | null = null;
      const targetTenantForCode =
        body.tenant_id?.trim() || incomingTenantIds[0];
      if (targetTenantForCode && body.local_code_aset?.trim()) {
        savedAsetCode = await upsertDivisionCodeMapping(tx, {
          tenantId: targetTenantForCode,
          division: Division.ASET,
          localCode: body.local_code_aset,
        });
      }

      const createdTenantIds = created.occupancies.map((o) => o.tenantId);

      await writeAuditLog(tx, {
        actor_id: auth.user.id,
        action: "LOCATION_CREATED",
        entity_type: "Location",
        entity_id: created.id,
        before_json: null,
        after_json: {
          sier_kavling_code: created.sier_kavling_code,
          zone_block: created.zone_block,
          area_sqm: created.area_sqm,
          occupancy_status: created.occupancy_status,
          tenant_id: createdTenantIds[0] ?? null,
          tenant_ids: createdTenantIds,
          ...(savedAsetCode ? { local_code_aset: savedAsetCode } : {}),
        },
      });

      return { kind: "created" as const, location: created };
    }, DEFAULT_TX_OPTIONS);

    if (outcome.kind === "duplicate_no_tenants") {
      return NextResponse.json<ApiResponse<null>>(
        {
          success: false,
          data: null,
          error: {
            code: "DUPLICATE_KAVLING",
            message: `Kavling ${kavCode} sudah terdaftar. Pilih minimal satu tenant untuk menambahkan penghuni bersama pada kavling ini atau ubah melalui menu Edit Kavling.`,
          },
        },
        { status: 409 }
      );
    }

    if (outcome.kind === "invalid_new_location") {
      return NextResponse.json<ApiResponse<null>>(
        {
          success: false,
          data: null,
          error: {
            code: "VALIDATION_ERROR",
            message: "Kode kavling, zona/blok, dan luas lahan wajib diisi.",
          },
        },
        { status: 400 }
      );
    }

    return NextResponse.json<ApiResponse<LocationDTO>>(
      {
        success: true,
        data: toLocationDTO(outcome.location),
        error: null,
      },
      { status: outcome.kind === "created" ? 201 : 200 }
    );
  } catch (err) {
    return NextResponse.json<ApiResponse<null>>(
      {
        success: false,
        data: null,
        error: {
          code: "CREATE_LOCATION_FAILED",
          message:
            err instanceof Error
              ? err.message
              : "Gagal menambah Master Lokasi.",
        },
      },
      { status: 400 }
    );
  }
}
