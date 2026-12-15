// ============================================================================
// SIER-OneData Shared API Contract (Backend & Frontend)
// ============================================================================

// --- Domain Enums (mirrored from prisma/schema.prisma) ---

export type Role = "IT_ADMIN" | "BISNIS" | "ASET" | "UTILITAS" | "SEKRETARIAT";

export type Division = "BISNIS" | "ASET" | "UTILITAS";

export type TenantStatus = "ACTIVE" | "INACTIVE";

export type OccupancyStatus = "OCCUPIED" | "VACANT" | "RESERVED";

export type OccupancyRole = "PRIMARY" | "CO_TENANT" | "EXPANSION";

export type LocationOccupancyStatus = "ACTIVE" | "ENDED";

export type UtilityType = "WATER" | "ELECTRICITY" | "IPAL";

export type ConflictType =
  | "NONE"
  | "DUPLICATE_TENANT"
  | "DUPLICATE_ENTRY"
  | "DOUBLE_KAVLING"
  | "MULTI_TENANT_KAVLING"
  | "FORMAT_MISMATCH";

export type ValidationStatus = "PENDING" | "APPROVED" | "RESOLVED" | "REJECTED";

// --- Standard API Response Envelope ---

export interface ApiError {
  code: string;
  message: string;
  details?: unknown;
}

export interface ApiMeta {
  page?: number;
  limit?: number;
  total?: number;
  total_pages?: number;
  [key: string]: unknown;
}

export interface ApiResponse<T> {
  success: boolean;
  data: T | null;
  meta?: ApiMeta;
  error: ApiError | null;
}

// --- Response DTOs ---

