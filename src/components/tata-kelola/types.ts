/**
 * src/components/tata-kelola/types.ts
 *
 * Kontrak tipe, peta endpoint, helper fetch aman, metadata tampilan (role & status),
 * aturan Kamus Data default, dan data contoh REST API Gateway untuk modul
 * Tata Kelola Teknis (Divisi IT / IT_ADMIN) — SIER-OneData.
 *
 * File ini sengaja TIDAK berisi JSX sehingga aman diimpor dari Client Component
 * mana pun di folder `src/components/tata-kelola/`.
 */

/* ========================================================================== */
/* 1. AMPLOP RESPONS API (mengikuti kontrak proyek)                           */
/* ========================================================================== */

export interface ApiMeta {
  total?: number;
  page?: number;
  limit?: number;
}

export type ApiError =
  | { code?: string; message: string; details?: unknown }
  | string
  | null;

export interface ApiResponse<T> {
  success: boolean;
  data: T | null;
  meta?: ApiMeta;
  error: ApiError;
}

/* ========================================================================== */
/* 2. PETA ENDPOINT (ubah di sini jika path backend berubah)                  */
/* ========================================================================== */

export const API_ENDPOINTS = {
  authMe: '/api/auth/me',
  users: '/api/users',
  userById: (id: string) => `/api/users/${id}`,
  v1Tenants: '/api/v1/tenants',
  v1Locations: '/api/v1/locations',
  v1LocationByCode: (kode: string) => `/api/v1/locations/${encodeURIComponent(kode)}`,
  v1Mapping: '/api/v1/mapping',
  v1MappingByCode: (kode: string) => `/api/v1/mapping/${encodeURIComponent(kode)}`,
  v1Utilities: '/api/v1/utilities',
} as const;

/* ========================================================================== */
/* 3. ROLE & USER (kontrak tabel `users`)                                     */
/* ========================================================================== */

export const USER_ROLES = ['IT_ADMIN', 'BISNIS', 'ASET', 'UTILITAS', 'SEKRETARIAT'] as const;

export type UserRole = (typeof USER_ROLES)[number];

export function isUserRole(value: unknown): value is UserRole {
  return typeof value === 'string' && (USER_ROLES as readonly string[]).includes(value);
}

/** Kolom resmi tabel `users` yang boleh dikirim ke frontend (tanpa password_hash). */
export interface User {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  is_active: boolean;
  set_password_token?: string | null;
  created_at?: string;
}

/** Profil user aktif dari GET /api/auth/me. */
export interface CurrentUser {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  is_active?: boolean;
}

/** Payload inti yang aman untuk POST /api/users. */
export interface CreateUserPayload {
  full_name: string;
  email: string;
  role: UserRole;
}

/** Payload untuk PATCH /api/users/[id]. */
export interface UpdateUserStatusPayload {
  is_active: boolean;
}

export interface RoleMeta {
  /** Label singkat untuk badge tabel, mis. "Divisi Aset". */
  label: string;
  /** Label lengkap untuk dropdown Role Divisi (RBAC). */
  optionLabel: string;
  /** Keterangan hak akses. */
  accessLabel: string;
  /** Kelas Tailwind badge (warna berbeda tiap role). */
  badgeClass: string;
  /** Kelas Tailwind titik indikator role. */
  dotClass: string;
}

export const ROLE_META: Record<UserRole, RoleMeta> = {
  BISNIS: {
    label: 'Divisi Bisnis',
    optionLabel: 'BISNIS — Divisi Bisnis (Editor Master Tenant)',
    accessLabel: 'Editor Master Tenant',
    badgeClass: 'bg-blue-50 text-blue-800 ring-blue-200',
    dotClass: 'bg-blue-600',
  },
  ASET: {
    label: 'Divisi Aset',
    optionLabel: 'ASET — Divisi Aset (Editor Master Lokasi/Kavling)',
    accessLabel: 'Editor Master Lokasi/Kavling',
    badgeClass: 'bg-sky-50 text-sky-800 ring-sky-200',
    dotClass: 'bg-sky-500',
  },
  UTILITAS: {
    label: 'Divisi Utilitas',
    optionLabel: 'UTILITAS — Divisi Utilitas (Editor Master Utilitas)',
    accessLabel: 'Editor Master Utilitas',
    badgeClass: 'bg-teal-50 text-teal-800 ring-teal-200',
    dotClass: 'bg-teal-500',
  },
  SEKRETARIAT: {
    label: 'Sekretariat',
    optionLabel: 'SEKRETARIAT — Sekretariat Perusahaan (Read-Only + Export)',
    accessLabel: 'Read-Only + Export',
    badgeClass: 'bg-violet-50 text-violet-800 ring-violet-200',
    dotClass: 'bg-violet-500',
  },
  IT_ADMIN: {
    label: 'Divisi IT',
    optionLabel: 'IT_ADMIN — Divisi IT (Super Admin Tata Kelola)',
    accessLabel: 'Super Admin Tata Kelola',
    badgeClass: 'bg-indigo-50 text-indigo-800 ring-indigo-200',
    dotClass: 'bg-indigo-600',
  },
};

/** Urutan opsi pada dropdown Role Divisi (RBAC). */
export const ROLE_SELECT_ORDER: readonly UserRole[] = [
  'BISNIS',
  'ASET',
  'UTILITAS',
  'SEKRETARIAT',
  'IT_ADMIN',
];

/* ========================================================================== */
/* 4. STATUS AKUN (diturunkan dari is_active + set_password_token)            */
/* ========================================================================== */

export type AccountStatus = 'AKTIF' | 'MENUNGGU_AKTIVASI' | 'NONAKTIF';

export function getAccountStatus(
  user: Pick<User, 'is_active' | 'set_password_token'>,
): AccountStatus {
  if (user.is_active) return 'AKTIF';
  if (user.set_password_token) return 'MENUNGGU_AKTIVASI';
  return 'NONAKTIF';
}

export interface AccountStatusMeta {
  label: string;
  filterLabel: string;
  badgeClass: string;
  dotClass: string;
}

