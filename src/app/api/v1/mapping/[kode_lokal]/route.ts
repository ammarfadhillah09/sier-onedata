import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { verifyGatewayApiKey } from "@/lib/auth";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ kode_lokal: string }> }
) {
  const keyError = verifyGatewayApiKey(req);
  if (keyError) return keyError;

  const { kode_lokal } = await context.params;
  const localCode = decodeURIComponent(kode_lokal).trim();

  try {
    const mapping = await prisma.codeMapping.findFirst({
      where: {
        local_code: { equals: localCode, mode: "insensitive" },
      },
      include: {
        tenant: {
          include: {
            locations: true,
            code_mappings: true,
          },
        },
      },
    });

    if (!mapping) {
      return NextResponse.json(
        {
          status: "error",
          code: "MAPPING_NOT_FOUND",
          message: `Kode lokal '${localCode}' belum terdaftar pada tabel mapping_kode_lokal.`,
        },
        { status: 404 }
      );
    }

    const mappings: Record<string, string> = {
      bisnis: "-",
      aset: "-",
      utilitas: "-",
    };
    for (const m of mapping.tenant.code_mappings) {
      mappings[m.division.toLowerCase()] = m.local_code;
    }

    return NextResponse.json({
      status: "success",
      data: {
        kode_lokal_dicari: mapping.local_code,
        divisi_asal: mapping.division,
        alias_lama: mapping.local_name_alias,
        id_tenant: mapping.tenant.sier_tenant_code,
        nama_tenant_baku: mapping.tenant.legal_name,
        kode_kavling: mapping.tenant.locations[0]?.sier_kavling_code ?? null,
        mapping_kode_lokal: mappings,
        terakhir_diperbarui: mapping.tenant.updated_at.toISOString(),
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