export interface UserDTO {
  id: string;
  email: string;
  full_name: string;
  role: Role;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface CodeMappingDTO {
  id: string;
  tenant_id: string;
  division: Division;
  local_code: string;
  local_name_alias: string;
  created_at: string;
  updated_at: string;
  tenant?: Pick<TenantDTO, "id" | "sier_tenant_code" | "legal_name">;
}

export type LocationTenantSummary = Pick<
  TenantDTO,
  "id" | "sier_tenant_code" | "legal_name" | "status"
>;

export interface OccupancyLocationSummary {
  id: string;
  sier_kavling_code: string;
  zone_block: string;
  area_sqm: number;
  occupancy_status: OccupancyStatus;
}

export interface LocationOccupancyDTO {
  id: string;
  locationId: string;
  tenantId: string;
  contractNumber: string;
  occupancyRole: OccupancyRole;
  status: LocationOccupancyStatus;
  startDate: string | null;
  endDate: string | null;
  createdAt: string;
  updatedAt: string;
  tenant?: LocationTenantSummary;
  location?: OccupancyLocationSummary;
}

export interface LocationWithTenants {
  id: string;
  kavlingCode: string;
  zone: string;
  areaSqm: number;
  occupancies: {
    id: string;
    contractNumber: string;
    occupancyRole: OccupancyRole;
    status: LocationOccupancyStatus;
    tenant: {
      id: string;
      standardCode: string;
      name: string;
    };
  }[];
}

export interface TenantWithLocations {
  id: string;
  standardCode: string;
  name: string;
  occupancies: {
    id: string;
    contractNumber: string;
    occupancyRole: OccupancyRole;
    status: LocationOccupancyStatus;
    location: {
      id: string;
      kavlingCode: string;
      zone: string;
      areaSqm: number;
    };
  }[];
}

export interface LocationDTO {
  id: string;
  sier_kavling_code: string;
  zone_block: string;
  area_sqm: number;
  occupancy_status: OccupancyStatus;
  is_active: boolean;
  tenant_id: string | null;
  tenant_ids: string[];
  created_at: string;
  updated_at: string;
  occupancies?: LocationOccupancyDTO[];
  tenant?: LocationTenantSummary | null;
  tenants?: LocationTenantSummary[];
}

export interface UtilityRecordDTO {
  id: string;
  tenant_id: string;
  location_id: string;
  utility_type: UtilityType;
  meter_number: string;
  monthly_usage: number;
  billing_period: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  tenant?: Pick<TenantDTO, "id" | "sier_tenant_code" | "legal_name">;
  location?: Pick<LocationDTO, "id" | "sier_kavling_code" | "zone_block">;
}

export interface TenantDTO {
  id: string;
  sier_tenant_code: string;
  legal_name: string;
  nib_npwp: string | null;
  industry_sector: string;
  status: TenantStatus;
  created_at: string;
  updated_at: string;
  occupancies?: LocationOccupancyDTO[];
  locations?: LocationDTO[];
  code_mappings?: CodeMappingDTO[];
  utility_records?: UtilityRecordDTO[];
}

export interface ValidationGateDTO {
  id: string;
  submitted_by: string;
  source_division: Role;
  payload_json: Record<string, unknown>;
  conflict_type: ConflictType;
  conflict_detail: string | null;
  status: ValidationStatus;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
  submitter?: Pick<UserDTO, "id" | "email" | "full_name" | "role">;
  reviewer?: Pick<UserDTO, "id" | "email" | "full_name" | "role"> | null;
}

export interface AuditLogDTO {
  id: string;
  actor_id: string;
  action: string;
  entity_type: string;
  entity_id: string;
  before_json: Record<string, unknown> | null;
  after_json: Record<string, unknown> | null;
  hmac_hash: string;
  is_hmac_valid?: boolean;
  created_at: string;
  actor?: Pick<UserDTO, "id" | "email" | "full_name" | "role">;
}

// --- Request Body Contracts ---

export interface LoginRequest {
  email: string;
  password: string;
}

export interface CreateTenantRequest {
  sier_tenant_code?: string;
  legal_name: string;
  nib_npwp?: string | null;
  industry_sector: string;
  status?: TenantStatus;
  location_ids?: string[];
  contract_number?: string;
  occupancy_role?: OccupancyRole;
}

export interface CreateLocationRequest {
  sier_kavling_code: string;
  zone_block: string;
  area_sqm: number;
  occupancy_status?: OccupancyStatus;
  tenant_id?: string | null;
  tenant_ids?: string[];
  local_code_aset?: string | null;
  contract_number?: string;
  occupancy_role?: OccupancyRole;
}

export interface UpdateLocationRequest {
  zone_block?: string;
  area_sqm?: number;
  occupancy_status?: OccupancyStatus;
  is_active?: boolean;
  tenant_id?: string | null;
  tenant_ids?: string[];
  add_tenant_ids?: string[];
  remove_tenant_ids?: string[];
  local_code_aset?: string | null;
  local_code_aset_tenant_id?: string | null;
  contract_number?: string;
  occupancy_role?: OccupancyRole;
}

export interface SubmitValidationRequest {
  source_division?: Role;
  payload_json: Record<string, unknown>;
}

export interface ReviewValidationRequest {
  status?: "APPROVED" | "REJECTED" | "RESOLVED";
  action?: "APPROVE_MULTI_TENANT" | "REJECT_CONFLICT";
  contractNumber?: string;
  resolutionNote?: string;
  note?: string;
  resolved_kavling?: string;
}

export interface BulkApproveValidationRequest {
  ids: string[];
  verificationNote?: string;
  contractOverrides?: Record<string, string>;
}

export interface BulkApproveValidationResponseDTO {
  approvedCount: number;
  skippedCount: number;
  approvedIds: string[];
  message: string;
}

export interface CreateUserRequest {
  email: string;
  full_name: string;
  role: Role;
  password?: string;
  is_active?: boolean;
}

export interface CreatedUserWithActivationDTO extends UserDTO {
  activation_token: string;
  activation_expires_at: string;
}

export interface ActivationTokenInfoDTO {
  email: string;
  full_name: string;
  role: Role;
  expires_at: string;
}

export interface ActivateAccountRequest {
  token: string;
  password: string;
}

export interface ActivatedAccountDTO {
  email: string;
  full_name: string;
  role: Role;
}

export type ValidationRuleType =
  | "PREFIX"
  | "REGEX"
  | "DUPLICATE_CHECK"
  | "SYSTEM_LOCK";

export interface ValidationRuleDTO {
  id: string;
  code: string;
  name: string;
  target_schema: string;
  rule_type: ValidationRuleType;
  pattern: string;
  description: string;
  is_active: boolean;
  is_locked: boolean;
  created_at: string;
  updated_at: string;
}

export interface CreateValidationRuleRequest {
  code: string;
  name: string;
  target_schema: string;
  rule_type: ValidationRuleType;
  pattern: string;
  description: string;
  is_active?: boolean;
}

export interface UpdateValidationRuleRequest {
  name?: string;
  target_schema?: string;
  rule_type?: ValidationRuleType;
  pattern?: string;
  description?: string;
  is_active?: boolean;
}
