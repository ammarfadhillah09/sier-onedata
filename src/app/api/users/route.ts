import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { Prisma, Role } from "@prisma/client";
import prisma, { DEFAULT_TX_OPTIONS } from "@/lib/prisma";
import {
  generateActivationToken,
  generateRandomPlaceholderPassword,
  requireAuth,
  writeAuditLog,
} from "@/lib/auth";
import { validatePasswordPolicy } from "@/lib/password";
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
  CreatedUserWithActivationDTO,
  CreateUserRequest,
  Role as ApiRole,
  UserDTO,
} from "@/types/api";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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
    return jsonError(
      "VALIDATION_ERROR",
      "Email, nama lengkap PIC, dan role divisi wajib diisi.",
      400
    );
  }

  if (!EMAIL_REGEX.test(email)) {
    return jsonError(
      "VALIDATION_ERROR",
      "Format email korporat tidak valid.",
      400
    );
  }

  if (!ALLOWED_ROLES.includes(body.role)) {
    return jsonError(
      "VALIDATION_ERROR",
      `Role divisi tidak valid. Pilihan: ${ALLOWED_ROLES.join(", ")}.`,
      400
    );
  }

  const rawPassword = typeof body.password === "string" ? body.password : "";
  const hasTemporaryPassword = rawPassword.length > 0;
  if (hasTemporaryPassword) {
    const policyError = validatePasswordPolicy(rawPassword);
    if (policyError) {
      return jsonError("VALIDATION_ERROR", policyError, 400);
    }
  }

  try {
    const passwordHash = await bcrypt.hash(
      hasTemporaryPassword ? rawPassword : generateRandomPlaceholderPassword(),
      10
    );
    const { rawToken, tokenHash, expiresAt } = generateActivationToken();

    const created = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email,
          full_name: fullName,
          role: body.role as Role,
          password_hash: passwordHash,
          set_password_token: tokenHash,
          set_password_expires: expiresAt,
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
          has_temporary_password: hasTemporaryPassword,
          activation_expires_at: expiresAt.toISOString(),
        },
      });

      return user;
    }, DEFAULT_TX_OPTIONS);

    return NextResponse.json<ApiResponse<CreatedUserWithActivationDTO>>(
      {
        success: true,
        data: {
          ...toUserDTO(created),
          activation_token: rawToken,
          activation_expires_at: expiresAt.toISOString(),
        },
        error: null,
      },
      { status: 201 }
    );
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002"
    ) {
      return jsonError(
        "EMAIL_ALREADY_EXISTS",
        "Email korporat tersebut sudah terdaftar pada akun PIC lain.",
        409
      );
    }

    return jsonError(
      "CREATE_USER_FAILED",
      err instanceof Error ? err.message : "Gagal membuat akun PIC baru.",
      400
    );
  }
}
