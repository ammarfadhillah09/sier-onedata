import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { verifyGatewayApiKey } from "@/lib/auth";

export async function GET(req: NextRequest) {
  const keyError = verifyGatewayApiKey(req);
  if (keyError) return keyError;

  try {
    const tenants = await prisma.tenant.findMany({
      orderBy: { sier_tenant_code: "asc" },
      include: {
        locations: true,
        code_mappings: true,
      },
    });

    return NextResponse.json({
      status: "success",
      scope_isolation: "Keuangan & SDM Terisolasi",
      total: tenants.length,
      data: tenants.map((t) => {
        const mappings: Record<string, string> = {
          bisnis: "-",
          aset: "-",
          utilitas: "-",
        };
        for (const m of t.code_mappings) {
          mappings[m.division.toLowerCase()] = m.local_code;
        }
        return {
          id_tenant: t.sier_tenant_code,
          nama_tenant: t.legal_name,
          nib_npwp: t.nib_npwp,
          sektor_industri: t.industry_sector,
          kode_kavling: t.locations[0]?.sier_kavling_code ?? null,
          status_tenant: t.status === "ACTIVE" ? "Aktif" : "Non-Aktif",
          mapping_kode_lokal: mappings,
          terakhir_diperbarui: t.updated_at.toISOString(),
        };
      }),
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
