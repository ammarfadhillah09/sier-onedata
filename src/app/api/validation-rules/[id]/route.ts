import { NextRequest, NextResponse } from "next/server";
import prisma, { DEFAULT_TX_OPTIONS } from "@/lib/prisma";
import { requireAuth, writeAuditLog } from "@/lib/auth";
import { jsonError } from "@/lib/api-response";
import { toValidationRuleDTO } from "@/lib/mappers";
import {
  ALLOWED_VALIDATION_RULE_TYPES,
  type ValidationRuleType,
} from "@/lib/validation-rules";
import type {
  ApiResponse,
  UpdateValidationRuleRequest,
  ValidationRuleDTO,
} from "@/types/api";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(req, ["IT_ADMIN"]);
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;

  let body: UpdateValidationRuleRequest;
  try {
    body = (await req.json()) as UpdateValidationRuleRequest;
  } catch {
    return jsonError("BAD_REQUEST", "Format JSON tidak valid.", 400);
  }

  if (body.rule_type !== undefined) {
    const normalizedType = String(body.rule_type).trim().toUpperCase();
    if (
      !ALLOWED_VALIDATION_RULE_TYPES.includes(
        normalizedType as ValidationRuleType
      )
    ) {
      return jsonError(
        "VALIDATION_ERROR",
        `Tipe aturan tidak valid. Pilihan: ${ALLOWED_VALIDATION_RULE_TYPES.join(", ")}.`,
        400
      );
    }
  }

  try {
    const outcome = await prisma.$transaction(async (tx) => {
      const existing = await tx.validationRule.findUnique({ where: { id } });
      if (!existing) {
        return { kind: "not_found" as const };
      }

      if (existing.is_locked) {
        return { kind: "locked" as const };
      }

      const nextName =
        body.name !== undefined ? body.name.trim() : existing.name;
      const nextTargetSchema =
        body.target_schema !== undefined
          ? body.target_schema.trim()
          : existing.target_schema;
      const nextRuleType =
        body.rule_type !== undefined
          ? String(body.rule_type).trim().toUpperCase()
          : existing.rule_type;
      const nextPattern =
        body.pattern !== undefined ? body.pattern.trim() : existing.pattern;
      const nextDescription =
        body.description !== undefined
          ? body.description.trim()
          : existing.description;
      const nextIsActive =
        typeof body.is_active === "boolean"
          ? body.is_active
          : existing.is_active;

      if (
        !nextName ||
        !nextTargetSchema ||
        !nextPattern ||
        !nextDescription
      ) {
        return {
          kind: "validation_error" as const,
          message:
            "Nama, target skema, pola/parameter, dan deskripsi aturan tidak boleh kosong.",
        };
      }

      if (nextRuleType === "REGEX") {
        try {
          new RegExp(nextPattern);
        } catch (regexErr) {
          return {
            kind: "invalid_regex" as const,
            message: `Sintaks pola RegExp tidak valid: ${
              regexErr instanceof Error ? regexErr.message : "Format regex salah."
            }`,
          };
        }
      }

      const updated = await tx.validationRule.update({
        where: { id },
        data: {
          name: nextName,
          target_schema: nextTargetSchema,
          rule_type: nextRuleType,
          pattern: nextPattern,
          description: nextDescription,
          is_active: nextIsActive,
        },
      });

      const auditAction =
        existing.is_active !== updated.is_active
          ? updated.is_active
            ? "RULE_ACTIVATED"
            : "RULE_DEACTIVATED"
          : "RULE_UPDATED";

      await writeAuditLog(tx, {
        actor_id: auth.user.id,
        action: auditAction,
        entity_type: "ValidationRule",
        entity_id: updated.id,
        before_json: {
          name: existing.name,
          target_schema: existing.target_schema,
          rule_type: existing.rule_type,
          pattern: existing.pattern,
          description: existing.description,
          is_active: existing.is_active,
        },
        after_json: {
          name: updated.name,
          target_schema: updated.target_schema,
          rule_type: updated.rule_type,
          pattern: updated.pattern,
          description: updated.description,
          is_active: updated.is_active,
        },
      });

      return { kind: "ok" as const, rule: updated };
    }, DEFAULT_TX_OPTIONS);

    if (outcome.kind === "not_found") {
      return jsonError(
        "NOT_FOUND",
        "Aturan Kamus Data tidak ditemukan.",
        404
      );
    }

    if (outcome.kind === "locked") {
      return jsonError(
        "RULE_LOCKED",
        "Aturan sistem terkunci (is_locked = true) dan tidak dapat diubah atau dinonaktifkan.",
        403
      );
    }

    if (outcome.kind === "validation_error") {
      return jsonError("VALIDATION_ERROR", outcome.message, 400);
    }

    if (outcome.kind === "invalid_regex") {
      return jsonError("INVALID_REGEX", outcome.message, 400);
    }

    return NextResponse.json<ApiResponse<ValidationRuleDTO>>({
      success: true,
      data: toValidationRuleDTO(outcome.rule),
      error: null,
    });
  } catch (err) {
    return jsonError(
      "UPDATE_RULE_FAILED",
      err instanceof Error ? err.message : "Gagal memperbarui aturan Kamus Data.",
      400
    );
  }
}
