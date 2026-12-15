import { getRoleLabel } from "@/lib/rbac";
import type {
  AuditLogDTO,
  LocationDTO,
  Role,
  TenantDTO,
  UserDTO,
  UtilityRecordDTO,
  ValidationGateDTO,
} from "@/types/api";

export interface AuditLookupInput {
  tenants?: TenantDTO[];
  locations?: LocationDTO[];
  utilities?: UtilityRecordDTO[];
  users?: UserDTO[];
  validations?: ValidationGateDTO[];
  auditLogs?: AuditLogDTO[];
}

export interface AuditUserSummary {
  id: string;
  full_name: string;
  email: string;
  role?: Role;
}

export interface AuditLookup {
  tenantsById: Map<string, TenantDTO>;
  locationsById: Map<string, LocationDTO>;
  utilitiesById: Map<string, UtilityRecordDTO>;
  usersById: Map<string, AuditUserSummary>;
  validationsById: Map<string, ValidationGateDTO>;
}

export interface ResolvedAuditEntity {
  entityTypeLabel: string;
  primaryCode: string;
  secondaryLabel: string | null;
  fullId: string;
  isFallback: boolean;
}

export interface AuditFieldDiff {
  key: string;
  label: string;
  changeKind: "added" | "removed" | "modified" | "unchanged";
  beforeRaw: unknown;
  afterRaw: unknown;
  beforeDisplay: string;
  afterDisplay: string;
}

const METADATA_KEYS = new Set([
  "id",
  "created_at",
  "updated_at",
  "password_hash",
  "set_password_token",
  "set_password_expires",
]);

const PIC_CONTINUITY_ACTIONS = new Set([
  "HANDOVER",
  "PIC_HANDOVER",
  "USER_DEACTIVATED",
  "USER_ACTIVATED",
  "USER_CREATED",
  "USER_PASSWORD_ACTIVATED",
]);

const ENTITY_TYPE_LABELS: Record<string, string> = {
  Tenant: "Master Tenant",
  Location: "Lokasi Kavling",
  LocationOccupancy: "Hunian Kavling",
  UtilityRecord: "Meter Utilitas",
  User: "Akun PIC",
  ValidationGate: "Gerbang Validasi",
  CodeMapping: "Pemetaan Kode",
};

