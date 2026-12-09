import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { verifyGatewayApiKey } from "@/lib/auth";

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
        tenant: {
          include: { code_mappings: true },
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

    const mappings: Record<string, string> = {
      bisnis: "-",
      aset: "-",
      utilitas: "-",
    };
    if (location.tenant) {
      for (const m of location.tenant.code_mappings) {
        mappings[m.division.toLowerCase()] = m.local_code;
      }
    }

    return NextResponse.json({
      status: "success",
      data: {
        kode_kavling: location.sier_kavling_code,
        zona_blok: location.zone_block,
        luas_lahan_m2: location.area_sqm,
        status_okupansi: location.occupancy_status,
        id_tenant: location.tenant?.sier_tenant_code ?? null,
        nama_tenant: location.tenant?.legal_name ?? null,
        status_tenant: location.tenant
          ? location.tenant.status === "ACTIVE"
            ? "Aktif"
            : "Non-Aktif"
          : null,
        mapping_kode_lokal: location.tenant ? mappings : null,
        terakhir_diperbarui: location.updated_at.toISOString(),
      },
    });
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
