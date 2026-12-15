import type {
  Division,
  LocationDTO,
  LocationOccupancyDTO,
  LocationTenantSummary,
  OccupancyRole,
  TenantDTO,
} from "@/types/api";

export function formatOccupancyRoleLabel(role?: OccupancyRole | string): string {
  if (role === "CO_TENANT") return "Co-Tenant";
  if (role === "EXPANSION") return "Ekspansi";
  return "Utama";
}

export function isLocationZoneUnset(zone?: string | null): boolean {
  if (!zone) return true;
  const trimmed = zone.trim();
  return trimmed === "" || trimmed === "-";
}

export function isLocationAreaUnset(area?: number | null): boolean {
  return typeof area !== "number" || !Number.isFinite(area) || area <= 0;
}

export function getActiveLocationOccupancies(
  loc: LocationDTO
): LocationOccupancyDTO[] {
  return (loc.occupancies ?? []).filter((o) => o.status === "ACTIVE");
}

export function getActiveTenantOccupancies(
  tenant: TenantDTO,
  sourceLocations: LocationDTO[]
): Array<
  LocationOccupancyDTO & {
    kavlingCode: string;
    zoneBlock: string;
    areaSqm: number;
  }
> {
  const seen = new Set<string>();
  const rows: Array<
    LocationOccupancyDTO & {
      kavlingCode: string;
      zoneBlock: string;
      areaSqm: number;
    }
  > = [];

  for (const occ of tenant.occupancies ?? []) {
    if (occ.status !== "ACTIVE" || seen.has(occ.id)) continue;
    seen.add(occ.id);
    const matchedLoc = sourceLocations.find((l) => l.id === occ.locationId);
    rows.push({
      ...occ,
      kavlingCode:
        occ.location?.sier_kavling_code ??
        matchedLoc?.sier_kavling_code ??
        occ.locationId,
      zoneBlock: occ.location?.zone_block ?? matchedLoc?.zone_block ?? "-",
      areaSqm: occ.location?.area_sqm ?? matchedLoc?.area_sqm ?? 0,
    });
  }

  for (const loc of sourceLocations) {
    for (const occ of getActiveLocationOccupancies(loc)) {
      if (occ.tenantId !== tenant.id || seen.has(occ.id)) continue;
      seen.add(occ.id);
      rows.push({
        ...occ,
        kavlingCode: loc.sier_kavling_code,
        zoneBlock: loc.zone_block,
        areaSqm: loc.area_sqm,
      });
    }
  }

  return rows;
}

export function getLocationTenants(loc: LocationDTO): LocationTenantSummary[] {
  const fromOccupancies: LocationTenantSummary[] = [];
  const seen = new Set<string>();

  for (const occ of getActiveLocationOccupancies(loc)) {
    if (occ.tenant && !seen.has(occ.tenant.id)) {
      seen.add(occ.tenant.id);
      fromOccupancies.push(occ.tenant);
    }
  }
  if (fromOccupancies.length > 0) {
    return fromOccupancies;
  }

  if (Array.isArray(loc.tenants) && loc.tenants.length > 0) {
    return loc.tenants;
  }
  return loc.tenant ? [loc.tenant] : [];
}

export function getLocationTenantIds(loc: LocationDTO): string[] {
  const unique = new Set<string>();
  for (const occ of getActiveLocationOccupancies(loc)) {
    if (occ.tenantId) unique.add(occ.tenantId);
  }
  for (const id of loc.tenant_ids ?? []) {
    if (id) unique.add(id);
  }
  for (const t of loc.tenants ?? []) {
    if (t.id) unique.add(t.id);
  }
  if (loc.tenant_id) {
    unique.add(loc.tenant_id);
  }
  return Array.from(unique);
}

export function locationHasTenant(loc: LocationDTO, tenantId: string): boolean {
  return Boolean(tenantId) && getLocationTenantIds(loc).includes(tenantId);
}

export function findAllocatedLocations(
  tenantId: string,
  sourceTenants: TenantDTO[],
  sourceLocations: LocationDTO[]
): LocationDTO[] {
  if (!tenantId) return [];
  const seen = new Set<string>();
  const combined: LocationDTO[] = [];

  for (const loc of sourceLocations) {
    if (locationHasTenant(loc, tenantId) && !seen.has(loc.id)) {
      seen.add(loc.id);
      combined.push(loc);
    }
  }

  const tenantRecord = sourceTenants.find((t) => t.id === tenantId);
  for (const embeddedLoc of tenantRecord?.locations ?? []) {
    if (!seen.has(embeddedLoc.id)) {
      seen.add(embeddedLoc.id);
      combined.push(embeddedLoc);
    }
  }

  return combined;
}

export function getTenantDivisionCode(
  tenantId: string,
  division: Division,
  sourceTenants: TenantDTO[]
): string {
  if (!tenantId) return "";
  const targetDiv = division.toUpperCase();
  return (
    sourceTenants
      .find((t) => t.id === tenantId)
      ?.code_mappings?.find((m) => m.division.toUpperCase() === targetDiv)
      ?.local_code ?? ""
  );
}

export function getLocationAsetCodes(
  loc: LocationDTO,
  tenants: TenantDTO[]
): string[] {
  const seen = new Set<string>();
  const codes: string[] = [];

  for (const tenantId of getLocationTenantIds(loc)) {
    const tenant = tenants.find((t) => t.id === tenantId);
    for (const mapping of tenant?.code_mappings ?? []) {
      if (mapping.division.toUpperCase() !== "ASET") continue;
      const code = mapping.local_code.trim();
      if (code && !seen.has(code)) {
        seen.add(code);
        codes.push(code);
      }
    }
  }

  return codes;
}