export const ACCOUNT_STATUS_META: Record<AccountStatus, AccountStatusMeta> = {
  AKTIF: {
    label: 'Aktif',
    filterLabel: 'Aktif',
    badgeClass: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    dotClass: 'bg-emerald-500',
  },
  MENUNGGU_AKTIVASI: {
    label: 'Menunggu Aktivasi',
    filterLabel: 'Menunggu Aktivasi',
    badgeClass: 'bg-amber-50 text-amber-800 ring-amber-200',
    dotClass: 'bg-amber-500',
  },
  NONAKTIF: {
    label: 'Nonaktif (Mutasi)',
    filterLabel: 'Nonaktif / Mutasi',
    badgeClass: 'bg-slate-100 text-slate-600 ring-slate-200',
    dotClass: 'bg-slate-400',
  },
};

/* ========================================================================== */
/* 5. HELPER UMUM                                                             */
/* ========================================================================== */

/** Gabungkan kelas Tailwind secara kondisional. */
export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ');
}

/** Username korporat ditampilkan dari teks sebelum '@' pada email. */
export function deriveUsername(email: string): string {
  const trimmed = email.trim().toLowerCase();
  const at = trimmed.indexOf('@');
  return at === -1 ? trimmed : trimmed.slice(0, at);
}

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Format SIER ID yang disarankan, mis. SIER-2026-089. */
export const SIER_ID_PATTERN = /^SIER-\d{4}-\d{3,4}$/;

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

/** Format tanggal-waktu Indonesia (WIB). */
export function formatDateTimeId(iso?: string | null): string {
  if (!iso) return '-';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '-';
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Jakarta',
  }).format(date);
}

/** URL aktivasi sekali pakai untuk PIC. */
export function buildActivationUrl(token: string, origin?: string): string {
  const base =
    origin ?? (typeof window !== 'undefined' ? window.location.origin : '');
  return `${base}/aktivasi?token=${encodeURIComponent(token)}`;
}

/** Salin teks ke clipboard dengan fallback untuk konteks non-HTTPS. */
export async function copyToClipboard(text: string): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // lanjut ke fallback
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-1000px';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

/** Buat ID lokal unik (untuk aturan Kamus Data baru di state klien). */
export function createLocalId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/* ========================================================================== */
/* 6. NORMALISASI DATA DARI API (toleran terhadap variasi bentuk)             */
/* ========================================================================== */

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function pickString(record: Record<string, unknown>, ...keys: string[]): string | undefined {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string' && value.length > 0) return value;
    if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  }
  return undefined;
}

function pickBoolean(record: Record<string, unknown>, ...keys: string[]): boolean | undefined {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'boolean') return value;
  }
  return undefined;
}

/** Ubah satu objek mentah dari API menjadi `User` yang valid, atau null. */
export function normalizeUser(raw: unknown): User | null {
  if (!isRecord(raw)) return null;
  const id = pickString(raw, 'id');
  const email = pickString(raw, 'email');
  const role = raw.role;
  if (!id || !email || !isUserRole(role)) return null;
  return {
    id,
    email,
    full_name: pickString(raw, 'full_name', 'fullName', 'name') ?? deriveUsername(email),
    role,
    is_active: pickBoolean(raw, 'is_active', 'isActive') ?? false,
    set_password_token: pickString(raw, 'set_password_token', 'setPasswordToken') ?? null,
    created_at: pickString(raw, 'created_at', 'createdAt'),
  };
}

/** Terima array langsung, atau objek { users | items | rows: [] }. */
export function normalizeUserList(data: unknown): User[] {
  let list: unknown[] = [];
  if (Array.isArray(data)) {
    list = data;
  } else if (isRecord(data)) {
    const candidate = data.users ?? data.items ?? data.rows ?? data.data;
    if (Array.isArray(candidate)) list = candidate;
  }
  return list
    .map((item) => normalizeUser(item))
    .filter((user): user is User => user !== null);
}

/** Terima user langsung, atau objek { user: {...} } dari /api/auth/me. */
export function normalizeCurrentUser(data: unknown): CurrentUser | null {
  const source = isRecord(data) && isRecord(data.user) ? data.user : data;
  const user = normalizeUser(source);
  if (!user) return null;
  return {
    id: user.id,
    email: user.email,
    full_name: user.full_name,
    role: user.role,
    is_active: user.is_active,
  };
}

/* ========================================================================== */
/* 7. HELPER FETCH AMAN — ENDPOINT INTERNAL (cookie sier_session)             */
/* ========================================================================== */

export interface ApiResult<T> {
  ok: boolean;
  status: number;
  data: T | null;
  meta: ApiMeta | null;
  errorMessage: string | null;
  errorCode: string | null;
}

export function extractErrorMessage(error: ApiError | undefined, fallback: string): string {
  if (!error) return fallback;
  if (typeof error === 'string') return error || fallback;
  return error.message || fallback;
}

function extractErrorCode(error: ApiError | undefined): string | null {
  if (!error || typeof error === 'string') return null;
  return error.code ?? null;
}

function isApiEnvelope(value: unknown): value is ApiResponse<unknown> {
  return isRecord(value) && typeof value.success === 'boolean' && 'data' in value;
}

async function readBodySafe(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return { raw_text: text.slice(0, 4000) };
  }
}

function defaultErrorForStatus(status: number): string {
  if (status === 401) return 'Sesi Anda berakhir. Silakan masuk kembali ke portal.';
  if (status === 403) return 'Akun Anda tidak memiliki izin untuk tindakan ini.';
  if (status === 404) return 'Data atau endpoint tidak ditemukan.';
  if (status === 409) return 'Data bentrok dengan data yang sudah ada (mis. email sudah terdaftar).';
  if (status === 422 || status === 400) return 'Data yang dikirim tidak valid.';
  if (status >= 500) return 'Server sedang bermasalah. Coba lagi beberapa saat lagi.';
  return `Permintaan gagal (HTTP ${status}).`;
}

/**
 * Request ke endpoint internal (/api/auth/me, /api/users, ...).
 * Selalu memakai credentials: 'include' agar cookie JWT `sier_session` terkirim.
 * Tidak pernah melempar error — selalu mengembalikan ApiResult.
 */
