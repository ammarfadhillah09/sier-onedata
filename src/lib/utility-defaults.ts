import { randomBytes } from "node:crypto";
import {
  Division,
  Prisma,
  TenantStatus,
  UtilityType,
} from "@prisma/client";

export const DEFAULT_UTILITY_TYPE: UtilityType = UtilityType.ELECTRICITY;
export const DEFAULT_UTILITY_MONTHLY_USAGE = 1200;

/**
 * Generates a 25-char CUID-compatible unique identifier (`c` + 24 hex chars)
 * so batch `createMany` records have deterministic in-memory foreign keys
 * without sequential per-row `create` round-trips.
 */
export function generateBatchEntityId(): string {
  return `c${randomBytes(12).toString("hex")}`;
}

export function getDefaultBillingPeriod(now: Date = new Date()): string {
  return now.toISOString().slice(0, 7);
}

/**
 * Returns true when an Excel `Status` cell represents an inactive/archived row
 * (`Non-Aktif`, `Nonaktif`, `INACTIVE`, `Arsip`, etc.).
 */
export function isInactiveRowStatus(rawStatus: unknown): boolean {
  if (typeof rawStatus === "boolean") {
    return !rawStatus;
  }
  const normalized = String(rawStatus ?? "")
    .trim()
    .toUpperCase();
  return (
    normalized === "NON-AKTIF" ||
    normalized === "NONAKTIF" ||
    normalized === "NON AKTIF" ||
    normalized === "INACTIVE" ||
    normalized === "ARSIP" ||
    normalized === "ARCHIVED"
  );
}

export function resolveRowIsActive(rawStatus: unknown): boolean {
  return !isInactiveRowStatus(rawStatus);
}

export function resolveTenantStatusFromRow(rawStatus: unknown): TenantStatus {
  return isInactiveRowStatus(rawStatus)
    ? TenantStatus.INACTIVE
    : TenantStatus.ACTIVE;
}

export function isUtilityLocalCode(localCode?: string | null): boolean {
  if (!localCode) return false;
  return /^UTL?-/i.test(localCode.trim());
}

export function normalizeRowDivision(
  rawDivision: unknown,
  localCode?: string | null
): Division | null {
  const s = String(rawDivision ?? "")
    .trim()
    .toUpperCase();
  if (s === "BISNIS" || s === "DIVISI BISNIS") return Division.BISNIS;
  if (s === "ASET" || s === "DIVISI ASET") return Division.ASET;
  if (s === "UTILITAS" || s === "DIVISI UTILITAS") return Division.UTILITAS;

  const code = (localCode ?? "").trim().toUpperCase();
  if (/^UTL?-/.test(code)) return Division.UTILITAS;
  if (/^AST-/.test(code)) return Division.ASET;
  if (/^(T-|CRM-)/.test(code)) return Division.BISNIS;

  return null;
}

/**
 * Resolves the `Division` for a `CodeMapping` row by prioritizing explicit
 * local code prefixes (`AST-`, `UT-`/`UTL-`, `T-`/`CRM-`) before falling back
 * to the submitted division label.
 */
export function resolveCodeMappingDivision(
  localCode?: string | null,
  fallbackDivision?: unknown
): Division | null {
  const code = (localCode ?? "").trim().toUpperCase();
  if (/^AST-/.test(code)) return Division.ASET;
  if (/^UTL?-/.test(code)) return Division.UTILITAS;
  if (/^(T-|CRM-)/.test(code)) return Division.BISNIS;

  return normalizeRowDivision(fallbackDivision, localCode);
}

/**
 * Builds a deterministic, collision-free meter number for auto-created
 * UtilityRecord rows (e.g. `UT-01` -> `MTR-ELC-UT-01`).
 */
export function buildDeterministicMeterNumber(params: {
  localCode?: string | null;
  tenantCode?: string | null;
  kavlingCode?: string | null;
}): string {
  const cleanLocal = (params.localCode ?? "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, "");
  if (cleanLocal) {
    return `MTR-ELC-${cleanLocal}`;
  }

  const tenantSuffix =
    (params.tenantCode ?? "TNT")
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "")
      .slice(-3) || "TNT";
  const kavSuffix =
    (params.kavlingCode ?? "K00")
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "") || "K00";
  return `MTR-ELC-${tenantSuffix}-${kavSuffix}`;
}

export function buildDefaultUtilityRecordCreateInput(params: {
  tenantId: string;
  locationId: string;
  localCode?: string | null;
  tenantCode?: string | null;
  kavlingCode?: string | null;
  rawStatus?: unknown;
  billingPeriod?: string;
}): Prisma.UtilityRecordCreateManyInput {
  return {
    tenant_id: params.tenantId,
    location_id: params.locationId,
    utility_type: DEFAULT_UTILITY_TYPE,
    meter_number: buildDeterministicMeterNumber({
      localCode: params.localCode,
      tenantCode: params.tenantCode,
      kavlingCode: params.kavlingCode,
    }),
    monthly_usage: DEFAULT_UTILITY_MONTHLY_USAGE,
    billing_period: params.billingPeriod ?? getDefaultBillingPeriod(),
    is_active: resolveRowIsActive(params.rawStatus),
  };
}

/**
 * Idempotently ensures a default `UtilityRecord` exists for `(tenantId, locationId)`
 * or `meter_number` inside an interactive transaction (used during single-ticket
 * approval in `/api/validations/[id]`). Never overwrites existing records.
 */
export async function ensureDefaultUtilityRecordInTx(
  tx: Prisma.TransactionClient,
  params: {
    tenantId: string;
    locationId: string;
    localCode?: string | null;
    tenantCode?: string | null;
    kavlingCode?: string | null;
    rawStatus?: unknown;
    billingPeriod?: string;
  }
): Promise<string | null> {
  const input = buildDefaultUtilityRecordCreateInput(params);

  const existing = await tx.utilityRecord.findFirst({
    where: {
      OR: [
        {
          meter_number: {
            equals: input.meter_number,
            mode: "insensitive",
          },
        },
        {
          tenant_id: params.tenantId,
          location_id: params.locationId,
        },
      ],
    },
    select: { id: true, meter_number: true },
  });

  if (existing) {
    return null;
  }

  const created = await tx.utilityRecord.create({
    data: input,
    select: { meter_number: true },
  });

  return created.meter_number;
}
