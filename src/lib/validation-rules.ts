export const ALLOWED_VALIDATION_RULE_TYPES = [
  "PREFIX",
  "REGEX",
  "DUPLICATE_CHECK",
  "SYSTEM_LOCK",
] as const;

export type ValidationRuleType =
  (typeof ALLOWED_VALIDATION_RULE_TYPES)[number];

export interface DefaultValidationRuleSeed {
  code: string;
  name: string;
  target_schema: string;
  rule_type: ValidationRuleType;
  pattern: string;
  description: string;
  is_active: boolean;
  is_locked: boolean;
}

export const DEFAULT_KAVLING_PATTERN = "^K-(0[1-9]|[1-9][0-9]+)$";
export const DEFAULT_TENANT_PREFIX_PATTERN = "^PT\\s+";

export const DEFAULT_VALIDATION_RULE_SEEDS: readonly DefaultValidationRuleSeed[] =
  [
    {
      code: "TENANT_PREFIX",
      name: "Standardisasi Nama Badan Usaha",
      target_schema: "master_tenant.nama_tenant",
      rule_type: "PREFIX",
      pattern: DEFAULT_TENANT_PREFIX_PATTERN,
      description:
        'Wajib diawali "PT " dan menolak imbuhan bebas (Cabang/Branch/Unit) tanpa standar.',
      is_active: true,
      is_locked: false,
    },
    {
      code: "KAVLING_FORMAT",
      name: "Format Kode Kavling Baku",
      target_schema: "master_lokasi.kode_kavling",
      rule_type: "REGEX",
      pattern: DEFAULT_KAVLING_PATTERN,
      description:
        "Kode kavling baku berformat K- diikuti nomor urut resmi (K-01 ke atas).",
      is_active: true,
      is_locked: false,
    },
    {
      code: "NIB_DUPLICATE",
      name: "Deteksi Duplikasi Tenant & NIB",
      target_schema: "master_tenant.nib_npwp",
      rule_type: "DUPLICATE_CHECK",
      pattern: "STRICT_UNIQUE_NIB_AND_FUZZY_NAME",
      description:
        "Memeriksa kesamaan NIB/NPWP serta kemiripan nama entitas lintas divisi.",
      is_active: true,
      is_locked: false,
    },
    {
      code: "SECRET_ISOLATION",
      name: "Isolasi Data Keuangan & SDM",
      target_schema: "Sistem Global",
      rule_type: "SYSTEM_LOCK",
      pattern: "BLOCK_SENSITIVE_FINANCE_HR",
      description:
        "Memblokir kolom gaji, rekening, pajak pribadi, dan data SDM dari impor maupun API.",
      is_active: true,
      is_locked: true,
    },
  ];

/**
 * Compiles a regex string safely; falls back to the provided default RegExp
 * if the stored pattern is empty or syntactically invalid.
 */
export function compileSafeRegex(
  pattern: string | null | undefined,
  fallback: RegExp,
  flags = "i"
): RegExp {
  const trimmed = pattern?.trim();
  if (!trimmed) return fallback;
  try {
    return new RegExp(trimmed, flags);
  } catch {
    return fallback;
  }
}
