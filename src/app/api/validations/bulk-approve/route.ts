import { NextRequest, NextResponse } from "next/server";
import {
  ConflictType,
  Role as PrismaRole,
  ValidationStatus,
} from "@prisma/client";
import prisma, { BULK_TX_OPTIONS } from "@/lib/prisma";
import { requireAuth, writeAuditLog } from "@/lib/auth";
import { getValidationAuthorityRole } from "@/lib/rbac";
import { promoteApprovedValidation } from "@/lib/validation-promotion";
import type {
  ApiResponse,
  ConflictType as ApiConflictType,
  Role as ApiRole,
} from "@/types/api";

export const maxDuration = 60;

interface PeerPayload {
  divisi?: unknown;
  kodeKavling?: unknown;
}

function readPayloadString(
  payload: Record<string, unknown>,
  keys: string[]
): string | undefined {
  for (const key of keys) {
    const val = payload[key];
    if (typeof val === "string" && val.trim().length > 0) {
      return val.trim();
    }
  }
  return undefined;
}

function resolvePreferredAssetKavling(
  payload: Record<string, unknown>
): string | undefined {
  const peers = Array.isArray(payload.peers)
    ? (payload.peers as PeerPayload[])
    : [];

  const asetPeer = peers.find(
    (p) =>
      typeof p.divisi === "string" &&
      p.divisi.trim().toUpperCase() === "ASET" &&
      typeof p.kodeKavling === "string" &&
      p.kodeKavling.trim().length > 0
  );
  if (asetPeer && typeof asetPeer.kodeKavling === "string") {
    return asetPeer.kodeKavling.trim().toUpperCase();
  }

  const direct = readPayloadString(payload, [
    "sier_kavling_code",
    "kode_kavling",
  ]);
  if (direct) return direct.toUpperCase();

  const firstPeer = peers.find(
    (p) => typeof p.kodeKavling === "string" && p.kodeKavling.trim().length > 0
  );
  if (firstPeer && typeof firstPeer.kodeKavling === "string") {
    return firstPeer.kodeKavling.trim().toUpperCase();
  }

  return undefined;
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req, ["ASET"]);
  if (auth.errorResponse) return auth.errorResponse;

  let body: { ids?: string[]; note?: string };
  try {
    body = (await req.json()) as { ids?: string[]; note?: string };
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

  const targetIds = Array.from(
    new Set(
      (Array.isArray(body.ids) ? body.ids : [])
        .map((id) => (typeof id === "string" ? id.trim() : ""))
        .filter((id) => id.length > 0)
    )
  );

  if (targetIds.length === 0) {
    return NextResponse.json<ApiResponse<null>>(
      {
        success: false,
        data: null,
        error: {
          code: "VALIDATION_ERROR",
          message: "Daftar ID tiket validasi wajib disertakan.",
        },
      },
      { status: 400 }
    );
  }

  const resolutionNote =
    body.note?.trim() || "Disahkan secara massal oleh PIC Divisi Aset";

  try {
    const result = await prisma.$transaction(async (tx) => {
      const candidates = await tx.validationGate.findMany({
        where: {
          id: { in: targetIds },
          status: ValidationStatus.PENDING,
          conflict_type: ConflictType.DOUBLE_KAVLING,
        },
        orderBy: { created_at: "asc" },
      });

      const approvedIds: string[] = [];

      for (const gate of candidates) {
        const payloadObj =
          gate.payload_json &&
          typeof gate.payload_json === "object" &&
          !Array.isArray(gate.payload_json)
            ? (gate.payload_json as Record<string, unknown>)
            : {};

        const requiredRole = getValidationAuthorityRole(
          gate.conflict_type as ApiConflictType,
          payloadObj,
          gate.source_division as ApiRole
        );

        if (requiredRole !== "ASET") {
          continue;
        }

        const resolvedKavling = resolvePreferredAssetKavling(payloadObj);

        const promoted = await promoteApprovedValidation(tx, gate, {
          resolvedKavling,
          approverRole: PrismaRole.ASET,
        });

        const updatedGate = await tx.validationGate.update({
          where: { id: gate.id },
          data: {
            status: ValidationStatus.APPROVED,
            reviewed_by: auth.user.id,
            reviewed_at: new Date(),
          },
        });

        await writeAuditLog(tx, {
          actor_id: auth.user.id,
          action: "VALIDATION_APPROVED",
          entity_type: "ValidationGate",
          entity_id: updatedGate.id,
          before_json: { status: gate.status },
          after_json: {
            status: updatedGate.status,
            reviewed_by: auth.user.id,
            bulk_approve: true,
            resolutionNote,
            ...(promoted ? { promoted_master_data: promoted } : {}),
          },
        });

        approvedIds.push(updatedGate.id);
      }

      return {
        approvedCount: approvedIds.length,
        skippedCount: Math.max(0, targetIds.length - approvedIds.length),
        approvedIds,
      };
    }, BULK_TX_OPTIONS);

    return NextResponse.json<
      ApiResponse<{
        approvedCount: number;
        skippedCount: number;
        approvedIds: string[];
      }>
    >({
      success: true,
      data: result,
      error: null,
    });
  } catch (err) {
    return NextResponse.json<ApiResponse<null>>(
      {
        success: false,
        data: null,
        error: {
          code: "BULK_APPROVE_FAILED",
          message:
            err instanceof Error
              ? err.message
              : "Gagal mengesahkan antrean konflik kavling secara massal.",
        },
      },
      { status: 400 }
    );
  }
}
