import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { Prisma } from "@prisma/client";
import prisma, { DEFAULT_TX_OPTIONS } from "@/lib/prisma";
import { jsonError } from "@/lib/api-response";
import {
  generateActivationToken,
  generateRandomPlaceholderPassword,
  requireAuth,
  writeAuditLog,
} from "@/lib/auth";
import { validatePasswordPolicy } from "@/lib/password";
import { toUserDTO } from "@/lib/mappers";
import type {
  ApiResponse,
  CreatedUserWithActivationDTO,
  UserDTO,
} from "@/types/api";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(req, ["IT_ADMIN"]);
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  let body:
    | { action: "toggle_active" }
    | {
        action: "handover";
        email: string;
        full_name: string;
        password?: string;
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
    if (body.action === "toggle_active") {
      const updated = await prisma.$transaction(async (tx) => {
        const existing = await tx.user.findUnique({ where: { id } });
        if (!existing) return null;

        const nextActive = !existing.is_active;
        const next = await tx.user.update({
          where: { id },
          data: {
            is_active: nextActive,
            ...(!nextActive
              ? { set_password_token: null, set_password_expires: null }
              : {}),
          },
        });

        await writeAuditLog(tx, {
          actor_id: auth.user.id,
          action: next.is_active ? "USER_ACTIVATED" : "USER_DEACTIVATED",
          entity_type: "User",
          entity_id: next.id,
          before_json: { email: existing.email, is_active: existing.is_active },
          after_json: { email: next.email, is_active: next.is_active },
        });

        return next;
      }, DEFAULT_TX_OPTIONS);

      if (!updated) {
        return NextResponse.json<ApiResponse<null>>(
          {
            success: false,
            data: null,
            error: { code: "NOT_FOUND", message: "Akun PIC tidak ditemukan." },
          },
          { status: 404 }
        );
      }

      return NextResponse.json<ApiResponse<UserDTO>>({
        success: true,
        data: toUserDTO(updated),
        error: null,
      });
    }

    if (body.action === "handover") {
      if (id === auth.user.id) {
        return jsonError(
          "VALIDATION_ERROR",
          "Tidak dapat melakukan serah terima pada akun Anda sendiri.",
          400
        );
      }

      const newEmail = (body.email ?? "").trim().toLowerCase();
      const newFullName = (body.full_name ?? "").trim();

      if (!newEmail || !newFullName) {
        return jsonError(
          "VALIDATION_ERROR",
          "Email dan nama lengkap PIC pengganti wajib diisi.",
          400
        );
      }

      if (!EMAIL_REGEX.test(newEmail)) {
        return jsonError(
          "VALIDATION_ERROR",
          "Format email korporat PIC pengganti tidak valid.",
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

      const passwordHash = await bcrypt.hash(
        hasTemporaryPassword
          ? rawPassword
          : generateRandomPlaceholderPassword(),
        10
      );
      const { rawToken, tokenHash, expiresAt } = generateActivationToken();

      const handoverResult = await prisma.$transaction(async (tx) => {
        const oldUser = await tx.user.findUnique({ where: { id } });
        if (!oldUser) return { status: "not_found" as const };
        if (!oldUser.is_active) return { status: "already_inactive" as const };

        await tx.user.update({
          where: { id: oldUser.id },
          data: {
            is_active: false,
            set_password_token: null,
            set_password_expires: null,
          },
        });

        const newUser = await tx.user.create({
          data: {
            email: newEmail,
            full_name: newFullName,
            role: oldUser.role,
            password_hash: passwordHash,
            set_password_token: tokenHash,
            set_password_expires: expiresAt,
            is_active: true,
          },
        });

        await writeAuditLog(tx, {
          actor_id: auth.user.id,
          action: "PIC_HANDOVER",
          entity_type: "User",
          entity_id: newUser.id,
          before_json: {
            pic_lama: oldUser.email,
            nama_pic_lama: oldUser.full_name,
            role: oldUser.role,
            is_active: true,
          },
          after_json: {
            pic_lama_status: "INACTIVE (Serah Terima Mutasi)",
            pic_baru: newUser.email,
            nama_pic_baru: newUser.full_name,
            role: newUser.role,
            is_active: true,
            has_temporary_password: hasTemporaryPassword,
            activation_expires_at: expiresAt.toISOString(),
          },
        });

        return { status: "ok" as const, user: newUser };
      }, DEFAULT_TX_OPTIONS);

      if (handoverResult.status === "not_found") {
        return jsonError("NOT_FOUND", "Akun PIC lama tidak ditemukan.", 404);
      }

      if (handoverResult.status === "already_inactive") {
        return jsonError(
          "VALIDATION_ERROR",
          "Akun PIC lama sudah berstatus nonaktif.",
          400
        );
      }

      return NextResponse.json<ApiResponse<CreatedUserWithActivationDTO>>({
        success: true,
        data: {
          ...toUserDTO(handoverResult.user),
          activation_token: rawToken,
          activation_expires_at: expiresAt.toISOString(),
        },
        error: null,
      });
    }

    return NextResponse.json<ApiResponse<null>>(
      {
        success: false,
        data: null,
        error: { code: "BAD_REQUEST", message: "Aksi tidak dikenali." },
      },
      { status: 400 }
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
      "USER_UPDATE_FAILED",
      err instanceof Error
        ? err.message
        : "Gagal memproses pembaruan akun PIC.",
      400
    );
  }
}
