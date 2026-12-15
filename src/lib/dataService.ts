import type {
  ActivateAccountRequest,
  ActivatedAccountDTO,
  ActivationTokenInfoDTO,
  ApiResponse,
  AuditLogDTO,
  BulkApproveValidationRequest,
  BulkApproveValidationResponseDTO,
  CreateLocationRequest,
  CreateTenantRequest,
  CreatedUserWithActivationDTO,
  CreateUserRequest,
  CreateValidationRuleRequest,
  LocationDTO,
  OccupancyStatus,
  ReviewValidationRequest,
  TenantDTO,
  UpdateLocationRequest,
  UpdateValidationRuleRequest,
  UserDTO,
  UtilityRecordDTO,
  UtilityType,
  ValidationGateDTO,
  ValidationRuleDTO,
} from "@/types/api";
import type {
  GatewayPreviewResponse,
  ValidatedStagingRow,
} from "@/types/frontend";

async function apiFetch<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    cache: "no-store",
    ...options,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(options?.headers ?? {}),
    },
  });

  const contentType = res.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) {
    throw new Error(`Server mengembalikan respons tidak valid (HTTP ${res.status}).`);
  }

  const json = (await res.json()) as ApiResponse<T>;
  if (!res.ok || !json.success || json.data === null) {
    throw new Error(
      json.error?.message || `Permintaan gagal dengan status HTTP ${res.status}.`
    );
  }

  return json.data;
}

// --- Tenants ---

export function getTenants(): Promise<TenantDTO[]> {
  return apiFetch<TenantDTO[]>("/api/tenants");
}

