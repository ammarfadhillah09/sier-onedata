import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { verifyGatewayApiKey } from "@/lib/auth";

export async function GET(req: NextRequest) {
  const keyError = verifyGatewayApiKey(req);
  if (keyError) return keyError;

  const kavling = (req.nextUrl.searchParams.get("kavling") ?? "")
    .trim()
    .toUpperCase();

  if (!kavling) {
    return NextResponse.json(
      {
        status: "error",
        code: "MISSING_QUERY",
        message: "Parameter query ?kavling= wajib diisi.",
      },
      { status: 400 }
    );
  }

  try {
    const location = await prisma.location.findUnique({
      where: { sier_kavling_code: kavling },
      include: {
        tenant: true,
        utility_records: {
          orderBy: { billing_period: "desc" },
        },
      },
    });

    if (!location) {
      return NextResponse.json(
        {
          status: "error",
          code: "KAVLING_NOT_FOUND",
          message: `Kode kavling '${kavling}' tidak ditemukan.`,
        },
        { status: 404 }
      );
    }

    return NextResponse.json({
      status: "success",
      data: {
        kode_kavling: location.sier_kavling_code,
        zona_blok: location.zone_block,
        id_tenant: location.tenant?.sier_tenant_code ?? null,
        nama_tenant: location.tenant?.legal_name ?? null,
        layanan_utilitas: location.utility_records.map((u) => ({
          jenis_layanan: u.utility_type,
          nomor_meter: u.meter_number,
          pemakaian_bulanan: u.monthly_usage,
          periode: u.billing_period,
        })),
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
