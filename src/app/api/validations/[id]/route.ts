import { NextRequest, NextResponse } from "next/server";
import { ValidationStatus } from "@prisma/client";
import prisma from "@/lib/prisma";
import { requireAuth, writeAuditLog } from "@/lib/auth";
import { toValidationGateDTO } from "@/lib/mappers";
import type {
  ApiResponse,
  ReviewValidationRequest,
  ValidationGateDTO,
} from "@/types/api";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(req, [
    "BISNIS",
    "ASET",
    "UTILITAS",
    "IT_ADMIN",
  ]);
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  let body: ReviewValidationRequest;

  try {
    body = (await req.json()) as ReviewValidationRequest;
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

  if (body.status !== "APPROVED" && body.status !== "REJECTED") {
    return NextResponse.json<ApiResponse<null>>(
      {
        success: false,
        data: null,
        error: {
          code: "VALIDATION_ERROR",
          message: "Status review harus APPROVED atau REJECTED.",
        },
      },
      { status: 400 }
    );
  }

  try {
    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.validationGate.findUnique({ where: { id } });
      if (!existing) return null;

      const next = await tx.validationGate.update({
        where: { id },
        data: {
          status: body.status as ValidationStatus,
          reviewed_by: auth.user.id,
          reviewed_at: new Date(),
        },
        include: {
          submitter: {
            select: { id: true, email: true, full_name: true, role: true },
          },
          reviewer: {
            select: { id: true, email: true, full_name: true, role: true },
          },
        },
      });

      await writeAuditLog(tx, {
        actor_id: auth.user.id,
        action:
          body.status === "APPROVED"
            ? "VALIDATION_APPROVED"
            : "VALIDATION_REJECTED",
        entity_type: "ValidationGate",
        entity_id: next.id,
        before_json: { status: existing.status },
        after_json: {
          status: next.status,
          reviewed_by: auth.user.id,
          note: body.note ?? null,
        },
      });

      return next;
    });

    if (!updated) {
      return NextResponse.json<ApiResponse<null>>(
        {
          success: false,
          data: null,
          error: {
            code: "NOT_FOUND",
            message: "Antrean validasi tidak ditemukan.",
          },
        },
        { status: 404 }
      );
    }

    return NextResponse.json<ApiResponse<ValidationGateDTO>>({
      success: true,
      data: toValidationGateDTO(updated),
      error: null,
    });
  } catch (err) {
    return NextResponse.json<ApiResponse<null>>(
      {
        success: false,
        data: null,
        error: {
          code: "REVIEW_FAILED",
          message:
            err instanceof Error
              ? err.message
              : "Gagal memproses review Validation Gate.",
        },
      },
      { status: 400 }
    );
  }
}