const ACTION_META: Record<string, { label: string; badgeClass: string }> = {
  TENANT_CREATED: {
    label: "Registrasi Tenant Baru",
    badgeClass: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
  TENANT_UPDATED: {
    label: "Pembaruan Data Tenant",
    badgeClass: "bg-blue-50 text-[#083B70] border-blue-200",
  },
  TENANT_ARCHIVED: {
    label: "Pengarsipan Tenant",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
  },
  TENANT_RESTORED: {
    label: "Pemulihan Tenant",
    badgeClass: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
  LOCATION_CREATED: {
    label: "Registrasi Kavling Baru",
    badgeClass: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
  LOCATION_UPDATED: {
    label: "Pembaruan Data Kavling",
    badgeClass: "bg-blue-50 text-[#083B70] border-blue-200",
  },
  LOCATION_ARCHIVED: {
    label: "Pengarsipan Kavling",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
  },
  LOCATION_RESTORED: {
    label: "Pemulihan Kavling",
    badgeClass: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
  LOCATION_ASSIGNED: {
    label: "Penetapan Hunian Kavling",
    badgeClass: "bg-sky-50 text-sky-800 border-sky-200",
  },
  UTILITY_CREATED: {
    label: "Pencatatan Meter Utilitas",
    badgeClass: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
  UTILITY_UPDATED: {
    label: "Pembaruan Data Utilitas",
    badgeClass: "bg-blue-50 text-[#083B70] border-blue-200",
  },
  UTILITY_ARCHIVED: {
    label: "Pengarsipan Utilitas",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
  },
  UTILITY_RESTORED: {
    label: "Pemulihan Utilitas",
    badgeClass: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
  VALIDATION_COMMIT: {
    label: "Komit Staging Validasi",
    badgeClass: "bg-teal-50 text-teal-800 border-teal-200",
  },
  VALIDATION_SUBMITTED: {
    label: "Pengajuan Validasi Data",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
  },
  VALIDATION_APPROVED: {
    label: "Validasi Disetujui",
    badgeClass: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
  VALIDATION_BULK_APPROVED: {
    label: "Persetujuan Massal Validasi",
    badgeClass: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
  MULTI_TENANT_APPROVED: {
    label: "Persetujuan Multi-Tenant Kavling",
    badgeClass: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
  VALIDATION_REJECTED: {
    label: "Validasi Ditolak",
    badgeClass: "bg-red-50 text-red-700 border-red-200",
  },
  RULE_CREATED: {
    label: "Penambahan Aturan Kamus Data",
    badgeClass: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
  RULE_UPDATED: {
    label: "Pembaruan Aturan Kamus Data",
    badgeClass: "bg-blue-50 text-[#083B70] border-blue-200",
  },
  RULE_ACTIVATED: {
    label: "Pengaktifan Aturan Kamus Data",
    badgeClass: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
  RULE_DEACTIVATED: {
    label: "Penonaktifan Aturan Kamus Data",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
  },
  USER_CREATED: {
    label: "Pembuatan Akun PIC",
    badgeClass: "bg-indigo-50 text-indigo-800 border-indigo-200",
  },
  USER_ACTIVATED: {
    label: "Pengaktifan Akun PIC",
    badgeClass: "bg-indigo-50 text-indigo-800 border-indigo-200",
  },
  USER_DEACTIVATED: {
    label: "Penonaktifan Akun PIC",
    badgeClass: "bg-red-50 text-red-700 border-red-200",
  },
  USER_PASSWORD_ACTIVATED: {
    label: "Aktivasi Sandi PIC",
    badgeClass: "bg-indigo-50 text-indigo-800 border-indigo-200",
  },
  PIC_HANDOVER: {
    label: "Serah Terima Mutasi PIC",
    badgeClass: "bg-indigo-50 text-indigo-800 border-indigo-200",
  },
  HANDOVER: {
    label: "Serah Terima Mutasi PIC",
    badgeClass: "bg-indigo-50 text-indigo-800 border-indigo-200",
  },
};

const FIELD_LABELS: Record<string, string> = {
  area_sqm: "Luas Kavling",
  tenant_id: "Tenant",
  location_id: "Lokasi Kavling",
  monthly_usage: "Pemakaian Bulanan",
  occupancy_status: "Status Hunian",
  occupancyRole: "Peran Hunian",
  occupancy_role: "Peran Hunian",
  contractNumber: "Nomor Kontrak",
  contract_number: "Nomor Kontrak",
  resolutionNote: "Catatan Verifikasi BPO",
  existing_tenant_code: "Tenant Eksisting",
  proposed_tenant_code: "Tenant Pengaju",
  status: "Status",
  sier_tenant_code: "Kode Tenant",
  legal_name: "Nama Perusahaan",
  nib_npwp: "NIB / NPWP",
  industry_sector: "Sektor Industri",
  sier_kavling_code: "Kode Kavling",
  zone_block: "Zona / Blok",
  utility_type: "Jenis Utilitas",
  meter_number: "Nomor Meter",
  billing_period: "Periode Tagihan",
  local_code: "Kode Lokal",
  local_code_bisnis: "Kode Lokal Bisnis",
  local_name_alias: "Alias Nama Lokal",
  division: "Divisi",
  source_division: "Divisi Pengaju",
  submitted_by: "Diajukan Oleh",
  reviewed_by: "Direview Oleh",
  reviewed_at: "Waktu Review",
  conflict_type: "Jenis Konflik",
  conflict_detail: "Detail Konflik",
  note: "Catatan Review",
  promoted_master_data: "Promosi Data Induk",
  tenant_code: "Kode Tenant",
  kavling_code: "Kode Kavling",
  mappings_upserted: "Pemetaan Kode",
  utility_meter: "Nomor Meter",
  email: "Email PIC",
  full_name: "Nama Lengkap PIC",
  role: "Peran Divisi",
  is_active: "Status Akun",
  has_temporary_password: "Sandi Sementara",
  activation_expires_at: "Batas Aktivasi",
  activated_at: "Waktu Aktivasi",
  pic_lama: "Email PIC Lama",
  nama_pic_lama: "Nama PIC Lama",
  pic_lama_status: "Status PIC Lama",
  pic_baru: "Email PIC Baru",
  nama_pic_baru: "Nama PIC Baru",
  rows_committed: "Baris Tersimpan",
  tenants_affected: "Tenant Terdampak",
};

const ALL_ROLES_SET = new Set<string>([
  "IT_ADMIN",
  "BISNIS",
  "ASET",
  "UTILITAS",
  "SEKRETARIAT",
]);

export function buildAuditLookup(input: AuditLookupInput = {}): AuditLookup {
  const tenantsById = new Map<string, TenantDTO>();
  const locationsById = new Map<string, LocationDTO>();
  const utilitiesById = new Map<string, UtilityRecordDTO>();
  const usersById = new Map<string, AuditUserSummary>();
  const validationsById = new Map<string, ValidationGateDTO>();

  for (const t of input.tenants ?? []) {
    tenantsById.set(t.id, t);
    for (const loc of t.locations ?? []) {
      locationsById.set(loc.id, loc);
    }
    for (const ut of t.utility_records ?? []) {
      utilitiesById.set(ut.id, ut);
    }
  }

  for (const loc of input.locations ?? []) {
    locationsById.set(loc.id, loc);
  }

  for (const ut of input.utilities ?? []) {
    utilitiesById.set(ut.id, ut);
  }

  for (const u of input.users ?? []) {
    usersById.set(u.id, {
      id: u.id,
      full_name: u.full_name,
      email: u.email,
      role: u.role,
    });
  }

  for (const v of input.validations ?? []) {
    validationsById.set(v.id, v);
    if (v.submitter && !usersById.has(v.submitter.id)) {
      usersById.set(v.submitter.id, {
        id: v.submitter.id,
        full_name: v.submitter.full_name,
        email: v.submitter.email,
        role: v.submitter.role,
      });
    }
    if (v.reviewer && !usersById.has(v.reviewer.id)) {
      usersById.set(v.reviewer.id, {
        id: v.reviewer.id,
        full_name: v.reviewer.full_name,
        email: v.reviewer.email,
        role: v.reviewer.role,
      });
    }
  }

  for (const log of input.auditLogs ?? []) {
    if (log.actor && !usersById.has(log.actor.id)) {
      usersById.set(log.actor.id, {
        id: log.actor.id,
        full_name: log.actor.full_name,
        email: log.actor.email,
        role: log.actor.role,
      });
    }
  }

  return {
    tenantsById,
    locationsById,
    utilitiesById,
    usersById,
    validationsById,
  };
}

export function isPicContinuityAuditLog(log: AuditLogDTO): boolean {
  return (
    log.entity_type === "User" ||
    PIC_CONTINUITY_ACTIONS.has(log.action) ||
    log.action.includes("HANDOVER")
  );
}

export function getAuditEntityTypeLabel(entityType: string): string {
  return ENTITY_TYPE_LABELS[entityType] ?? entityType;
}

export function getAuditActionMeta(action: string): {
  label: string;
  badgeClass: string;
} {
  const mapped = ACTION_META[action];
  if (mapped) return mapped;

  const humanized = action
    .toLowerCase()
    .split("_")
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");

  if (action.includes("HANDOVER") || action.includes("USER")) {
    return {
      label: humanized || action,
      badgeClass: "bg-indigo-50 text-indigo-800 border-indigo-200",
    };
  }
  if (action.includes("APPROVED") || action.includes("CREATED")) {
    return {
      label: humanized || action,
      badgeClass: "bg-emerald-50 text-emerald-800 border-emerald-200",
    };
  }
  if (action.includes("REJECTED") || action.includes("DEACTIVATED")) {
    return {
      label: humanized || action,
      badgeClass: "bg-red-50 text-red-700 border-red-200",
    };
  }
  return {
    label: humanized || action,
    badgeClass: "bg-blue-50 text-[#083B70] border-blue-200",
  };
}

export function getAuditFieldLabel(key: string): string {
  if (FIELD_LABELS[key]) return FIELD_LABELS[key];
  return key
    .split("_")
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function formatUtilityTypeLabel(value: unknown): string | null {
  if (typeof value !== "string") return null;
  if (value === "WATER") return "Air Industri";
  if (value === "ELECTRICITY") return "Listrik";
  if (value === "IPAL") return "Limbah IPAL";
  return value;
}

function readJsonString(
  record: Record<string, unknown> | null | undefined,
  keys: string[]
): string | null {
  if (!record) return null;
  for (const key of keys) {
    const val = record[key];
    if (typeof val === "string" && val.trim().length > 0) {
      return val.trim();
    }
  }
  return null;
}

function shortenId(id: string): string {
  return id.length > 8 ? id.slice(0, 8) : id;
}

export function resolveAuditEntity(
  log: AuditLogDTO,
  lookup: AuditLookup
): ResolvedAuditEntity {
  const entityTypeLabel = getAuditEntityTypeLabel(log.entity_type);
  const fullId = log.entity_id;

  if (log.entity_type === "Tenant") {
    const tenant = lookup.tenantsById.get(fullId);
    if (tenant) {
      return {
        entityTypeLabel,
        primaryCode: tenant.sier_tenant_code,
        secondaryLabel: tenant.legal_name,
        fullId,
        isFallback: false,
      };
    }
    const codeFromJson =
      readJsonString(log.after_json, ["sier_tenant_code"]) ??
      readJsonString(log.before_json, ["sier_tenant_code"]);
    if (codeFromJson) {
      const nameFromJson =
        readJsonString(log.after_json, ["legal_name"]) ??
        readJsonString(log.before_json, ["legal_name"]);
      return {
        entityTypeLabel,
        primaryCode: codeFromJson,
        secondaryLabel: nameFromJson,
        fullId,
        isFallback: false,
      };
    }
  }

  if (log.entity_type === "Location") {
    const location = lookup.locationsById.get(fullId);
    if (location) {
      return {
        entityTypeLabel,
        primaryCode: location.sier_kavling_code,
        secondaryLabel: location.zone_block,
        fullId,
        isFallback: false,
      };
    }
    const codeFromJson =
      readJsonString(log.after_json, ["sier_kavling_code"]) ??
      readJsonString(log.before_json, ["sier_kavling_code"]);
    if (codeFromJson) {
      const zoneFromJson =
        readJsonString(log.after_json, ["zone_block"]) ??
        readJsonString(log.before_json, ["zone_block"]);
      return {
        entityTypeLabel,
        primaryCode: codeFromJson,
        secondaryLabel: zoneFromJson,
        fullId,
        isFallback: false,
      };
    }
  }

  if (log.entity_type === "LocationOccupancy") {
    const kavCode =
      readJsonString(log.after_json, ["sier_kavling_code", "kavlingCode"]) ??
      readJsonString(log.before_json, ["sier_kavling_code", "kavlingCode"]);
    const tntCode =
      readJsonString(log.after_json, ["sier_tenant_code", "tenantCode"]) ??
      readJsonString(log.before_json, ["sier_tenant_code", "tenantCode"]);
    const contractNum =
      readJsonString(log.after_json, ["contractNumber", "contract_number"]) ??
      readJsonString(log.before_json, ["contractNumber", "contract_number"]);
    if (kavCode || tntCode) {
      return {
        entityTypeLabel,
        primaryCode: [kavCode, tntCode].filter(Boolean).join(" • "),
        secondaryLabel: contractNum ? `Kontrak: ${contractNum}` : null,
        fullId,
        isFallback: false,
      };
    }
  }

  if (log.entity_type === "UtilityRecord") {
    const utility = lookup.utilitiesById.get(fullId);
    if (utility) {
      return {
        entityTypeLabel,
        primaryCode: utility.meter_number,
        secondaryLabel: formatUtilityTypeLabel(utility.utility_type),
        fullId,
        isFallback: false,
      };
    }
    const meterFromJson =
      readJsonString(log.after_json, ["meter_number"]) ??
      readJsonString(log.before_json, ["meter_number"]);
    if (meterFromJson) {
      const typeLabel = formatUtilityTypeLabel(
        log.after_json?.utility_type ?? log.before_json?.utility_type
      );
      return {
        entityTypeLabel,
        primaryCode: meterFromJson,
        secondaryLabel: typeLabel,
        fullId,
        isFallback: false,
      };
    }
  }

  if (log.entity_type === "User") {
    const usr = lookup.usersById.get(fullId);
    if (usr) {
      return {
        entityTypeLabel,
        primaryCode: usr.full_name,
        secondaryLabel: usr.email,
        fullId,
        isFallback: false,
      };
    }
    const nameFromJson =
      readJsonString(log.after_json, ["nama_pic_baru", "full_name"]) ??
      readJsonString(log.before_json, ["full_name", "nama_pic_lama"]);
    const emailFromJson =
      readJsonString(log.after_json, ["pic_baru", "email"]) ??
      readJsonString(log.before_json, ["email", "pic_lama"]);
    if (nameFromJson || emailFromJson) {
      return {
        entityTypeLabel,
        primaryCode: nameFromJson ?? emailFromJson!,
        secondaryLabel:
          nameFromJson && emailFromJson ? emailFromJson : null,
        fullId,
        isFallback: false,
      };
    }
  }

  if (log.entity_type === "ValidationGate") {
    const gate = lookup.validationsById.get(fullId);
    if (gate) {
      const targetCode = readJsonString(gate.payload_json, [
        "sier_tenant_code",
        "proposed_tenant_code",
        "sier_kavling_code",
        "meter_number",
        "local_code",
      ]);
      const targetName = readJsonString(gate.payload_json, [
        "legal_name",
        "proposed_tenant_name",
      ]);
      if (targetCode) {
        return {
          entityTypeLabel,
          primaryCode: targetCode,
          secondaryLabel: targetName,
          fullId,
          isFallback: false,
        };
      }
    }

    const promoted = log.after_json?.promoted_master_data as
      | Record<string, unknown>
      | undefined;
    const promotedCode = readJsonString(promoted, [
      "tenant_code",
      "kavling_code",
      "utility_meter",
    ]);
    if (promotedCode) {
      return {
        entityTypeLabel,
        primaryCode: promotedCode,
        secondaryLabel: null,
        fullId,
        isFallback: false,
      };
    }

    const affected = log.after_json?.tenants_affected;
    if (
      Array.isArray(affected) &&
      affected.length > 0 &&
      typeof affected[0] === "string"
    ) {
      const extraCount = affected.length > 1 ? ` (+${affected.length - 1})` : "";
      return {
        entityTypeLabel,
        primaryCode: `${affected[0]}${extraCount}`,
        secondaryLabel: null,
        fullId,
        isFallback: false,
      };
    }
  }

  // Generic cross-check across master maps before 8-char fallback
  const genericTenant = lookup.tenantsById.get(fullId);
  if (genericTenant) {
    return {
      entityTypeLabel,
      primaryCode: genericTenant.sier_tenant_code,
      secondaryLabel: genericTenant.legal_name,
      fullId,
      isFallback: false,
    };
  }
  const genericLoc = lookup.locationsById.get(fullId);
  if (genericLoc) {
    return {
      entityTypeLabel,
      primaryCode: genericLoc.sier_kavling_code,
      secondaryLabel: genericLoc.zone_block,
      fullId,
      isFallback: false,
    };
  }
  const genericUtil = lookup.utilitiesById.get(fullId);
  if (genericUtil) {
    return {
      entityTypeLabel,
      primaryCode: genericUtil.meter_number,
      secondaryLabel: formatUtilityTypeLabel(genericUtil.utility_type),
      fullId,
      isFallback: false,
    };
  }
  const genericUser = lookup.usersById.get(fullId);
  if (genericUser) {
    return {
      entityTypeLabel,
      primaryCode: genericUser.full_name,
      secondaryLabel: genericUser.email,
      fullId,
      isFallback: false,
    };
  }

  return {
    entityTypeLabel,
    primaryCode: shortenId(fullId),
    secondaryLabel: null,
    fullId,
    isFallback: true,
  };
}

function resolvePossibleCuid(
  val: string,
  lookup: AuditLookup
): string | null {
  const t = lookup.tenantsById.get(val);
  if (t) return `${t.sier_tenant_code} (${t.legal_name})`;
  const l = lookup.locationsById.get(val);
  if (l) return `${l.sier_kavling_code} (${l.zone_block})`;
  const u = lookup.utilitiesById.get(val);
  if (u) return u.meter_number;
  const usr = lookup.usersById.get(val);
  if (usr) return usr.full_name;
  return null;
}

export function formatAuditFieldValue(
  key: string,
  value: unknown,
  lookup: AuditLookup,
  contextRecord?: Record<string, unknown> | null,
  options?: { asciiOnly?: boolean }
): string {
  const asciiOnly = options?.asciiOnly === true;

  if (value === null || value === undefined || value === "") {
    if (key === "tenant_id") return "Tanpa Tenant";
    if (key === "location_id") return "Tanpa Kavling";
    return "Kosong";
  }

  if (key === "tenant_id" && typeof value === "string") {
    const t = lookup.tenantsById.get(value);
    return t ? `${t.sier_tenant_code} (${t.legal_name})` : shortenId(value);
  }

  if (key === "location_id" && typeof value === "string") {
    const l = lookup.locationsById.get(value);
    return l ? `${l.sier_kavling_code} (${l.zone_block})` : shortenId(value);
  }

  if (
    (key === "reviewed_by" ||
      key === "submitted_by" ||
      key === "actor_id" ||
      key === "user_id") &&
    typeof value === "string"
  ) {
    const usr = lookup.usersById.get(value);
    return usr ? usr.full_name : shortenId(value);
  }

  if (key === "area_sqm" && typeof value === "number") {
    return `${value.toLocaleString("id-ID")} ${asciiOnly ? "m2" : "m²"}`;
  }

  if (key === "monthly_usage" && typeof value === "number") {
    const utType = contextRecord?.utility_type;
    let unit = "";
    if (utType === "WATER" || utType === "IPAL") {
      unit = asciiOnly ? " m3" : " m³";
    } else if (utType === "ELECTRICITY") {
      unit = " kWh";
    }
    return `${value.toLocaleString("id-ID")}${unit}`;
  }

  if (key === "occupancy_status" && typeof value === "string") {
    if (value === "OCCUPIED") return "Terisi (Occupied)";
    if (value === "VACANT") return "Kosong (Vacant)";
    if (value === "RESERVED") return "Dipesan (Reserved)";
    return value;
  }

  if (key === "status" && typeof value === "string") {
    if (value === "ACTIVE") return "Aktif";
    if (value === "ENDED") return "Berakhir";
    if (value === "INACTIVE") return "Non-Aktif";
    if (value === "PENDING") return "Menunggu Review";
    if (value === "APPROVED") return "Disetujui";
    if (value === "RESOLVED") return "Terselesaikan";
    if (value === "REJECTED") return "Ditolak";
    return value;
  }

  if ((key === "occupancyRole" || key === "occupancy_role") && typeof value === "string") {
    if (value === "PRIMARY") return "Utama (PRIMARY)";
    if (value === "CO_TENANT") return "Co-Tenant (CO_TENANT)";
    if (value === "EXPANSION") return "Ekspansi (EXPANSION)";
    return value;
  }

  if (key === "utility_type" && typeof value === "string") {
    return formatUtilityTypeLabel(value) ?? value;
  }

  if (
    (key === "role" || key === "division" || key === "source_division") &&
    typeof value === "string"
  ) {
    if (ALL_ROLES_SET.has(value)) {
      return getRoleLabel(value as Role);
    }
    return value;
  }

  if (key === "conflict_type" && typeof value === "string") {
    if (value === "NONE") return "Tanpa Konflik";
    if (value === "DUPLICATE_TENANT") return "Indikasi Duplikasi Tenant";
    if (value === "DUPLICATE_ENTRY") return "Duplikasi Entri Kontrak";
    if (value === "DOUBLE_KAVLING") return "Konflik Kavling Ganda";
    if (value === "MULTI_TENANT_KAVLING") return "Verifikasi Multi-Tenant Kavling";
    if (value === "FORMAT_MISMATCH") return "Format Tidak Sesuai";
    return value;
  }

  if (typeof value === "boolean") {
    if (key === "is_active") return value ? "Aktif" : "Non-Aktif";
    return value ? "Ya" : "Tidak";
  }

  if (typeof value === "number") {
    return value.toLocaleString("id-ID");
  }

  if (typeof value === "string") {
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value)) {
      const parsed = new Date(value);
      if (!Number.isNaN(parsed.getTime())) {
        return parsed.toLocaleString("id-ID");
      }
    }

    const resolvedFromMap = resolvePossibleCuid(value, lookup);
    if (resolvedFromMap) return resolvedFromMap;

    if (/^c[a-z0-9]{20,30}$/.test(value)) {
      return shortenId(value);
    }

    return value;
  }

  if (Array.isArray(value)) {
    if (value.length === 0) return "Kosong";
    return value
      .map((item) =>
        formatAuditFieldValue(key, item, lookup, contextRecord, options)
      )
      .join(", ");
  }

  if (typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>).filter(
      ([subKey, subVal]) =>
        !METADATA_KEYS.has(subKey) && subVal !== null && subVal !== undefined
    );
    if (entries.length === 0) return "Kosong";
    return entries
      .map(
        ([subKey, subVal]) =>
          `${getAuditFieldLabel(subKey)}: ${formatAuditFieldValue(
            subKey,
            subVal,
            lookup,
            value as Record<string, unknown>,
            options
          )}`
      )
      .join(", ");
  }

  return String(value);
}

function isEmptyVal(v: unknown): boolean {
  return v === undefined || v === null || v === "";
}

function areValuesEqual(a: unknown, b: unknown): boolean {
  if (isEmptyVal(a) && isEmptyVal(b)) return true;
  return JSON.stringify(a) === JSON.stringify(b);
}

export function computeAuditFieldDiffs(
  log: AuditLogDTO,
  lookup: AuditLookup,
  options?: { includeUnchanged?: boolean; asciiOnly?: boolean }
): AuditFieldDiff[] {
  const beforeObj = log.before_json ?? null;
  const afterObj = log.after_json ?? null;
  const includeUnchanged = options?.includeUnchanged === true;
  const contextRecord = afterObj ?? beforeObj;

  const allKeys = Array.from(
    new Set([
      ...Object.keys(beforeObj ?? {}),
      ...Object.keys(afterObj ?? {}),
    ])
  ).filter((key) => !METADATA_KEYS.has(key));

  const diffs: AuditFieldDiff[] = [];

  for (const key of allKeys) {
    const beforeVal = beforeObj ? beforeObj[key] : undefined;
    const afterVal = afterObj ? afterObj[key] : undefined;
    const equal = areValuesEqual(beforeVal, afterVal);

    if (equal && !includeUnchanged) {
      continue;
    }

    let changeKind: AuditFieldDiff["changeKind"] = "unchanged";
    if (!equal) {
      if (!beforeObj || isEmptyVal(beforeVal)) {
        changeKind = "added";
      } else if (!afterObj || isEmptyVal(afterVal)) {
        changeKind = "removed";
      } else {
        changeKind = "modified";
      }
    }

    diffs.push({
      key,
      label: getAuditFieldLabel(key),
      changeKind,
      beforeRaw: beforeVal,
      afterRaw: afterVal,
      beforeDisplay: formatAuditFieldValue(
        key,
        beforeVal,
        lookup,
        beforeObj ?? contextRecord,
        options
      ),
      afterDisplay: formatAuditFieldValue(
        key,
        afterVal,
        lookup,
        afterObj ?? contextRecord,
        options
      ),
    });
  }

  return diffs;
}

export function summarizeAuditChangesPlainText(
  log: AuditLogDTO,
  lookup: AuditLookup,
  options?: { asciiOnly?: boolean }
): string {
  const diffs = computeAuditFieldDiffs(log, lookup, {
    includeUnchanged: false,
    asciiOnly: options?.asciiOnly,
  });

  if (diffs.length === 0) {
    return "Tidak ada perubahan atribut";
  }

  const arrow = options?.asciiOnly ? "->" : "→";

  return diffs
    .map((d) => {
      if (d.changeKind === "added" && !log.before_json) {
        return `${d.label}: ${d.afterDisplay}`;
      }
      if (d.changeKind === "removed" && !log.after_json) {
        return `${d.label}: ${d.beforeDisplay} (dihapus)`;
      }
      return `${d.label}: ${d.beforeDisplay} ${arrow} ${d.afterDisplay}`;
    })
    .join("; ");
}
