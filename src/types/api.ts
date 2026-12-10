// ============================================================================
// SIER-OneData Shared API Contract (Backend & Frontend)
// ============================================================================

// --- Domain Enums (mirrored from prisma/schema.prisma) ---

export type Role = "IT_ADMIN" | "BISNIS" | "ASET" | "UTILITAS" | "SEKRETARIAT";

export type Division = "BISNIS" | "ASET" | "UTILITAS";

export type TenantStatus = "ACTIVE" | "INACTIVE";

export type OccupancyStatus = "OCCUPIED" | "VACANT" | "RESERVED";

export type UtilityType = "WATER" | "ELECTRICITY" | "IPAL";

export type ConflictType =
  | "NONE"
  | "DUPLICATE_TENANT"
  | "DOUBLE_KAVLING"
  | "FORMAT_MISMATCH";

export type ValidationStatus = "PENDING" | "APPROVED" | "REJECTED";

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

export interface LocationDTO {
  id: string;
  sier_kavling_code: string;
  zone_block: string;
  area_sqm: number;
  occupancy_status: OccupancyStatus;
  tenant_id: string | null;
  created_at: string;
  updated_at: string;
  tenant?: Pick<
    TenantDTO,
    "id" | "sier_tenant_code" | "legal_name" | "status"
  > | null;
}

export interface UtilityRecordDTO {
  id: string;
  tenant_id: string;
  location_id: string;
  utility_type: UtilityType;
  meter_number: string;
  monthly_usage: number;
  billing_period: string;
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
}

export interface UpdateLocationRequest {
  zone_block?: string;
  area_sqm?: number;
  occupancy_status?: OccupancyStatus;
  tenant_id?: string | null;
  local_code_aset?: string | null;
}

export interface SubmitValidationRequest {
  source_division?: Role;
  payload_json: Record<string, unknown>;
}

export interface ReviewValidationRequest {
  status: "APPROVED" | "REJECTED";
  note?: string;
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
