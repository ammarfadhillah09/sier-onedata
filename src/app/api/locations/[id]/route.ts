import { NextRequest, NextResponse } from "next/server";
import { Division, OccupancyStatus } from "@prisma/client";
import prisma, { DEFAULT_TX_OPTIONS } from "@/lib/prisma";
import { requireAuth, writeAuditLog } from "@/lib/auth";
import { upsertDivisionCodeMapping } from "@/lib/code-mapping";
import { toLocationDTO } from "@/lib/mappers";
import type { ApiResponse, LocationDTO, UpdateLocationRequest } from "@/types/api";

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

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(req, ["ASET"]);
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  let body: UpdateLocationRequest;

  try {
    body = (await req.json()) as UpdateLocationRequest;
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

  try {
    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.location.findUnique({
        where: { id },
        include: {
          occupancies: {
            where: { status: "ACTIVE" },
            orderBy: { createdAt: "asc" },
          },
        },
      });
      if (!existing) return null;

      const existingTenantIds = normalizeIdList(
        existing.occupancies.map((o) => o.tenantId)
      );

      if (
        body.is_active === false &&
        existing.is_active &&
        existingTenantIds.length > 0
      ) {
        return {
          kind: "archive_blocked_active_occupancy" as const,
          kavlingCode: existing.sier_kavling_code,
          activeCount: existingTenantIds.length,
        };
      }

      const beforeJson = {
        zone_block: existing.zone_block,
        area_sqm: existing.area_sqm,
        occupancy_status: existing.occupancy_status,
        is_active: existing.is_active,
        tenant_id: existingTenantIds[0] ?? null,
        tenant_ids: existingTenantIds,
      };

      const addIds = Array.isArray(body.add_tenant_ids)
        ? normalizeIdList(body.add_tenant_ids)
        : [];
      const removeIdSet = new Set(
        Array.isArray(body.remove_tenant_ids)
          ? normalizeIdList(body.remove_tenant_ids)
          : []
      );

      let nextTenantIds: string[];
      if (Array.isArray(body.tenant_ids)) {
        const merged = normalizeIdList([...body.tenant_ids, ...addIds]);
        nextTenantIds = merged.filter((tid) => !removeIdSet.has(tid));
      } else if (addIds.length > 0 || removeIdSet.size > 0) {
        const merged = normalizeIdList([...existingTenantIds, ...addIds]);
        nextTenantIds = merged.filter((tid) => !removeIdSet.has(tid));
      } else if (body.tenant_id !== undefined) {
        const singleId = body.tenant_id?.trim() || "";
        if (singleId) {
          nextTenantIds = normalizeIdList([...existingTenantIds, singleId]);
        } else {
          nextTenantIds =
            body.occupancy_status === OccupancyStatus.VACANT ||
            existingTenantIds.length <= 1
              ? []
              : existingTenantIds;
        }
      } else if (body.occupancy_status === OccupancyStatus.VACANT) {
        nextTenantIds = [];
      } else {
        nextTenantIds = existingTenantIds;
      }

      if (nextTenantIds.length > 0) {
        const foundTenants = await tx.tenant.findMany({
          where: { id: { in: nextTenantIds } },
          select: { id: true },
        });
        const foundIds = new Set(foundTenants.map((t) => t.id));
        const missing = nextTenantIds.filter((tid) => !foundIds.has(tid));
        if (missing.length > 0) {
          throw new Error(
            `Tenant dengan ID ${missing.join(", ")} tidak ditemukan di Master Tenant.`
          );
        }
      }

      const nextOccupancyStatus =
        nextTenantIds.length > 0
          ? body.occupancy_status === OccupancyStatus.RESERVED
            ? OccupancyStatus.RESERVED
            : OccupancyStatus.OCCUPIED
          : body.occupancy_status === OccupancyStatus.RESERVED
            ? OccupancyStatus.RESERVED
            : OccupancyStatus.VACANT;

      const nextIsActive =
        typeof body.is_active === "boolean"
          ? body.is_active
          : existing.is_active;

      await tx.location.update({
        where: { id },
        data: {
          zone_block: body.zone_block?.trim() || existing.zone_block,
          area_sqm:
            body.area_sqm !== undefined
              ? Number(body.area_sqm)
              : existing.area_sqm,
          occupancy_status: nextOccupancyStatus,
          is_active: nextIsActive,
        },
      });

      const nextSet = new Set(nextTenantIds);
      const removedTenantIds = existingTenantIds.filter(
        (tid) => !nextSet.has(tid)
      );
      if (removedTenantIds.length > 0) {
        await tx.locationOccupancy.updateMany({
          where: {
            locationId: id,
            tenantId: { in: removedTenantIds },
            status: "ACTIVE",
          },
          data: { status: "ENDED", endDate: new Date() },
        });
      }

      const existingSet = new Set(existingTenantIds);
      const newlyAdded = nextTenantIds.filter((tid) => !existingSet.has(tid));
      for (let i = 0; i < newlyAdded.length; i++) {
        const tId = newlyAdded[i];
        const contractNum =
          body.contract_number?.trim() ||
          `KTR-${new Date().getFullYear()}-${existing.sier_kavling_code}-${existing.occupancies.length + i + 1}`;
        const role =
          body.occupancy_role ??
          (existingTenantIds.length > 0 || i > 0 ? "CO_TENANT" : "PRIMARY");

        await tx.locationOccupancy.upsert({
          where: {
            locationId_tenantId_contractNumber: {
              locationId: id,
              tenantId: tId,
              contractNumber: contractNum,
            },
          },
          update: { status: "ACTIVE", occupancyRole: role, endDate: null },
          create: {
            locationId: id,
            tenantId: tId,
            contractNumber: contractNum,
            occupancyRole: role,
            status: "ACTIVE",
            startDate: new Date(),
          },
        });
      }

      const next = await tx.location.findUniqueOrThrow({
        where: { id },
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
      });

      const targetTenantForCode =
        body.local_code_aset_tenant_id?.trim() ||
        body.tenant_id?.trim() ||
        newlyAdded[0] ||
        nextTenantIds[0];

      let savedAsetCode: string | null = null;
      if (targetTenantForCode && body.local_code_aset?.trim()) {
        savedAsetCode = await upsertDivisionCodeMapping(tx, {
          tenantId: targetTenantForCode,
          division: Division.ASET,
          localCode: body.local_code_aset,
        });
      }

      const nextIds = normalizeIdList(next.occupancies.map((o) => o.tenantId));
      const auditAction =
        existing.is_active !== next.is_active
          ? next.is_active
            ? "LOCATION_RESTORED"
            : "LOCATION_ARCHIVED"
          : "LOCATION_UPDATED";

      await writeAuditLog(tx, {
        actor_id: auth.user.id,
        action: auditAction,
        entity_type: "Location",
        entity_id: next.id,
        before_json: beforeJson,
        after_json: {
          sier_kavling_code: next.sier_kavling_code,
          zone_block: next.zone_block,
          area_sqm: next.area_sqm,
          occupancy_status: next.occupancy_status,
          is_active: next.is_active,
          tenant_id: nextIds[0] ?? null,
          tenant_ids: nextIds,
          ...(savedAsetCode ? { local_code_aset: savedAsetCode } : {}),
        },
      });

      return { kind: "ok" as const, location: next };
    }, DEFAULT_TX_OPTIONS);

    if (!updated) {
      return NextResponse.json<ApiResponse<null>>(
        {
          success: false,
          data: null,
          error: { code: "NOT_FOUND", message: "Kavling tidak ditemukan." },
        },
        { status: 404 }
      );
    }

    if (updated.kind === "archive_blocked_active_occupancy") {
      return NextResponse.json<ApiResponse<null>>(
        {
          success: false,
          data: null,
          error: {
            code: "ARCHIVE_BLOCKED_ACTIVE_OCCUPANCY",
            message: `Kavling ${updated.kavlingCode} tidak dapat diarsipkan karena masih memiliki ${updated.activeCount} relasi hunian tenant berstatus ACTIVE. Akhiri hunian terlebih dahulu.`,
          },
        },
        { status: 409 }
      );
    }

    return NextResponse.json<ApiResponse<LocationDTO>>({
      success: true,
      data: toLocationDTO(updated.location),
      error: null,
    });
  } catch (err) {
    return NextResponse.json<ApiResponse<null>>(
      {
        success: false,
        data: null,
        error: {
          code: "UPDATE_LOCATION_FAILED",
          message:
            err instanceof Error
              ? err.message
              : "Gagal memperbarui Master Lokasi.",
        },
      },
      { status: 400 }
    );
  }
}
