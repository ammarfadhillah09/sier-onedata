import type {
  AuditLog,
  CodeMapping,
  Location,
  LocationOccupancy,
  Tenant,
  User,
  UtilityRecord,
  ValidationGate,
  ValidationRule,
} from "@prisma/client";
import { verifyAuditHmac } from "@/lib/audit";
import type {
  AuditLogDTO,
  CodeMappingDTO,
  ConflictType,
  Division,
  LocationDTO,
  LocationOccupancyDTO,
  LocationOccupancyStatus,
  LocationTenantSummary,
  OccupancyRole,
  OccupancyStatus,
  Role,
  TenantDTO,
  TenantStatus,
  UserDTO,
  UtilityRecordDTO,
  UtilityType,
  ValidationGateDTO,
  ValidationRuleDTO,
  ValidationRuleType,
  ValidationStatus,
} from "@/types/api";

export function toUserDTO(u: User): UserDTO {
  return {
    id: u.id,
    email: u.email,
    full_name: u.full_name,
    role: u.role as Role,
    is_active: u.is_active,
    created_at: u.created_at.toISOString(),
    updated_at: u.updated_at.toISOString(),
  };
}

export function buildDivisionMappings(
  codeMappings: Pick<CodeMapping, "division" | "local_code">[]
): Record<"bisnis" | "aset" | "utilitas", string> {
  const mappings: Record<"bisnis" | "aset" | "utilitas", string> = {
    bisnis: "-",
    aset: "-",
    utilitas: "-",
  };

  for (const m of codeMappings) {
    const key = m.division.toLowerCase();
    if (key === "bisnis" || key === "aset" || key === "utilitas") {
      mappings[key] = m.local_code;
    }
  }

  return mappings;
}

export function toCodeMappingDTO(m: CodeMapping): CodeMappingDTO {
  return {
    id: m.id,
    tenant_id: m.tenant_id,
    division: m.division as Division,
    local_code: m.local_code,
    local_name_alias: m.local_name_alias,
    created_at: m.created_at.toISOString(),
    updated_at: m.updated_at.toISOString(),
  };
}

type TenantSummaryInput = Pick<
  Tenant,
  "id" | "sier_tenant_code" | "legal_name" | "status"
>;

export type LocationOccupancyInput = LocationOccupancy & {
  tenant?: TenantSummaryInput | null;
  location?:
    | (Location & {
        occupancies?: Array<
          LocationOccupancy & {
            tenant?: TenantSummaryInput | null;
          }
        >;
      })
    | null;
};

export function toLocationOccupancyDTO(
  o: LocationOccupancyInput
): LocationOccupancyDTO {
  return {
    id: o.id,
    locationId: o.locationId,
    tenantId: o.tenantId,
    contractNumber: o.contractNumber,
    occupancyRole: o.occupancyRole as OccupancyRole,
    status: o.status as LocationOccupancyStatus,
    startDate: o.startDate ? o.startDate.toISOString() : null,
    endDate: o.endDate ? o.endDate.toISOString() : null,
    createdAt: o.createdAt.toISOString(),
    updatedAt: o.updatedAt.toISOString(),
    tenant: o.tenant
      ? {
          id: o.tenant.id,
          sier_tenant_code: o.tenant.sier_tenant_code,
          legal_name: o.tenant.legal_name,
          status: o.tenant.status as TenantStatus,
        }
      : undefined,
    location: o.location
      ? {
          id: o.location.id,
          sier_kavling_code: o.location.sier_kavling_code,
          zone_block: o.location.zone_block,
          area_sqm: o.location.area_sqm,
          occupancy_status: o.location.occupancy_status as OccupancyStatus,
        }
      : undefined,
  };
}

export function toLocationDTO(
  l: Location & {
    occupancies?: LocationOccupancyInput[];
    tenants?: TenantSummaryInput[];
  }
): LocationDTO {
  const occupancyDtos = (l.occupancies ?? []).map(toLocationOccupancyDTO);
  const activeOccupancies = occupancyDtos.filter((o) => o.status === "ACTIVE");

  const tenantMap = new Map<string, LocationTenantSummary>();
  for (const occ of activeOccupancies) {
    if (occ.tenant && !tenantMap.has(occ.tenant.id)) {
      tenantMap.set(occ.tenant.id, occ.tenant);
    }
  }
  for (const t of l.tenants ?? []) {
    if (!tenantMap.has(t.id)) {
      tenantMap.set(t.id, {
        id: t.id,
        sier_tenant_code: t.sier_tenant_code,
        legal_name: t.legal_name,
        status: t.status as TenantStatus,
      });
    }
  }

  const tenantsList = Array.from(tenantMap.values());
  const primaryTenant = tenantsList[0] ?? null;

  return {
    id: l.id,
    sier_kavling_code: l.sier_kavling_code,
    zone_block: l.zone_block,
    area_sqm: l.area_sqm,
    occupancy_status: l.occupancy_status as OccupancyStatus,
    is_active: l.is_active,
    tenant_id: primaryTenant?.id ?? null,
    tenant_ids: tenantsList.map((t) => t.id),
    created_at: l.created_at.toISOString(),
    updated_at: l.updated_at.toISOString(),
    occupancies: occupancyDtos,
    tenant: primaryTenant,
    tenants: tenantsList,
  };
}

