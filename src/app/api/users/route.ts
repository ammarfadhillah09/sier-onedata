import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { Prisma, Role } from "@prisma/client";
import prisma from "@/lib/prisma";
import { requireAuth, writeAuditLog } from "@/lib/auth";
import {
  buildPaginationMeta,
  jsonError,
  parseEnumParam,
  parseOptionalPagination,
  parseSearchParam,
} from "@/lib/api-response";
import { toUserDTO } from "@/lib/mappers";
import type {
  ApiResponse,
  CreateUserRequest,
  Role as ApiRole,
  UserDTO,
} from "@/types/api";

const ALLOWED_ROLES: readonly ApiRole[] = [
  "IT_ADMIN",
  "BISNIS",
  "ASET",
  "UTILITAS",
  "SEKRETARIAT",
];

function parseOptionalBooleanParam(
  raw: string | null,
  paramName: string
):
  | { ok: true; value: boolean | undefined }
  | { ok: false; response: NextResponse<ApiResponse<null>> } {
  if (raw === null || raw.trim() === "") {
    return { ok: true, value: undefined };
  }
  const normalized = raw.trim().toLowerCase();
  if (normalized === "true") return { ok: true, value: true };
  if (normalized === "false") return { ok: true, value: false };
  return {
    ok: false,
    response: jsonError(
      "INVALID_QUERY_PARAM",
      `Parameter '${paramName}' harus bernilai 'true' atau 'false'.`,
      400
    ),
  };
}

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req, ["IT_ADMIN"]);
  if (auth.errorResponse) return auth.errorResponse;

  const searchParams = req.nextUrl.searchParams;
  const pagination = parseOptionalPagination(searchParams);
  if (!pagination.ok) return pagination.response;

  const roleParam = parseEnumParam(
    searchParams.get("role"),
    ALLOWED_ROLES,
    "role"
  );
  if (!roleParam.ok) return roleParam.response;

  const activeParam = parseOptionalBooleanParam(
    searchParams.get("is_active"),
    "is_active"
  );
  if (!activeParam.ok) return activeParam.response;

  const search = parseSearchParam(searchParams);

  const where: Prisma.UserWhereInput = {
    ...(roleParam.value ? { role: roleParam.value as Role } : {}),
    ...(activeParam.value !== undefined
      ? { is_active: activeParam.value }
      : {}),
    ...(search
      ? {
          OR: [
            { email: { contains: search, mode: "insensitive" } },
            { full_name: { contains: search, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  try {
    const { enabled, page, limit, skip } = pagination.value;

    const [total, users] = await Promise.all([
      prisma.user.count({ where }),
      prisma.user.findMany({
        where,
        ...(enabled ? { skip, take: limit } : {}),
        orderBy: { created_at: "desc" },
      }),
    ]);

    return NextResponse.json<ApiResponse<UserDTO[]>>({
      success: true,
      data: users.map(toUserDTO),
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
            err instanceof Error ? err.message : "Gagal memuat akun PIC.",
        },
      },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req, ["IT_ADMIN"]);
  if (auth.errorResponse) return auth.errorResponse;

  let body: CreateUserRequest;
  try {
    body = (await req.json()) as CreateUserRequest;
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

  const email = (body.email ?? "").trim().toLowerCase();
  const fullName = (body.full_name ?? "").trim();

  if (!email || !fullName || !body.role) {
    return NextResponse.json<ApiResponse<null>>(
      {
        success: false,
        data: null,
        error: {
          code: "VALIDATION_ERROR",
          message: "Email, nama lengkap PIC, dan role divisi wajib diisi.",
        },
      },
      { status: 400 }
    );
  }

  try {
    const passwordHash = await bcrypt.hash(
      body.password?.trim() || "SierOneData2026!",
      10
    );

    const created = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email,
          full_name: fullName,
          role: body.role as Role,
          password_hash: passwordHash,
          is_active: body.is_active ?? true,
        },
      });

      await writeAuditLog(tx, {
        actor_id: auth.user.id,
        action: "USER_CREATED",
        entity_type: "User",
        entity_id: user.id,
        before_json: null,
        after_json: {
          email: user.email,
          full_name: user.full_name,
          role: user.role,
          is_active: user.is_active,
        },
      });

      return user;
    });

    return NextResponse.json<ApiResponse<UserDTO>>(
      {
        success: true,
        data: toUserDTO(created),
        error: null,
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json<ApiResponse<null>>(
      {
        success: false,
        data: null,
        error: {
          code: "CREATE_USER_FAILED",
          message:
            err instanceof Error
              ? err.message
              : "Gagal membuat akun PIC baru.",
        },
      },
      { status: 400 }
    );
  }
}
