import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import prisma from "@/lib/prisma";
import { requireAuth, writeAuditLog } from "@/lib/auth";
import { toUserDTO } from "@/lib/mappers";
import type { ApiResponse, UserDTO } from "@/types/api";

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

        const next = await tx.user.update({
          where: { id },
          data: { is_active: !existing.is_active },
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
      });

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
      const newEmail = (body.email ?? "").trim().toLowerCase();
      const newFullName = (body.full_name ?? "").trim();

      if (!newEmail || !newFullName) {
        return NextResponse.json<ApiResponse<null>>(
          {
            success: false,
            data: null,
            error: {
              code: "VALIDATION_ERROR",
              message: "Email dan nama lengkap PIC pengganti wajib diisi.",
            },
          },
          { status: 400 }
        );
      }

      const passwordHash = await bcrypt.hash(
        body.password?.trim() || "SierOneData2026!",
        10
      );

      const handoverResult = await prisma.$transaction(async (tx) => {
        const oldUser = await tx.user.findUnique({ where: { id } });
        if (!oldUser) return null;

        await tx.user.update({
          where: { id: oldUser.id },
          data: { is_active: false },
        });

        const newUser = await tx.user.create({
          data: {
            email: newEmail,
            full_name: newFullName,
            role: oldUser.role,
            password_hash: passwordHash,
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
          },
        });

        return newUser;
      });

      if (!handoverResult) {
        return NextResponse.json<ApiResponse<null>>(
          {
            success: false,
            data: null,
            error: {
              code: "NOT_FOUND",
              message: "Akun PIC lama tidak ditemukan.",
            },
          },
          { status: 404 }
        );
      }

      return NextResponse.json<ApiResponse<UserDTO>>({
        success: true,
        data: toUserDTO(handoverResult),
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
    return NextResponse.json<ApiResponse<null>>(
      {
        success: false,
        data: null,
        error: {
          code: "USER_UPDATE_FAILED",
          message:
            err instanceof Error
              ? err.message
              : "Gagal memproses pembaruan akun PIC.",
        },
      },
      { status: 400 }
    );
  }
}