export function toUtilityRecordDTO(
  u: UtilityRecord & {
    tenant?: Pick<Tenant, "id" | "sier_tenant_code" | "legal_name"> | null;
    location?: Pick<
      Location,
      "id" | "sier_kavling_code" | "zone_block"
    > | null;
  }
): UtilityRecordDTO {
  return {
    id: u.id,
    tenant_id: u.tenant_id,
    location_id: u.location_id,
    utility_type: u.utility_type as UtilityType,
    meter_number: u.meter_number,
    monthly_usage: u.monthly_usage,
    billing_period: u.billing_period,
    is_active: u.is_active,
    created_at: u.created_at.toISOString(),
    updated_at: u.updated_at.toISOString(),
    tenant: u.tenant
      ? {
          id: u.tenant.id,
          sier_tenant_code: u.tenant.sier_tenant_code,
          legal_name: u.tenant.legal_name,
        }
      : undefined,
    location: u.location
      ? {
          id: u.location.id,
          sier_kavling_code: u.location.sier_kavling_code,
          zone_block: u.location.zone_block,
        }
      : undefined,
  };
}

export function toTenantDTO(
  t: Tenant & {
    occupancies?: LocationOccupancyInput[];
    locations?: Array<
      Location & {
        occupancies?: LocationOccupancyInput[];
        tenants?: TenantSummaryInput[];
      }
    >;
    code_mappings?: CodeMapping[];
    utility_records?: UtilityRecord[];
  }
): TenantDTO {
  const occupancyDtos = (t.occupancies ?? []).map((o) =>
    toLocationOccupancyDTO({
      ...o,
      tenant: o.tenant ?? {
        id: t.id,
        sier_tenant_code: t.sier_tenant_code,
        legal_name: t.legal_name,
        status: t.status,
      },
    })
  );

  const locationMap = new Map<string, LocationDTO>();
  for (const occ of t.occupancies ?? []) {
    if (occ.status !== "ACTIVE" || !occ.location) continue;
    if (!locationMap.has(occ.location.id)) {
      locationMap.set(
        occ.location.id,
        toLocationDTO({
          ...occ.location,
          occupancies: occ.location.occupancies ?? [occ],
        })
      );
    }
  }
  for (const loc of t.locations ?? []) {
    if (!locationMap.has(loc.id)) {
      locationMap.set(loc.id, toLocationDTO(loc));
    }
  }

  return {
    id: t.id,
    sier_tenant_code: t.sier_tenant_code,
    legal_name: t.legal_name,
    nib_npwp: t.nib_npwp,
    industry_sector: t.industry_sector,
    status: t.status as TenantStatus,
    created_at: t.created_at.toISOString(),
    updated_at: t.updated_at.toISOString(),
    occupancies: occupancyDtos,
    locations: Array.from(locationMap.values()),
    code_mappings: t.code_mappings?.map((m) => toCodeMappingDTO(m)),
    utility_records: t.utility_records?.map((u) => toUtilityRecordDTO(u)),
  };
}

export function toValidationGateDTO(
  g: ValidationGate & {
    submitter?: Pick<User, "id" | "email" | "full_name" | "role"> | null;
    reviewer?: Pick<User, "id" | "email" | "full_name" | "role"> | null;
  }
): ValidationGateDTO {
  return {
    id: g.id,
    submitted_by: g.submitted_by,
    source_division: g.source_division as Role,
    payload_json: (g.payload_json ?? {}) as Record<string, unknown>,
    conflict_type: g.conflict_type as ConflictType,
    conflict_detail: g.conflict_detail,
    status: g.status as ValidationStatus,
    reviewed_by: g.reviewed_by,
    reviewed_at: g.reviewed_at ? g.reviewed_at.toISOString() : null,
    created_at: g.created_at.toISOString(),
    updated_at: g.updated_at.toISOString(),
    submitter: g.submitter
      ? {
          id: g.submitter.id,
          email: g.submitter.email,
          full_name: g.submitter.full_name,
          role: g.submitter.role as Role,
        }
      : undefined,
    reviewer: g.reviewer
      ? {
          id: g.reviewer.id,
          email: g.reviewer.email,
          full_name: g.reviewer.full_name,
          role: g.reviewer.role as Role,
        }
      : null,
  };
}

export function toAuditLogDTO(
  a: AuditLog & {
    actor?: Pick<User, "id" | "email" | "full_name" | "role"> | null;
  }
): AuditLogDTO {
  const beforeJson = (a.before_json ?? null) as Record<string, unknown> | null;
  const afterJson = (a.after_json ?? null) as Record<string, unknown> | null;

  let isHmacValid = false;
  try {
    isHmacValid = verifyAuditHmac(
      {
        actor_id: a.actor_id,
        action: a.action,
        entity_type: a.entity_type,
        entity_id: a.entity_id,
        before_json: beforeJson,
        after_json: afterJson,
      },
      a.hmac_hash
    );
  } catch {
    isHmacValid = false;
  }

  return {
    id: a.id,
    actor_id: a.actor_id,
    action: a.action,
    entity_type: a.entity_type,
    entity_id: a.entity_id,
    before_json: beforeJson,
    after_json: afterJson,
    hmac_hash: a.hmac_hash,
    is_hmac_valid: isHmacValid,
    created_at: a.created_at.toISOString(),
    actor: a.actor
      ? {
          id: a.actor.id,
          email: a.actor.email,
          full_name: a.actor.full_name,
          role: a.actor.role as Role,
        }
      : undefined,
  };
}

export function toValidationRuleDTO(r: ValidationRule): ValidationRuleDTO {
  return {
    id: r.id,
    code: r.code,
    name: r.name,
    target_schema: r.target_schema,
    rule_type: r.rule_type as ValidationRuleType,
    pattern: r.pattern,
    description: r.description,
    is_active: r.is_active,
    is_locked: r.is_locked,
    created_at: r.created_at.toISOString(),
    updated_at: r.updated_at.toISOString(),
  };
}
