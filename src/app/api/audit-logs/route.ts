import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import {
  buildPaginationMeta,
  jsonError,
  parseOptionalPagination,
  parseSearchParam,
} from "@/lib/api-response";
import { toAuditLogDTO } from "@/lib/mappers";
import type { ApiResponse, AuditLogDTO } from "@/types/api";

function parseIsoDateParam(
  raw: string | null,
  paramName: string
): { ok: true; value: Date | undefined } | { ok: false; response: NextResponse<ApiResponse<null>> } {
  if (raw === null || raw.trim() === "") {
    return { ok: true, value: undefined };
  }
  const date = new Date(raw.trim());
  if (Number.isNaN(date.getTime())) {
    return {
      ok: false,
      response: jsonError(
        "INVALID_QUERY_PARAM",
        `Format tanggal '${paramName}' tidak valid.`,
        400
      ),
    };
  }
  return { ok: true, value: date };
}

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if (auth.errorResponse) return auth.errorResponse;

  const searchParams = req.nextUrl.searchParams;
  const pagination = parseOptionalPagination(searchParams);
  if (!pagination.ok) return pagination.response;

  const fromParam = parseIsoDateParam(searchParams.get("from"), "from");
  if (!fromParam.ok) return fromParam.response;

  const toParam = parseIsoDateParam(searchParams.get("to"), "to");
  if (!toParam.ok) return toParam.response;

  const search = parseSearchParam(searchParams);
  const action = searchParams.get("action")?.trim() || undefined;
  const entityType = searchParams.get("entity_type")?.trim() || undefined;
  const actorId = searchParams.get("actor_id")?.trim() || undefined;

  const where: Prisma.AuditLogWhereInput = {
    ...(action ? { action: { equals: action, mode: "insensitive" } } : {}),
    ...(entityType
      ? { entity_type: { equals: entityType, mode: "insensitive" } }
      : {}),
    ...(actorId ? { actor_id: actorId } : {}),
    ...(fromParam.value || toParam.value
      ? {
          created_at: {
            ...(fromParam.value ? { gte: fromParam.value } : {}),
            ...(toParam.value ? { lte: toParam.value } : {}),
          },
        }
      : {}),
    ...(search
      ? {
          OR: [
            { action: { contains: search, mode: "insensitive" } },
            { entity_type: { contains: search, mode: "insensitive" } },
            { entity_id: { contains: search, mode: "insensitive" } },
            {
              actor: {
                is: {
                  OR: [
                    { full_name: { contains: search, mode: "insensitive" } },
                    { email: { contains: search, mode: "insensitive" } },
                  ],
                },
              },
            },
          ],
        }
      : {}),
  };

  try {
    const { enabled, page, limit, skip } = pagination.value;

    const [total, logs] = await Promise.all([
      prisma.auditLog.count({ where }),
      prisma.auditLog.findMany({
        where,
        orderBy: { created_at: "desc" },
        skip: enabled ? skip : 0,
        take: enabled ? limit : 200,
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
      }),
    ]);

    return NextResponse.json<ApiResponse<AuditLogDTO[]>>({
      success: true,
      data: logs.map(toAuditLogDTO),
      ...(enabled ? { meta: buildPaginationMeta(total, page, limit) } : {}),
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
