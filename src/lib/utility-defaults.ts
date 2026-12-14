import { Prisma, UtilityType } from "@prisma/client";

/**
 * Checks whether an imported row or validation gate belongs to Divisi Utilitas
 * based on division label or UT-XX local code prefix.
 */
export function isUtilityDivisionRow(
  division?: string | null,
  localCode?: string | null
): boolean {
  const normalizedDiv = (division ?? "").trim().toUpperCase();
  if (normalizedDiv === "UTILITAS" || normalizedDiv === "DIVISI UTILITAS") {
    return true;
  }
  const normalizedCode = (localCode ?? "").trim().toUpperCase();
  return normalizedCode.startsWith("UT-");
}

/**
 * Maps Excel status values ("Aktif", "Non-Aktif", "INACTIVE", etc.) to boolean.
 */
export function isExcelRowActive(status?: string | null): boolean {
  const normalized = (status ?? "").trim().toLowerCase();
  if (
    normalized === "non-aktif" ||
    normalized === "nonaktif" ||
    normalized === "non aktif" ||
    normalized === "inactive" ||
    normalized === "tidak aktif"
  ) {
    return false;
  }
  return true;
}

/**
 * Normalizes a local utility code (e.g., "ut-01" -> "UT-01").
 */
export function normalizeUtilityLocalCode(
  localCode?: string | null
): string | null {
  const trimmed = (localCode ?? "").trim().toUpperCase();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Builds a deterministic meter number from UT-XX local code (e.g. MTR-UT-01)
 * or falls back to kavling/tenant codes when local code is unavailable.
 */
export function buildDeterministicMeterNumber(
  localCode?: string | null,
  tenantCode?: string | null,
  kavlingCode?: string | null
): string {
  const normalizedLocal = normalizeUtilityLocalCode(localCode);
  if (normalizedLocal) {
    return `MTR-${normalizedLocal}`;
  }
  const suffix = (kavlingCode || tenantCode || "SIER").trim().toUpperCase();
  return `MTR-ELC-${suffix}`;
}

/**
 * Returns the default YYYY-MM billing period string.
 */
export function getDefaultBillingPeriod(referenceDate = new Date()): string {
  const year = referenceDate.getFullYear();
  const month = String(referenceDate.getMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

/**
 * Composite idempotency key matching UtilityRecord's @@unique([meter_number, billing_period]).
 */
export function buildUtilityMeterPeriodKey(
  meterNumber: string,
  billingPeriod: string
): string {
  return `${meterNumber.trim().toUpperCase()}::${billingPeriod.trim()}`;
}

/**
 * Composite idempotency key for tenant + location pair.
 */
export function buildUtilityTenantLocationKey(
  tenantId: string,
  locationId: string
): string {
  return `${tenantId}::${locationId}`;
}

export interface BuildDefaultUtilityRecordParams {
  tenantId: string;
  locationId: string;
  localCode?: string | null;
  tenantCode?: string | null;
  kavlingCode?: string | null;
  status?: string | null;
  utilityType?: UtilityType;
  meterNumber?: string | null;
  monthlyUsage?: number | null;
  billingPeriod?: string | null;
}

/**
 * Builds a Prisma UtilityRecordCreateManyInput with standardized defaults
 * aligned with schema.prisma and UI dropdown filters.
 */
export function buildDefaultUtilityRecordInput(
  params: BuildDefaultUtilityRecordParams
): Prisma.UtilityRecordCreateManyInput {
  const meterNumber = (
    params.meterNumber?.trim() ||
    buildDeterministicMeterNumber(
      params.localCode,
      params.tenantCode,
      params.kavlingCode
    )
  ).toUpperCase();

  const monthlyUsage =
    typeof params.monthlyUsage === "number" &&
    Number.isFinite(params.monthlyUsage)
      ? params.monthlyUsage
      : 0;

  const billingPeriod =
    params.billingPeriod?.trim() || getDefaultBillingPeriod();

  return {
    tenant_id: params.tenantId,
    location_id: params.locationId,
    utility_type: params.utilityType ?? UtilityType.ELECTRICITY,
    meter_number: meterNumber,
    monthly_usage: monthlyUsage,
    billing_period: billingPeriod,
  };
}