export async function apiRequest<T>(url: string, init: RequestInit = {}): Promise<ApiResult<T>> {
  const headers = new Headers(init.headers);
  if (!headers.has('Accept')) headers.set('Accept', 'application/json');
  if (init.body !== undefined && init.body !== null && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  try {
    const response = await fetch(url, {
      ...init,
      headers,
      credentials: 'include',
      cache: 'no-store',
    });
    const body = await readBodySafe(response);

    if (isApiEnvelope(body)) {
      const ok = response.ok && body.success;
      return {
        ok,
        status: response.status,
        data: (body.data as T | null) ?? null,
        meta: body.meta ?? null,
        errorMessage: ok ? null : extractErrorMessage(body.error, defaultErrorForStatus(response.status)),
        errorCode: ok ? null : extractErrorCode(body.error),
      };
    }

    return {
      ok: response.ok,
      status: response.status,
      data: response.ok ? ((body as T | null) ?? null) : null,
      meta: null,
      errorMessage: response.ok ? null : defaultErrorForStatus(response.status),
      errorCode: null,
    };
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      return { ok: false, status: 0, data: null, meta: null, errorMessage: 'Permintaan dibatalkan.', errorCode: 'ABORTED' };
    }
    return {
      ok: false,
      status: 0,
      data: null,
      meta: null,
      errorMessage: 'Tidak dapat terhubung ke server. Periksa koneksi jaringan Anda.',
      errorCode: 'NETWORK_ERROR',
    };
  }
}

export function apiGet<T>(url: string, signal?: AbortSignal): Promise<ApiResult<T>> {
  return apiRequest<T>(url, { method: 'GET', signal });
}

export function apiPost<T>(url: string, body: unknown): Promise<ApiResult<T>> {
  return apiRequest<T>(url, { method: 'POST', body: JSON.stringify(body) });
}

export function apiPatch<T>(url: string, body: unknown): Promise<ApiResult<T>> {
  return apiRequest<T>(url, { method: 'PATCH', body: JSON.stringify(body) });
}

/* ========================================================================== */
/* 8. HELPER FETCH — ENDPOINT EKSTERNAL /api/v1/* (header x-api-key)          */
/* ========================================================================== */

const HTTP_STATUS_TEXT: Record<number, string> = {
  200: 'OK',
  201: 'Created',
  204: 'No Content',
  400: 'Bad Request',
  401: 'Unauthorized',
  403: 'Forbidden',
  404: 'Not Found',
  405: 'Method Not Allowed',
  409: 'Conflict',
  422: 'Unprocessable Entity',
  429: 'Too Many Requests',
  500: 'Internal Server Error',
  502: 'Bad Gateway',
  503: 'Service Unavailable',
  504: 'Gateway Timeout',
};

export function getHttpStatusText(status: number): string {
  if (status === 0) return 'Network Error';
  return HTTP_STATUS_TEXT[status] ?? 'Unknown Status';
}

export type HttpStatusTone = 'success' | 'warning' | 'error' | 'neutral';

export function getHttpStatusTone(status: number): HttpStatusTone {
  if (status >= 200 && status < 300) return 'success';
  if (status >= 300 && status < 400) return 'warning';
  if (status >= 400 || status === 0) return 'error';
  return 'neutral';
}

export interface GatewayCallResult {
  url: string;
  status: number;
  statusText: string;
  ok: boolean;
  latencyMs: number;
  body: unknown;
  contentType: string | null;
  networkError: string | null;
}

/**
 * Request GET read-only ke REST API Gateway dengan header `x-api-key`.
 * Respons server (termasuk 401 Unauthorized) dikembalikan apa adanya.
 */
export async function callGatewayEndpoint(
  path: string,
  apiKey: string,
  signal?: AbortSignal,
): Promise<GatewayCallResult> {
  const url =
    typeof window !== 'undefined' ? new URL(path, window.location.origin).toString() : path;
  const headers = new Headers({ Accept: 'application/json' });
  headers.set('x-api-key', apiKey.trim());

  const started = typeof performance !== 'undefined' ? performance.now() : Date.now();
  try {
    const response = await fetch(url, {
      method: 'GET',
      headers,
      cache: 'no-store',
      credentials: 'omit',
      signal,
    });
    const body = await readBodySafe(response);
    const ended = typeof performance !== 'undefined' ? performance.now() : Date.now();
    return {
      url,
      status: response.status,
      statusText: response.statusText || getHttpStatusText(response.status),
      ok: response.ok,
      latencyMs: Math.max(0, Math.round(ended - started)),
      body,
      contentType: response.headers.get('content-type'),
      networkError: null,
    };
  } catch (error) {
    const ended = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const aborted = error instanceof DOMException && error.name === 'AbortError';
    const message = aborted
      ? 'Permintaan dibatalkan.'
      : 'Tidak dapat menghubungi REST API Gateway. Periksa koneksi atau URL endpoint.';
    return {
      url,
      status: 0,
      statusText: getHttpStatusText(0),
      ok: false,
      latencyMs: Math.max(0, Math.round(ended - started)),
      body: { success: false, data: null, error: { code: aborted ? 'ABORTED' : 'NETWORK_ERROR', message } },
      contentType: null,
      networkError: message,
    };
  }
}

/* ========================================================================== */
/* 9. ATURAN KAMUS DATA (Validation Rules)                                    */
/* ========================================================================== */

export type ValidationKind =
  | 'REGEX_REFERENCE'
  | 'PREFIX_FORMAT'
  | 'UNIQUE_FUZZY'
  | 'BLOCK_SENSITIVE';

export const VALIDATION_KIND_OPTIONS: ReadonlyArray<{ value: ValidationKind; label: string }> = [
  { value: 'REGEX_REFERENCE', label: 'Pola Regex & Daftar Referensi Baku' },
  { value: 'PREFIX_FORMAT', label: 'Wajib Awalan / Format Teks' },
  { value: 'UNIQUE_FUZZY', label: 'Unique Constraint & Fuzzy Matching' },
  { value: 'BLOCK_SENSITIVE', label: 'Blokir Kolom Sensitif' },
];

export const RULE_TARGET_OPTIONS = [
  'master_lokasi.kode_kavling',
  'master_tenant.nama_tenant',
  'master_tenant.nib_npwp',
  'master_utilitas.meter_number',
  'Sistem Global',
] as const;

export type RuleTarget = (typeof RULE_TARGET_OPTIONS)[number];

export type RuleViolationAction = 'HOLD_AND_NOTIFY' | 'AUTO_REJECT';

