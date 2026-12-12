import { NextRequest } from "next/server";
import bcrypt from "bcryptjs";
import prisma, { DEFAULT_TX_OPTIONS } from "@/lib/prisma";
import { jsonError, jsonSuccess } from "@/lib/api-response";
import { hashActivationToken, writeAuditLog } from "@/lib/auth";
import { validatePasswordPolicy } from "@/lib/password";
import type {
  ActivatedAccountDTO,
  ActivationTokenInfoDTO,
  Role,
} from "@/types/api";

export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get("token")?.trim() ?? "";
  if (!token) {
    return jsonError(
      "INVALID_TOKEN",
      "Token aktivasi tidak ditemukan pada tautan.",
      400
    );
  }

  try {
    const user = await prisma.user.findUnique({
      where: { set_password_token: hashActivationToken(token) },
    });

    if (!user) {
      return jsonError(
        "INVALID_TOKEN",
        "Tautan aktivasi tidak valid atau sudah pernah digunakan.",
        404
      );
    }

    if (!user.is_active) {
      return jsonError(
        "ACCOUNT_INACTIVE",
        "Akun PIC ini sedang dinonaktifkan. Hubungi Divisi IT.",
        403
      );
    }

    if (
      !user.set_password_expires ||
      user.set_password_expires.getTime() < Date.now()
    ) {
      return jsonError(
        "TOKEN_EXPIRED",
        "Tautan aktivasi telah kedaluwarsa. Hubungi Divisi IT untuk bantuan akses.",
        410
      );
    }

    return jsonSuccess<ActivationTokenInfoDTO>({
      email: user.email,
      full_name: user.full_name,
      role: user.role as Role,
      expires_at: user.set_password_expires.toISOString(),
    });
  } catch (err) {
    return jsonError(
      "DATABASE_ERROR",
      err instanceof Error
        ? err.message
        : "Gagal memverifikasi tautan aktivasi.",
      500
    );
  }
}

export async function POST(req: NextRequest) {
  let body: { token?: unknown; password?: unknown };
  try {
    body = (await req.json()) as { token?: unknown; password?: unknown };
  } catch {
    return jsonError("BAD_REQUEST", "Format JSON tidak valid.", 400);
  }

  const token = typeof body.token === "string" ? body.token.trim() : "";
  const password = typeof body.password === "string" ? body.password : "";

  if (!token) {
    return jsonError(
      "INVALID_TOKEN",
      "Token aktivasi tidak ditemukan pada tautan.",
      400
    );
  }

  const policyError = validatePasswordPolicy(password);
  if (policyError) {
    return jsonError("VALIDATION_ERROR", policyError, 400);
  }

  try {
    const tokenHash = hashActivationToken(token);
    const user = await prisma.user.findUnique({
      where: { set_password_token: tokenHash },
    });

    if (!user) {
      return jsonError(
        "INVALID_TOKEN",
        "Tautan aktivasi tidak valid atau sudah pernah digunakan.",
        404
      );
    }

    if (!user.is_active) {
      return jsonError(
        "ACCOUNT_INACTIVE",
        "Akun PIC ini sedang dinonaktifkan. Hubungi Divisi IT.",
        403
      );
    }

    if (
      !user.set_password_expires ||
      user.set_password_expires.getTime() < Date.now()
    ) {
      return jsonError(
        "TOKEN_EXPIRED",
        "Tautan aktivasi telah kedaluwarsa. Hubungi Divisi IT untuk bantuan akses.",
        410
      );
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const activated = await prisma.$transaction(async (tx) => {
      const updated = await tx.user.updateMany({
        where: {
          id: user.id,
          set_password_token: tokenHash,
          is_active: true,
          set_password_expires: { gte: new Date() },
        },
        data: {
          password_hash: passwordHash,
          set_password_token: null,
          set_password_expires: null,
        },
      });

      if (updated.count !== 1) {
        return false;
      }

      await writeAuditLog(tx, {
        actor_id: user.id,
        action: "USER_PASSWORD_ACTIVATED",
        entity_type: "User",
        entity_id: user.id,
        before_json: {
          email: user.email,
          activation_status: "PENDING",
        },
        after_json: {
          email: user.email,
          activation_status: "COMPLETED",
          password_updated: true,
        },
      });

      return true;
    }, DEFAULT_TX_OPTIONS);

    if (!activated) {
      return jsonError(
        "INVALID_TOKEN",
        "Tautan aktivasi sudah pernah digunakan atau kedaluwarsa.",
        409
      );
    }

    return jsonSuccess<ActivatedAccountDTO>({
      email: user.email,
      full_name: user.full_name,
      role: user.role as Role,
    });
  } catch (err) {
    return jsonError(
      "ACTIVATION_FAILED",
      err instanceof Error
        ? err.message
        : "Gagal menyimpan kata sandi baru.",
      500
    );
  }
}
