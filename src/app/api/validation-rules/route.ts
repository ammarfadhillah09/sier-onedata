import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import prisma, { DEFAULT_TX_OPTIONS } from "@/lib/prisma";
import { requireAuth, writeAuditLog } from "@/lib/auth";
import { jsonError } from "@/lib/api-response";
import { toValidationRuleDTO } from "@/lib/mappers";
import {
  ALLOWED_VALIDATION_RULE_TYPES,
  DEFAULT_VALIDATION_RULE_SEEDS,
  type ValidationRuleType,
} from "@/lib/validation-rules";
import type {
  ApiResponse,
  CreateValidationRuleRequest,
  ValidationRuleDTO,
} from "@/types/api";

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    let rules = await prisma.validationRule.findMany({
      orderBy: [{ is_locked: "asc" }, { created_at: "asc" }],
    });

    if (rules.length === 0) {
      await prisma.validationRule.createMany({
        data: [...DEFAULT_VALIDATION_RULE_SEEDS],
        skipDuplicates: true,
      });
      rules = await prisma.validationRule.findMany({
        orderBy: [{ is_locked: "asc" }, { created_at: "asc" }],
      });
    }

    return NextResponse.json<ApiResponse<ValidationRuleDTO[]>>(
      {
        success: true,
        data: rules.map(toValidationRuleDTO),
        error: null,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return jsonError(
      "DATABASE_ERROR",
      err instanceof Error
        ? err.message
        : "Gagal memuat aturan Kamus Data.",
      500
    );
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req, ["IT_ADMIN"]);
  if (auth.errorResponse) return auth.errorResponse;

  let body: CreateValidationRuleRequest;
  try {
    body = (await req.json()) as CreateValidationRuleRequest;
  } catch {
    return jsonError("BAD_REQUEST", "Format JSON tidak valid.", 400);
  }

  const code = (body.code ?? "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "_");
  const name = (body.name ?? "").trim();
  const targetSchema = (body.target_schema ?? "").trim();
  const ruleType = (body.rule_type ?? "").trim().toUpperCase();
  const pattern = (body.pattern ?? "").trim();
  const description = (body.description ?? "").trim();

  if (!code || !name || !targetSchema || !ruleType || !pattern || !description) {
    return jsonError(
      "VALIDATION_ERROR",
      "Kode aturan, nama, target skema, tipe aturan, pola/parameter, dan deskripsi wajib diisi.",
      400
    );
  }

  if (
    !ALLOWED_VALIDATION_RULE_TYPES.includes(ruleType as ValidationRuleType)
  ) {
    return jsonError(
      "VALIDATION_ERROR",
      `Tipe aturan tidak valid. Pilihan: ${ALLOWED_VALIDATION_RULE_TYPES.join(", ")}.`,
      400
    );
  }

  if (ruleType === "REGEX") {
    try {
      new RegExp(pattern);
    } catch (regexErr) {
      return jsonError(
        "INVALID_REGEX",
        `Sintaks pola RegExp tidak valid: ${
          regexErr instanceof Error ? regexErr.message : "Format regex salah."
        }`,
        400
      );
    }
  }

  try {
    const created = await prisma.$transaction(async (tx) => {
      const rule = await tx.validationRule.create({
        data: {
          code,
          name,
          target_schema: targetSchema,
          rule_type: ruleType,
          pattern,
          description,
          is_active: body.is_active ?? true,
          is_locked: false,
        },
      });

      await writeAuditLog(tx, {
        actor_id: auth.user.id,
        action: "RULE_CREATED",
        entity_type: "ValidationRule",
        entity_id: rule.id,
        before_json: null,
        after_json: {
          code: rule.code,
          name: rule.name,
          target_schema: rule.target_schema,
          rule_type: rule.rule_type,
          pattern: rule.pattern,
          is_active: rule.is_active,
        },
      });

      return rule;
    }, DEFAULT_TX_OPTIONS);

    return NextResponse.json<ApiResponse<ValidationRuleDTO>>(
      {
        success: true,
        data: toValidationRuleDTO(created),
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
        "DUPLICATE_RULE_CODE",
        `Kode aturan "${code}" sudah terdaftar di Kamus Data.`,
        409
      );
    }

    return jsonError(
      "CREATE_RULE_FAILED",
      err instanceof Error ? err.message : "Gagal menyimpan aturan Kamus Data.",
      400
    );
  }
}