export const RULE_ACTION_OPTIONS: ReadonlyArray<{
  value: RuleViolationAction;
  label: string;
  shortLabel: string;
}> = [
  {
    value: 'HOLD_AND_NOTIFY',
    label: 'Tahan di Validation Gate & Kirim Notifikasi Konflik ke PIC',
    shortLabel: 'Tahan & notifikasi PIC',
  },
  {
    value: 'AUTO_REJECT',
    label: 'Tolak Impor Secara Otomatis & Kembalikan Berkas ke PIC',
    shortLabel: 'Tolak impor otomatis',
  },
];

export interface ValidationRule {
  id: string;
  name: string;
  target: RuleTarget;
  kind: ValidationKind;
  /** Teks parameter yang ditampilkan di kolom "Parameter Validasi". */
  parameter: string;
  action: RuleViolationAction;
  guidance: string;
  enabled: boolean;
  /** Aturan terkunci tidak dapat dimatikan (mis. Isolasi Data Rahasia). */
  locked: boolean;
  /** Ditambahkan oleh admin lewat modal (bukan aturan bawaan). */
  isCustom: boolean;
  createdBy: string | null;
  createdAt: string | null;
}

export const DEFAULT_VALIDATION_RULES: readonly ValidationRule[] = [
  {
    id: 'rule-prefix-badan-usaha',
    name: 'Awalan Badan Usaha',
    target: 'master_tenant.nama_tenant',
    kind: 'PREFIX_FORMAT',
    parameter: "Wajib diawali 'PT ', tolak imbuhan bebas ('Cabang')",
    action: 'HOLD_AND_NOTIFY',
    guidance: "Nama badan usaha wajib diawali 'PT ' dan tanpa imbuhan seperti 'Cabang'.",
    enabled: true,
    locked: false,
    isCustom: false,
    createdBy: null,
    createdAt: null,
  },
  {
    id: 'rule-format-kode-kavling',
    name: 'Format Kode Kavling',
    target: 'master_lokasi.kode_kavling',
    kind: 'REGEX_REFERENCE',
    parameter: 'Regex: ^K-(0[1-9]|[1-9][0-9])$ (K-01 s.d. K-99)',
    action: 'HOLD_AND_NOTIFY',
    guidance: 'Kode kavling baku berformat K- diikuti dua digit nomor urut K-01 s.d. K-99.',
    enabled: true,
    locked: false,
    isCustom: false,
    createdBy: null,
    createdAt: null,
  },
  {
    id: 'rule-duplikasi-nib-npwp',
    name: 'Deteksi Duplikasi NIB/NPWP',
    target: 'master_tenant.nib_npwp',
    kind: 'UNIQUE_FUZZY',
    parameter: 'Strict Unique Constraint + Fuzzy Name Check > 85%',
    action: 'HOLD_AND_NOTIFY',
    guidance: 'Satu NIB/NPWP hanya boleh terikat ke satu ID Induk Tunggal.',
    enabled: true,
    locked: false,
    isCustom: false,
    createdBy: null,
    createdAt: null,
  },
  {
    id: 'rule-isolasi-data-rahasia',
    name: 'Isolasi Data Rahasia',
    target: 'Sistem Global',
    kind: 'BLOCK_SENSITIVE',
    parameter: 'Blokir kolom Keuangan & SDM dari skema impor & API',
    action: 'AUTO_REJECT',
    guidance: 'Kolom Keuangan & SDM otomatis diabaikan dan tidak pernah diekspos lewat API.',
    enabled: true,
    locked: true,
    isCustom: false,
    createdBy: null,
    createdAt: null,
  },
];

/* ========================================================================== */
/* 10. REST API GATEWAY — DEFINISI ENDPOINT & DATA CONTOH OFFLINE             */
/* ========================================================================== */

export type GatewayEndpointId = 'tenants' | 'locations' | 'mapping' | 'utilities';

export interface GatewayEndpointDef {
  id: GatewayEndpointId;
  method: 'GET';
  /** Path templat untuk daftar endpoint di Tab 1. */
  templatePath: string;
  description: string;
  /** Label parameter yang dapat diubah (null = tanpa parameter). */
  paramLabel: string | null;
  /** Parameter untuk pratinjau JSON di Tab 1. */
  previewParam: string | null;
  /** Parameter default untuk simulator di Tab 3. */
  defaultParam: string | null;
  buildPath: (param: string) => string;
}

export const GATEWAY_ENDPOINTS: Record<GatewayEndpointId, GatewayEndpointDef> = {
  tenants: {
    id: 'tenants',
    method: 'GET',
    templatePath: API_ENDPOINTS.v1Tenants,
    description: 'Daftar seluruh entitas induk terstandar aktif.',
    paramLabel: null,
    previewParam: null,
    defaultParam: null,
    buildPath: () => API_ENDPOINTS.v1Tenants,
  },
  locations: {
    id: 'locations',
    method: 'GET',
    templatePath: `${API_ENDPOINTS.v1Locations}/{kode_kavling}`,
    description: 'Tarik profil tenant & mapping kode lokal berdasarkan kode kavling baku.',
    paramLabel: 'Kode kavling',
    previewParam: 'K-02',
    defaultParam: 'K-02',
    buildPath: (param) => API_ENDPOINTS.v1LocationByCode(param.trim() || 'K-02'),
  },
  mapping: {
    id: 'mapping',
    method: 'GET',
    templatePath: `${API_ENDPOINTS.v1Mapping}/{kode_lokal}`,
    description: 'Terjemahkan kode lokal divisi (T-xx, AST-xx, UT-xx) ke ID Induk Tunggal.',
    paramLabel: 'Kode lokal',
    previewParam: 'AST-01',
    defaultParam: 'AST-04',
    buildPath: (param) => API_ENDPOINTS.v1MappingByCode(param.trim() || 'AST-04'),
  },
  utilities: {
    id: 'utilities',
    method: 'GET',
    templatePath: `${API_ENDPOINTS.v1Utilities}?kavling=K-01`,
    description: 'Status layanan air, listrik, dan IPAL per kavling.',
    paramLabel: 'Query kavling',
    previewParam: 'K-01',
    defaultParam: 'K-01',
    buildPath: (param) =>
      `${API_ENDPOINTS.v1Utilities}?kavling=${encodeURIComponent(param.trim() || 'K-01')}`,
  },
};

/** Urutan daftar endpoint pada Tab 1 (Aturan Kamus Data). */
export const GATEWAY_ORDER_TAB_KAMUS: readonly GatewayEndpointId[] = [
  'tenants',
  'locations',
  'mapping',
  'utilities',
];

