import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { toAuditLogDTO } from "@/lib/mappers";
import type { ApiResponse, AuditLogDTO } from "@/types/api";

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const logs = await prisma.auditLog.findMany({
      orderBy: { created_at: "desc" },
      take: 200,
      include: {
        actor: {
          select: {
            id: true,
            email: true,
            full_name: true,
            role: true,
          },
        },
      },
    });

    return NextResponse.json<ApiResponse<AuditLogDTO[]>>({
      success: true,
      data: logs.map(toAuditLogDTO),
      error: null,
    });
  } catch (err) {
    return NextResponse.json<ApiResponse<null>>(
      {
        success: false,
        data: null,
        error: {
          code: "DATABASE_ERROR",
          message:
            err instanceof Error ? err.message : "Gagal memuat Audit Logs.",
        },
      },
      { status: 500 }
    );
  }
}
