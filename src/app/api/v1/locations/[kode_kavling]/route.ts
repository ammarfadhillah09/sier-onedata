import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { verifyGatewayApiKey } from "@/lib/auth";
import { buildDivisionMappings } from "@/lib/mappers";
import type {
  LocationOccupancyStatus,
  LocationWithTenants,
  OccupancyRole,
} from "@/types/api";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ kode_kavling: string }> }
) {
  const keyError = verifyGatewayApiKey(req);
  if (keyError) return keyError;

  const { kode_kavling } = await context.params;
  const code = decodeURIComponent(kode_kavling).trim().toUpperCase();

  try {
    const location = await prisma.location.findUnique({
      where: { sier_kavling_code: code },
      include: {
        occupancies: {
          where: { status: "ACTIVE" },
          orderBy: { createdAt: "asc" },
          include: {
            tenant: {
              include: { code_mappings: true },
            },
          },
        },
      },
    });

    if (!location) {
      return NextResponse.json(
        {
          status: "error",
          code: "LOCATION_NOT_FOUND",
          message: `Kode kavling '${code}' tidak ditemukan di Master Lokasi.`,
        },
        { status: 404 }
      );
    }

    const primaryTenant = location.occupancies[0]?.tenant ?? null;

    const contractShape: LocationWithTenants = {
      id: location.id,
      kavlingCode: location.sier_kavling_code,
      zone: location.zone_block,
      areaSqm: location.area_sqm,
      occupancies: location.occupancies.map((occ) => ({
        id: occ.id,
        contractNumber: occ.contractNumber,
        occupancyRole: occ.occupancyRole as OccupancyRole,
        status: occ.status as LocationOccupancyStatus,
        tenant: {
          id: occ.tenant.id,
          standardCode: occ.tenant.sier_tenant_code,
          name: occ.tenant.legal_name,
        },
      })),
    };

    return NextResponse.json(
      {
        status: "success",
        data: {
          ...contractShape,
          kode_kavling: location.sier_kavling_code,
          zona_blok: location.zone_block,
          luas_lahan_m2: location.area_sqm,
          status_okupansi: location.occupancy_status,
          id_tenant: primaryTenant?.sier_tenant_code ?? null,
          nama_tenant: primaryTenant?.legal_name ?? null,
          status_tenant: primaryTenant
            ? primaryTenant.status === "ACTIVE"
              ? "Aktif"
              : "Non-Aktif"
            : null,
          mapping_kode_lokal: primaryTenant
            ? buildDivisionMappings(primaryTenant.code_mappings)
            : null,
          daftar_tenant: location.occupancies.map((occ) => ({
            id_tenant: occ.tenant.sier_tenant_code,
            nama_tenant: occ.tenant.legal_name,
            nomor_kontrak: occ.contractNumber,
            peran: occ.occupancyRole,
            status_tenant:
              occ.tenant.status === "ACTIVE" ? "Aktif" : "Non-Aktif",
            mapping_kode_lokal: buildDivisionMappings(occ.tenant.code_mappings),
          })),
          terakhir_diperbarui: location.updated_at.toISOString(),
        },
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        status: "error",
        code: "DATABASE_ERROR",
        message: err instanceof Error ? err.message : "Database error",
      },
      { status: 500 }
    );
  }
}