/** Urutan kartu endpoint pada Tab 3 (REST API Gateway). */
export const GATEWAY_ORDER_TAB_TESTER: readonly GatewayEndpointId[] = [
  'locations',
  'tenants',
  'mapping',
  'utilities',
];

export interface SampleLocationRef {
  id: string;
  kavlingCode: string;
  zone: string;
  areaSqm: number;
  occupancyStatus: 'OCCUPIED' | 'VACANT' | 'RESERVED';
}

export interface SampleOccupancyItem {
  id: string;
  locationId: string;
  tenantId: string;
  contractNumber: string;
  occupancyRole: 'PRIMARY' | 'CO_TENANT' | 'EXPANSION';
  status: 'ACTIVE' | 'ENDED';
}

export interface SampleUtilityItem {
  tenantId: string;
  locationId: string;
  utilityType: 'WATER' | 'ELECTRICITY' | 'IPAL';
  meterNumber: string;
  monthlyUsage: number;
  billingPeriod: string;
}

export interface SampleTenant {
  id: string;
  id_tenant: string;
  nama_tenant: string;
  nib_npwp: string;
  sektor_industri: string;
  status_tenant: 'Aktif' | 'Non-Aktif';
  mapping_kode_lokal: { bisnis: string; aset: string; utilitas: string };
  alias_lokal: { bisnis: string; aset: string; utilitas: string };
}

const SAMPLE_UPDATED_AT = '2026-11-20T09:15:00.000Z';

export const SAMPLE_LOCATIONS: readonly SampleLocationRef[] = [
  { id: 'loc-sier-k01', kavlingCode: 'K-01', zone: 'Rungkut Blok A', areaSqm: 4500, occupancyStatus: 'OCCUPIED' },
  { id: 'loc-sier-k02', kavlingCode: 'K-02', zone: 'Rungkut Blok A', areaSqm: 6400, occupancyStatus: 'OCCUPIED' },
  { id: 'loc-sier-k03', kavlingCode: 'K-03', zone: 'Rungkut Blok B', areaSqm: 3600, occupancyStatus: 'OCCUPIED' },
  { id: 'loc-sier-k04', kavlingCode: 'K-04', zone: 'Berbek Blok C', areaSqm: 5800, occupancyStatus: 'OCCUPIED' },
  { id: 'loc-sier-k05', kavlingCode: 'K-05', zone: 'Berbek Blok C', areaSqm: 5200, occupancyStatus: 'OCCUPIED' },
  { id: 'loc-sier-k06', kavlingCode: 'K-06', zone: 'Rungkut Blok B', areaSqm: 4000, occupancyStatus: 'VACANT' },
  { id: 'loc-sier-k07', kavlingCode: 'K-07', zone: 'Berbek Blok C', areaSqm: 4800, occupancyStatus: 'VACANT' },
  { id: 'loc-sier-k08', kavlingCode: 'K-08', zone: 'PIER Blok D', areaSqm: 6000, occupancyStatus: 'VACANT' },
  { id: 'loc-sier-k09', kavlingCode: 'K-09', zone: 'PIER Blok D', areaSqm: 7500, occupancyStatus: 'VACANT' },
];

/** Data contoh offline sinkron dengan kontrak Many-to-Many live REST API Gateway (tanpa kolom Keuangan & SDM). */
export const SAMPLE_TENANTS: readonly SampleTenant[] = [
  {
    id: 'tnt-sier-001',
    id_tenant: 'SIER-TNT-001',
    nama_tenant: 'PT Nusantara Pangan Sejahtera',
    nib_npwp: '01.234.567.8-609.000',
    sektor_industri: 'Makanan & Minuman',
    status_tenant: 'Aktif',
    mapping_kode_lokal: { bisnis: 'T-01', aset: 'AST-01', utilitas: 'UT-01' },
    alias_lokal: {
      bisnis: 'PT Nusantara Pangan Sejahtera',
      aset: 'NUSANTARA PANGAN SEJAHTERA PT',
      utilitas: 'Nusantara Pangan Rungkut',
    },
  },
  {
    id: 'tnt-sier-002',
    id_tenant: 'SIER-TNT-002',
    nama_tenant: 'PT Dingin Logistik Nusantara',
    nib_npwp: '02.345.678.9-614.000',
    sektor_industri: 'Logistik Rantai Dingin',
    status_tenant: 'Aktif',
    mapping_kode_lokal: { bisnis: 'T-02', aset: 'AST-02', utilitas: 'UT-02' },
    alias_lokal: {
      bisnis: 'PT Dingin Logistik Nusantara',
      aset: 'DINGIN LOGISTIK NUSANTARA',
      utilitas: 'Dingin Logistik Cold Storage',
    },
  },
  {
    id: 'tnt-sier-003',
    id_tenant: 'SIER-TNT-003',
    nama_tenant: 'PT Karya Logam Presisi',
    nib_npwp: '03.456.789.0-609.000',
    sektor_industri: 'Manufaktur Logam',
    status_tenant: 'Aktif',
    mapping_kode_lokal: { bisnis: 'T-03', aset: 'AST-03', utilitas: 'UT-03' },
    alias_lokal: {
      bisnis: 'PT Karya Logam Presisi',
      aset: 'KARYA LOGAM PRESISI PT',
      utilitas: 'Karya Logam Berbek',
    },
  },
  {
    id: 'tnt-sier-004',
    id_tenant: 'SIER-TNT-004',
    nama_tenant: 'PT Surya Kemasan Plastindo',
    nib_npwp: '04.567.890.1-609.000',
    sektor_industri: 'Kemasan Plastik Industri',
    status_tenant: 'Aktif',
    mapping_kode_lokal: { bisnis: 'T-04', aset: 'AST-04', utilitas: 'UT-04' },
    alias_lokal: {
      bisnis: 'PT Surya Kemasan Plastindo',
      aset: 'SURYA KEMASAN PLASTINDO',
      utilitas: 'Surya Kemasan Blok A',
    },
  },
  {
    id: 'tnt-sier-005',
    id_tenant: 'SIER-TNT-005',
    nama_tenant: 'PT Farma Medika Jatim',
    nib_npwp: '05.678.901.2-618.000',
    sektor_industri: 'Farmasi & Alat Kesehatan',
    status_tenant: 'Aktif',
    mapping_kode_lokal: { bisnis: 'T-05', aset: 'AST-05', utilitas: 'UT-05' },
    alias_lokal: {
      bisnis: 'PT Farma Medika Jatim',
      aset: 'FARMA MEDIKA JATIM PT',
      utilitas: 'Farma Medika Industri',
    },
  },
  {
    id: 'tnt-sier-006',
    id_tenant: 'SIER-TNT-006',
    nama_tenant: 'PT Prima Komponen Otomotif',
    nib_npwp: '06.789.012.3-624.000',
    sektor_industri: 'Komponen Otomotif',
    status_tenant: 'Aktif',
    mapping_kode_lokal: { bisnis: 'T-06', aset: 'AST-06', utilitas: 'UT-06' },
    alias_lokal: {
      bisnis: 'PT Prima Komponen Otomotif',
      aset: 'PRIMA KOMPONEN OTOMOTIF',
      utilitas: 'Prima Komponen Rungkut',
    },
  },
  {
    id: 'tnt-sier-007',
    id_tenant: 'SIER-TNT-007',
    nama_tenant: 'PT Petrokimia Agrindo Raya',
    nib_npwp: '07.890.123.4-618.000',
    sektor_industri: 'Kimia & Agroindustri',
    status_tenant: 'Aktif',
    mapping_kode_lokal: { bisnis: 'T-07', aset: 'AST-07', utilitas: 'UT-07' },
    alias_lokal: {
      bisnis: 'PT Petrokimia Agrindo Raya',
      aset: 'PETROKIMIA AGRINDO RAYA',
      utilitas: 'Petrokimia Agrindo',
    },
  },
];

