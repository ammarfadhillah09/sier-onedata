import type {
  Division,
  LocationDTO,
  Role,
  TenantDTO,
  UtilityRecordDTO,
} from "@/types/api";

export type DataMode = "api" | "mock";

export interface RawDivisionRow {
  rowNumber: number;
  divisi: Division;
  kodeLokal: string;
  namaTenant: string;
  kodeKavling: string;
  status: string;
  areaSqm?: number;
  zoneBlock?: string;
}

export type ValidationIssueType =
  | "MISSING_PT_PREFIX"
  | "FREE_SUFFIX"
  | "KAVLING_CONFLICT"
  | "INVALID_KAVLING_FORMAT"
  | "ISOLATED_COLUMN_BLOCKED";

export interface ValidationIssue {
  type: ValidationIssueType;
  severity: "error" | "warning";
  message: string;
}

export interface ConflictPeer {
  divisi: Division;
  kodeLokal: string;
  kodeKavling: string;
}

export interface ValidatedStagingRow extends RawDivisionRow {
  id: string;
  canonicalKey: string;
  suggestedTenantCode: string;
  suggestedName: string;
  normalizedName: string;
  resolvedKavling: string;
  similarityScore: number;
  issues: ValidationIssue[];
  conflictPeers?: ConflictPeer[];
  isNormalized: boolean;
  isConflictResolved: boolean;
  statusValidasi: "VALID" | "WARNING" | "CONFLICT";
}

export interface KamusDataRule {
  id: string;
  kategori_aturan: string;
  target_skema: string;
  nilai_baku: string;
  keterangan: string;
  is_active: boolean;
  is_locked?: boolean;
  updated_by: string;
  updated_at: string;
}

export interface ApiKeyRecord {
  id: string;
  name: string;
  consumer: string;
  key_prefix: string;
  key_value: string;
  scopes: string[];
  status: "ACTIVE" | "REVOKED";
  created_at: string;
  last_used_at: string;
}

export interface DivisionComplianceMetric {
  division: string;
  divisionKey: Division;
  score: number;
  validCount: number;
  totalCount: number;
  target: number;
}

export interface DashboardStats {
  totalActiveTenants: number;
  totalTenants: number;
  totalKavlings: number;
  occupiedKavlings: number;
  reservedKavlings: number;
  vacantKavlings: number;
  occupancyRate: number;
  dataHealthScore: number;
  pendingConflicts: number;
  pendingNormalizations: number;
  divisionCompliance: DivisionComplianceMetric[];
  activeConflicts: Array<{
    canonicalKey: string;
    sierTenantCode: string;
    namaTenant: string;
    detail: string;
    divisions: string;
    peers: ConflictPeer[];
  }>;
}

export interface GatewayPreviewResponse {
  statusCode: number;
  latencyMs: number;
  endpointUrl: string;
  payload: Record<string, unknown>;
}

export interface RoleMeta {
  role: Role;
  label: string;
  shortLabel: string;
  description: string;
  ownership: string;
  badgeClass: string;
  defaultRoute: string;
}

export type MasterDataTab = "tenants" | "locations" | "utilities";

export interface ConsolidatedMasterPayload {
  tenants: TenantDTO[];
  locations: LocationDTO[];
  utilities: UtilityRecordDTO[];
}