export function createTenant(
  input: CreateTenantRequest & { local_code_bisnis?: string }
): Promise<TenantDTO> {
  return apiFetch<TenantDTO>("/api/tenants", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateTenant(
  id: string,
  input: Partial<CreateTenantRequest> & {
    add_location_ids?: string[];
    remove_location_ids?: string[];
  }
): Promise<TenantDTO> {
  return apiFetch<TenantDTO>(`/api/tenants/${id}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

// --- Locations ---

export function getLocations(): Promise<LocationDTO[]> {
  return apiFetch<LocationDTO[]>("/api/locations");
}

export function createLocation(
  input: CreateLocationRequest | {
    sier_kavling_code: string;
    zone_block: string;
    area_sqm: number;
    occupancy_status: OccupancyStatus;
    tenant_id?: string | null;
    tenant_ids?: string[];
    local_code_aset?: string | null;
  }
): Promise<LocationDTO> {
  return apiFetch<LocationDTO>("/api/locations", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateLocation(
  id: string,
  input: UpdateLocationRequest
): Promise<LocationDTO> {
  return apiFetch<LocationDTO>(`/api/locations/${id}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

// --- Utilities ---

export function getUtilities(): Promise<UtilityRecordDTO[]> {
  return apiFetch<UtilityRecordDTO[]>("/api/utilities");
}

export function createUtility(input: {
  tenant_id: string;
  location_id: string;
  utility_type: UtilityType;
  meter_number: string;
  monthly_usage: number;
  billing_period: string;
  local_code_utilitas?: string | null;
}): Promise<UtilityRecordDTO> {
  return apiFetch<UtilityRecordDTO>("/api/utilities", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateUtility(
  id: string,
  input: {
    utility_type?: UtilityType;
    meter_number?: string;
    monthly_usage?: number;
    billing_period?: string;
    is_active?: boolean;
    local_code_utilitas?: string | null;
  }
): Promise<UtilityRecordDTO> {
  return apiFetch<UtilityRecordDTO>(`/api/utilities/${id}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

// --- Validations ---

export function getValidations(): Promise<ValidationGateDTO[]> {
  return apiFetch<ValidationGateDTO[]>("/api/validations");
}

export function commitValidatedRows(
  rows: ValidatedStagingRow[]
): Promise<{ committedCount: number; skippedConflicts: number }> {
  return apiFetch<{ committedCount: number; skippedConflicts: number }>(
    "/api/validations",
    {
      method: "POST",
      body: JSON.stringify({ rows }),
    }
  );
}

export function reviewValidation(
  id: string,
  input: ReviewValidationRequest
): Promise<ValidationGateDTO> {
  return apiFetch<ValidationGateDTO>(`/api/validations/${id}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export function bulkApproveValidations(
  input: BulkApproveValidationRequest
): Promise<BulkApproveValidationResponseDTO> {
  return apiFetch<BulkApproveValidationResponseDTO>(
    "/api/validations/bulk-approve",
    {
      method: "POST",
      body: JSON.stringify(input),
    }
  );
}

// --- Audit Logs ---

export function getAuditLogs(): Promise<AuditLogDTO[]> {
  return apiFetch<AuditLogDTO[]>("/api/audit-logs");
}

// --- Users & PIC Handover (IT_ADMIN) ---

export function getUsers(): Promise<UserDTO[]> {
  return apiFetch<UserDTO[]>("/api/users");
}

export function createUser(
  input: CreateUserRequest
): Promise<CreatedUserWithActivationDTO> {
  return apiFetch<CreatedUserWithActivationDTO>("/api/users", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function handoverPic(
  oldUserId: string,
  replacement: { email: string; full_name: string; password?: string }
): Promise<CreatedUserWithActivationDTO> {
  return apiFetch<CreatedUserWithActivationDTO>(`/api/users/${oldUserId}`, {
    method: "PATCH",
    body: JSON.stringify({ action: "handover", ...replacement }),
  });
}

export function verifyActivationToken(
  token: string
): Promise<ActivationTokenInfoDTO> {
  return apiFetch<ActivationTokenInfoDTO>(
    `/api/auth/activate?token=${encodeURIComponent(token)}`
  );
}

export function activatePicAccount(
  input: ActivateAccountRequest
): Promise<ActivatedAccountDTO> {
  return apiFetch<ActivatedAccountDTO>("/api/auth/activate", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function toggleUserActive(userId: string): Promise<UserDTO> {
  return apiFetch<UserDTO>(`/api/users/${userId}`, {
    method: "PATCH",
    body: JSON.stringify({ action: "toggle_active" }),
  });
}

// --- Validation Rules (Kamus Data) ---

export function getValidationRules(): Promise<ValidationRuleDTO[]> {
  return apiFetch<ValidationRuleDTO[]>("/api/validation-rules");
}

export function createValidationRule(
  input: CreateValidationRuleRequest
): Promise<ValidationRuleDTO> {
  return apiFetch<ValidationRuleDTO>("/api/validation-rules", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateValidationRule(
  id: string,
  input: UpdateValidationRuleRequest
): Promise<ValidationRuleDTO> {
  return apiFetch<ValidationRuleDTO>(`/api/validation-rules/${id}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

// --- REST API Gateway v1 Live Tester ---

export async function testGatewayEndpoint(
  endpointUrl: string,
  apiKey: string
): Promise<GatewayPreviewResponse> {
  const started = performance.now();
  try {
    const res = await fetch(endpointUrl, {
      method: "GET",
      headers: {
        "x-api-key": apiKey,
      },
    });
    const latencyMs = Math.round(performance.now() - started);
    const payload = (await res.json().catch(() => ({
      status: "error",
      message: "Respons bukan JSON.",
    }))) as Record<string, unknown>;

    return {
      statusCode: res.status,
      latencyMs,
      endpointUrl,
      payload,
    };
  } catch (err) {
    return {
      statusCode: 500,
      latencyMs: Math.round(performance.now() - started),
      endpointUrl,
      payload: {
        status: "error",
        message:
          err instanceof Error
            ? err.message
            : "Gagal menghubungi REST API Gateway.",
      },
    };
  }
}