const SAMPLE_OCCUPANCIES: readonly SampleOccupancyItem[] = [
  {
    id: 'occ-k01-primary',
    locationId: 'loc-sier-k01',
    tenantId: 'tnt-sier-004',
    contractNumber: 'KTR-2024-001',
    occupancyRole: 'PRIMARY',
    status: 'ACTIVE',
  },
  {
    id: 'occ-k02-primary',
    locationId: 'loc-sier-k02',
    tenantId: 'tnt-sier-001',
    contractNumber: 'KTR-2024-010',
    occupancyRole: 'PRIMARY',
    status: 'ACTIVE',
  },
  {
    id: 'occ-k02-cotenant',
    locationId: 'loc-sier-k02',
    tenantId: 'tnt-sier-002',
    contractNumber: 'KTR-2025-044',
    occupancyRole: 'CO_TENANT',
    status: 'ACTIVE',
  },
  {
    id: 'occ-k03-primary',
    locationId: 'loc-sier-k03',
    tenantId: 'tnt-sier-006',
    contractNumber: 'KTR-2024-015',
    occupancyRole: 'PRIMARY',
    status: 'ACTIVE',
  },
  {
    id: 'occ-k04-primary',
    locationId: 'loc-sier-k04',
    tenantId: 'tnt-sier-003',
    contractNumber: 'KTR-2023-008',
    occupancyRole: 'PRIMARY',
    status: 'ACTIVE',
  },
  {
    id: 'occ-k05-expansion',
    locationId: 'loc-sier-k05',
    tenantId: 'tnt-sier-003',
    contractNumber: 'KTR-2026-019',
    occupancyRole: 'EXPANSION',
    status: 'ACTIVE',
  },
];

const SAMPLE_UTILITIES: readonly SampleUtilityItem[] = [
  {
    tenantId: 'tnt-sier-004',
    locationId: 'loc-sier-k01',
    utilityType: 'ELECTRICITY',
    meterNumber: 'MTR-ELC-K01-01',
    monthlyUsage: 36500,
    billingPeriod: '2026-11',
  },
  {
    tenantId: 'tnt-sier-004',
    locationId: 'loc-sier-k01',
    utilityType: 'IPAL',
    meterNumber: 'MTR-IPL-K01-01',
    monthlyUsage: 940.2,
    billingPeriod: '2026-11',
  },
  {
    tenantId: 'tnt-sier-001',
    locationId: 'loc-sier-k02',
    utilityType: 'WATER',
    meterNumber: 'MTR-WTR-K02-01',
    monthlyUsage: 1850.5,
    billingPeriod: '2026-11',
  },
  {
    tenantId: 'tnt-sier-001',
    locationId: 'loc-sier-k02',
    utilityType: 'ELECTRICITY',
    meterNumber: 'MTR-ELC-K02-01',
    monthlyUsage: 48200,
    billingPeriod: '2026-11',
  },
  {
    tenantId: 'tnt-sier-001',
    locationId: 'loc-sier-k02',
    utilityType: 'IPAL',
    meterNumber: 'MTR-IPL-K02-01',
    monthlyUsage: 1120.4,
    billingPeriod: '2026-11',
  },
  {
    tenantId: 'tnt-sier-002',
    locationId: 'loc-sier-k02',
    utilityType: 'ELECTRICITY',
    meterNumber: 'MTR-ELC-K02-02',
    monthlyUsage: 62400,
    billingPeriod: '2026-11',
  },
  {
    tenantId: 'tnt-sier-006',
    locationId: 'loc-sier-k03',
    utilityType: 'WATER',
    meterNumber: 'MTR-WTR-K03-01',
    monthlyUsage: 890,
    billingPeriod: '2026-11',
  },
  {
    tenantId: 'tnt-sier-006',
    locationId: 'loc-sier-k03',
    utilityType: 'ELECTRICITY',
    meterNumber: 'MTR-ELC-K03-01',
    monthlyUsage: 41800,
    billingPeriod: '2026-11',
  },
  {
    tenantId: 'tnt-sier-003',
    locationId: 'loc-sier-k04',
    utilityType: 'WATER',
    meterNumber: 'MTR-WTR-K04-01',
    monthlyUsage: 1260,
    billingPeriod: '2026-11',
  },
  {
    tenantId: 'tnt-sier-003',
    locationId: 'loc-sier-k04',
    utilityType: 'ELECTRICITY',
    meterNumber: 'MTR-ELC-K04-01',
    monthlyUsage: 54300,
    billingPeriod: '2026-11',
  },
  {
    tenantId: 'tnt-sier-003',
    locationId: 'loc-sier-k05',
    utilityType: 'ELECTRICITY',
    meterNumber: 'MTR-ELC-K05-01',
    monthlyUsage: 24600,
    billingPeriod: '2026-11',
  },
];

