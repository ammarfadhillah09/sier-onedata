import { NextRequest, NextResponse } from "next/server";
import { OccupancyStatus, TenantStatus } from "@prisma/client";
import prisma, { DEFAULT_TX_OPTIONS } from "@/lib/prisma";
import { requireAuth, writeAuditLog } from "@/lib/auth";
import { toTenantDTO } from "@/lib/mappers";
import type { ApiResponse, TenantDTO } from "@/types/api";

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
  const auth = await requireAuth(req, ["BISNIS"]);
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  let body: {
    legal_name?: string;
    nib_npwp?: string | null;
    industry_sector?: string;
    status?: TenantStatus;
    location_ids?: string[];
    add_location_ids?: string[];
    remove_location_ids?: string[];
    contract_number?: string;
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

  try {
    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.tenant.findUnique({
        where: { id },
        include: {
          occupancies: {
            where: { status: "ACTIVE" },
            select: { id: true, locationId: true },
          },
        },
      });
      if (!existing) {
        return null;
      }

      const existingLocationIds = existing.occupancies.map((o) => o.locationId);
      const addLocIds = Array.isArray(body.add_location_ids)
        ? normalizeIdList(body.add_location_ids)
        : [];
      const removeLocSet = new Set(
        Array.isArray(body.remove_location_ids)
          ? normalizeIdList(body.remove_location_ids)
          : []
      );
      const hasLocationChanges =
        Array.isArray(body.location_ids) ||
        addLocIds.length > 0 ||
        removeLocSet.size > 0;

      let nextLocationIds = existingLocationIds;
      if (hasLocationChanges) {
        if (Array.isArray(body.location_ids)) {
          nextLocationIds = normalizeIdList([
            ...body.location_ids,
            ...addLocIds,
          ]).filter((lid) => !removeLocSet.has(lid));
        } else {
          nextLocationIds = normalizeIdList([
            ...existingLocationIds,
            ...addLocIds,
          ]).filter((lid) => !removeLocSet.has(lid));
        }

        if (nextLocationIds.length > 0) {
          const foundLocations = await tx.location.findMany({
            where: { id: { in: nextLocationIds } },
            select: { id: true, sier_kavling_code: true },
          });
          const foundIds = new Set(foundLocations.map((l) => l.id));
          const missing = nextLocationIds.filter((lid) => !foundIds.has(lid));
          if (missing.length > 0) {
            throw new Error(
              `Kavling dengan ID ${missing.join(", ")} tidak ditemukan di Master Lokasi.`
            );
          }
        }
      }

      const beforeJson = {
        legal_name: existing.legal_name,
        nib_npwp: existing.nib_npwp,
        industry_sector: existing.industry_sector,
        status: existing.status,
        ...(hasLocationChanges ? { location_ids: existingLocationIds } : {}),
      };

      await tx.tenant.update({
        where: { id },
        data: {
          legal_name: body.legal_name?.trim() ?? existing.legal_name,
          nib_npwp:
            body.nib_npwp !== undefined
              ? body.nib_npwp?.trim() || null
              : existing.nib_npwp,
          industry_sector:
            body.industry_sector?.trim() ?? existing.industry_sector,
          status: (body.status as TenantStatus) ?? existing.status,
        },
      });

      if (hasLocationChanges) {
        const existingLocSet = new Set(existingLocationIds);
        const nextLocSet = new Set(nextLocationIds);

        const removedLocationIds = existingLocationIds.filter(
          (lid) => !nextLocSet.has(lid)
        );
        if (removedLocationIds.length > 0) {
          await tx.locationOccupancy.updateMany({
            where: {
              tenantId: id,
              locationId: { in: removedLocationIds },
              status: "ACTIVE",
            },
            data: { status: "ENDED", endDate: new Date() },
          });

          await tx.location.updateMany({
            where: {
              id: { in: removedLocationIds },
              occupancy_status: OccupancyStatus.OCCUPIED,
              occupancies: { none: { status: "ACTIVE" } },
            },
            data: { occupancy_status: OccupancyStatus.VACANT },
          });
        }

        const addedLocationIds = nextLocationIds.filter(
          (lid) => !existingLocSet.has(lid)
        );
        if (addedLocationIds.length > 0) {
          const addedLocations = await tx.location.findMany({
            where: { id: { in: addedLocationIds } },
            include: {
              occupancies: { where: { status: "ACTIVE" } },
            },
          });

          for (const loc of addedLocations) {
            const contractNum =
              body.contract_number?.trim() ||
              `KTR-${new Date().getFullYear()}-${existing.sier_tenant_code.slice(-3)}-${loc.sier_kavling_code}`;
            const hasOtherActive = loc.occupancies.some(
              (o) => o.tenantId !== id
            );
            const role = hasOtherActive
              ? "CO_TENANT"
              : existingLocationIds.length > 0
                ? "EXPANSION"
                : "PRIMARY";

            await tx.locationOccupancy.upsert({
              where: {
                locationId_tenantId_contractNumber: {
                  locationId: loc.id,
                  tenantId: id,
                  contractNumber: contractNum,
                },
              },
              update: { status: "ACTIVE", occupancyRole: role, endDate: null },
              create: {
                locationId: loc.id,
                tenantId: id,
                contractNumber: contractNum,
                occupancyRole: role,
                status: "ACTIVE",
                startDate: new Date(),
              },
            });

            await tx.location.updateMany({
              where: {
                id: loc.id,
                occupancy_status: OccupancyStatus.VACANT,
              },
              data: { occupancy_status: OccupancyStatus.OCCUPIED },
            });
          }
        }
      }

      const next = await tx.tenant.findUniqueOrThrow({
        where: { id },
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
      });

      const auditAction =
        existing.status !== next.status
          ? next.status === TenantStatus.INACTIVE
            ? "TENANT_ARCHIVED"
            : "TENANT_RESTORED"
          : "TENANT_UPDATED";

      await writeAuditLog(tx, {
        actor_id: auth.user.id,
        action: auditAction,
        entity_type: "Tenant",
        entity_id: next.id,
        before_json: beforeJson,
        after_json: {
          legal_name: next.legal_name,
          nib_npwp: next.nib_npwp,
          industry_sector: next.industry_sector,
          status: next.status,
          ...(hasLocationChanges
            ? { location_ids: next.occupancies.map((o) => o.locationId) }
            : {}),
        },
      });

      return next;
    }, DEFAULT_TX_OPTIONS);

    if (!updated) {
      return NextResponse.json<ApiResponse<null>>(
        {
          success: false,
          data: null,
          error: { code: "NOT_FOUND", message: "Tenant tidak ditemukan." },
        },
        { status: 404 }
      );
    }

    return NextResponse.json<ApiResponse<TenantDTO>>({
      success: true,
      data: toTenantDTO(updated),
      error: null,
    });
  } catch (err) {
    return NextResponse.json<ApiResponse<null>>(
      {
        success: false,
        data: null,
        error: {
          code: "UPDATE_TENANT_FAILED",
          message:
            err instanceof Error
              ? err.message
              : "Gagal memperbarui Master Tenant.",
        },
      },
      { status: 400 }
    );
  }
}