/** Pola kode kavling baku (sama dengan aturan "Format Kode Kavling"). */
export const KAVLING_PATTERN = /^K-(0[1-9]|[1-9][0-9])$/;

export interface SampleResponse {
  status: number;
  body: Record<string, unknown>;
}

/**
 * Bangun respons contoh (offline) yang 100% identik dengan struktur JSON
 * Many-to-Many live endpoint `/api/v1/*` (`occupancies` array).
 */
export function buildSampleResponse(id: GatewayEndpointId, rawParam?: string | null): SampleResponse {
  const param = (rawParam ?? '').trim().toUpperCase();
  const locationsById = new Map(SAMPLE_LOCATIONS.map((l) => [l.id, l]));
  const tenantsById = new Map(SAMPLE_TENANTS.map((t) => [t.id, t]));

  if (id === 'tenants') {
    const data = SAMPLE_TENANTS.map((tenant) => {
      const tenantOccs = SAMPLE_OCCUPANCIES.filter((o) => o.tenantId === tenant.id);
      const occupancies = tenantOccs.map((occ) => {
        const loc = locationsById.get(occ.locationId)!;
        return {
          id: occ.id,
          contractNumber: occ.contractNumber,
          occupancyRole: occ.occupancyRole,
          status: occ.status,
          location: {
            id: loc.id,
            kavlingCode: loc.kavlingCode,
            zone: loc.zone,
            areaSqm: loc.areaSqm,
          },
        };
      });

      return {
        id: tenant.id,
        standardCode: tenant.id_tenant,
        name: tenant.nama_tenant,
        occupancies,
        id_tenant: tenant.id_tenant,
        nama_tenant: tenant.nama_tenant,
        nib_npwp: tenant.nib_npwp,
        sektor_industri: tenant.sektor_industri,
        kode_kavling: occupancies[0]?.location.kavlingCode ?? null,
        daftar_kavling: occupancies.map((o) => o.location.kavlingCode),
        status_tenant: tenant.status_tenant,
        mapping_kode_lokal: tenant.mapping_kode_lokal,
        terakhir_diperbarui: SAMPLE_UPDATED_AT,
      };
    });

    return {
      status: 200,
      body: {
        status: 'success',
        scope_isolation: 'Keuangan & SDM Terisolasi',
        total: data.length,
        data,
      },
    };
  }

  if (id === 'mapping') {
    const code = param || 'AST-04';
    const tenant = SAMPLE_TENANTS.find((t) =>
      [t.mapping_kode_lokal.bisnis, t.mapping_kode_lokal.aset, t.mapping_kode_lokal.utilitas].includes(code),
    );
    if (!tenant) {
      return {
        status: 404,
        body: {
          status: 'error',
          code: 'MAPPING_NOT_FOUND',
          message: `Kode lokal '${code}' belum terdaftar pada tabel mapping_kode_lokal.`,
        },
      };
    }

    const divisiKey =
      tenant.mapping_kode_lokal.bisnis === code
        ? 'bisnis'
        : tenant.mapping_kode_lokal.aset === code
          ? 'aset'
          : 'utilitas';
    const divisiAsal = divisiKey.toUpperCase();
    const tenantOccs = SAMPLE_OCCUPANCIES.filter((o) => o.tenantId === tenant.id);
    const occupancies = tenantOccs.map((occ) => {
      const loc = locationsById.get(occ.locationId)!;
      return {
        id: occ.id,
        kavlingCode: loc.kavlingCode,
        contractNumber: occ.contractNumber,
        occupancyRole: occ.occupancyRole,
        status: occ.status,
      };
    });

    return {
      status: 200,
      body: {
        status: 'success',
        data: {
          kode_lokal_dicari: code,
          divisi_asal: divisiAsal,
          alias_lama: tenant.alias_lokal[divisiKey],
          id_tenant: tenant.id_tenant,
          standardCode: tenant.id_tenant,
          nama_tenant_baku: tenant.nama_tenant,
          kode_kavling: occupancies[0]?.kavlingCode ?? null,
          daftar_kavling: occupancies.map((o) => o.kavlingCode),
          occupancies,
          mapping_kode_lokal: tenant.mapping_kode_lokal,
          terakhir_diperbarui: SAMPLE_UPDATED_AT,
        },
      },
    };
  }

  const kavling = param || (id === 'locations' ? 'K-02' : 'K-01');
  if (!KAVLING_PATTERN.test(kavling)) {
    return {
      status: 400,
      body: {
        status: 'error',
        code: 'VALIDATION_ERROR',
        message: `Kode kavling "${kavling}" tidak sesuai Kamus Data (format baku K-01 s.d. K-99).`,
      },
    };
  }

  const location = SAMPLE_LOCATIONS.find((l) => l.kavlingCode === kavling);
  if (!location) {
    return {
      status: 404,
      body: {
        status: 'error',
        code: id === 'locations' ? 'LOCATION_NOT_FOUND' : 'KAVLING_NOT_FOUND',
        message: `Kode kavling '${kavling}' tidak ditemukan di Master Lokasi.`,
      },
    };
  }

  const locOccs = SAMPLE_OCCUPANCIES.filter((o) => o.locationId === location.id);
  const primaryTenant = locOccs[0] ? (tenantsById.get(locOccs[0].tenantId) ?? null) : null;

  if (id === 'locations') {
    const occupancies = locOccs.map((occ) => {
      const t = tenantsById.get(occ.tenantId)!;
      return {
        id: occ.id,
        contractNumber: occ.contractNumber,
        occupancyRole: occ.occupancyRole,
        status: occ.status,
        tenant: {
          id: t.id,
          standardCode: t.id_tenant,
          name: t.nama_tenant,
        },
      };
    });

    const daftarTenant = locOccs.map((occ) => {
      const t = tenantsById.get(occ.tenantId)!;
      return {
        id_tenant: t.id_tenant,
        nama_tenant: t.nama_tenant,
        nomor_kontrak: occ.contractNumber,
        peran: occ.occupancyRole,
        status_tenant: t.status_tenant,
        mapping_kode_lokal: t.mapping_kode_lokal,
      };
    });

    return {
      status: 200,
      body: {
        status: 'success',
        data: {
          id: location.id,
          kavlingCode: location.kavlingCode,
          zone: location.zone,
          areaSqm: location.areaSqm,
          occupancies,
          kode_kavling: location.kavlingCode,
          zona_blok: location.zone,
          luas_lahan_m2: location.areaSqm,
          status_okupansi: location.occupancyStatus,
          id_tenant: primaryTenant?.id_tenant ?? null,
          nama_tenant: primaryTenant?.nama_tenant ?? null,
          status_tenant: primaryTenant?.status_tenant ?? null,
          mapping_kode_lokal: primaryTenant?.mapping_kode_lokal ?? null,
          daftar_tenant: daftarTenant,
          terakhir_diperbarui: SAMPLE_UPDATED_AT,
        },
      },
    };
  }

  // utilities (?kavling=K-xx)
  const daftarTenant = locOccs.map((occ) => {
    const t = tenantsById.get(occ.tenantId)!;
    return {
      id_tenant: t.id_tenant,
      nama_tenant: t.nama_tenant,
      nomor_kontrak: occ.contractNumber,
      peran: occ.occupancyRole,
    };
  });

  const layananUtilitas = SAMPLE_UTILITIES.filter((u) => u.locationId === location.id).map((u) => {
    const t = tenantsById.get(u.tenantId)!;
    return {
      id_tenant: t.id_tenant,
      nama_tenant: t.nama_tenant,
      jenis_layanan: u.utilityType,
      nomor_meter: u.meterNumber,
      pemakaian_bulanan: u.monthlyUsage,
      periode: u.billingPeriod,
    };
  });

  return {
    status: 200,
    body: {
      status: 'success',
      data: {
        kode_kavling: location.kavlingCode,
        zona_blok: location.zone,
        id_tenant: primaryTenant?.id_tenant ?? null,
        nama_tenant: primaryTenant?.nama_tenant ?? null,
        daftar_tenant: daftarTenant,
        layanan_utilitas: layananUtilitas,
        terakhir_diperbarui: SAMPLE_UPDATED_AT,
      },
    },
  };
}

/* ========================================================================== */
/* 11. PEWARNAAN JSON (tanpa library)                                         */
/* ========================================================================== */

export type JsonTokenKind = 'key' | 'string' | 'number' | 'boolean' | 'null' | 'punctuation';

export interface JsonToken {
  text: string;
  kind: JsonTokenKind;
}

export const JSON_TOKEN_CLASS: Record<JsonTokenKind, string> = {
  key: 'text-sky-200',
  string: 'text-emerald-300',
  number: 'text-amber-300',
  boolean: 'text-violet-300',
  null: 'text-rose-300',
  punctuation: 'text-slate-400',
};

/** Pecah string JSON (hasil JSON.stringify) menjadi token berwarna. */
export function tokenizeJson(source: string): JsonToken[] {
  const tokens: JsonToken[] = [];
  const pattern =
    /("(?:\\u[a-fA-F0-9]{4}|\\[^u]|[^\\"])*")(\s*:)?|\b(true|false)\b|\bnull\b|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(source)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({ text: source.slice(lastIndex, match.index), kind: 'punctuation' });
    }
    if (match[1] !== undefined) {
      if (match[2] !== undefined) {
        tokens.push({ text: match[1], kind: 'key' });
        tokens.push({ text: match[2], kind: 'punctuation' });
      } else {
        tokens.push({ text: match[1], kind: 'string' });
      }
    } else if (match[3] !== undefined) {
      tokens.push({ text: match[0], kind: 'boolean' });
    } else if (match[0] === 'null') {
      tokens.push({ text: match[0], kind: 'null' });
    } else {
      tokens.push({ text: match[0], kind: 'number' });
    }
    lastIndex = pattern.lastIndex;
  }
  if (lastIndex < source.length) {
    tokens.push({ text: source.slice(lastIndex), kind: 'punctuation' });
  }
  return tokens;
}

/* ========================================================================== */
/* 12. METADATA UI LOKAL (SIER ID & riwayat Serah Terima PIC)                 */
/* ========================================================================== */

/** key: email (lowercase) atau id user → SIER ID. */
export type SierIdMap = Record<string, string>;

export interface HandoverRecord {
  /** Email PIC pengganti. */
  replacedByEmail: string;
  replacedByName: string;
  replacedBySierId: string | null;
  at: string;
}

/** key: id user lama yang dinonaktifkan. */
export type HandoverMap = Record<string, HandoverRecord>;

export const LOCAL_STORAGE_KEYS = {
  sierIdMap: 'sier-onedata:tata-kelola:sier-id-map',
  handoverMap: 'sier-onedata:tata-kelola:handover-map',
} as const;

function readStorageRecord(key: string): Record<string, unknown> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    return isRecord(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function writeStorageRecord(key: string, value: Record<string, unknown>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // penyimpanan lokal tidak tersedia — metadata tetap ada di state selama sesi
  }
}

export function loadSierIdMap(): SierIdMap {
  const record = readStorageRecord(LOCAL_STORAGE_KEYS.sierIdMap);
  const result: SierIdMap = {};
  for (const [key, value] of Object.entries(record)) {
    if (typeof value === 'string') result[key] = value;
  }
  return result;
}

export function saveSierIdMap(map: SierIdMap): void {
  writeStorageRecord(LOCAL_STORAGE_KEYS.sierIdMap, map);
}

export function loadHandoverMap(): HandoverMap {
  const record = readStorageRecord(LOCAL_STORAGE_KEYS.handoverMap);
  const result: HandoverMap = {};
  for (const [key, value] of Object.entries(record)) {
    if (
      isRecord(value) &&
      typeof value.replacedByEmail === 'string' &&
      typeof value.replacedByName === 'string' &&
      typeof value.at === 'string'
    ) {
      result[key] = {
        replacedByEmail: value.replacedByEmail,
        replacedByName: value.replacedByName,
        replacedBySierId: typeof value.replacedBySierId === 'string' ? value.replacedBySierId : null,
        at: value.at,
      };
    }
  }
  return result;
}

export function saveHandoverMap(map: HandoverMap): void {
  writeStorageRecord(LOCAL_STORAGE_KEYS.handoverMap, map);
}

/** Ambil SIER ID dari map berdasarkan id user lalu email. */
export function lookupSierId(map: SierIdMap, user: Pick<User, 'id' | 'email'>): string | null {
  return map[user.id] ?? map[user.email.toLowerCase()] ?? null;
}
