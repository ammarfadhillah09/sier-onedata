'use client';

/**
 * src/components/tata-kelola/KamusDataTab.tsx
 *
 * Tab "1. Aturan Kamus Data" — Tampilan Bahasa Bisnis (No-Code UI) dengan
 * contoh konkret otomatis, modal konfigurasi visual tanpa regex mentah,
 * Live Tester interaktif, serta pratinjau REST API Gateway.
 */

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type SVGProps,
} from 'react';
import {
  createValidationRule,
  getValidationRules,
  updateValidationRule,
} from '@/lib/dataService';
import type { ValidationRuleDTO, ValidationRuleType } from '@/types/api';
import {
  GATEWAY_ENDPOINTS,
  GATEWAY_ORDER_TAB_KAMUS,
  JSON_TOKEN_CLASS,
  buildSampleResponse,
  cn,
  copyToClipboard,
  tokenizeJson,
  type CurrentUser,
  type GatewayEndpointId,
} from './types';

/* ========================================================================== */
/* IKON INLINE SVG                                                            */
/* ========================================================================== */

type IconProps = SVGProps<SVGSVGElement>;

function IconBase({ className, children, ...rest }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={cn('h-4 w-4 shrink-0', className)}
      {...rest}
    >
      {children}
    </svg>
  );
}

function IconPlus(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M12 5v14M5 12h14" />
    </IconBase>
  );
}

function IconEdit(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
    </IconBase>
  );
}

function IconClose(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M6 6l12 12M18 6L6 18" />
    </IconBase>
  );
}

function IconLock(props: IconProps) {
  return (
    <IconBase {...props}>
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </IconBase>
  );
}

function IconCopy(props: IconProps) {
  return (
    <IconBase {...props}>
      <rect x="9" y="9" width="11" height="11" rx="2" />
      <path d="M5 15V6a2 2 0 0 1 2-2h9" />
    </IconBase>
  );
}

function IconCheck(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </IconBase>
  );
}

function IconCheckCircle(props: IconProps) {
  return (
    <IconBase {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M8.5 12.5l2.5 2.5 4.5-5" />
    </IconBase>
  );
}

function IconShield(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M12 3l7 3v5c0 4.5-3 8.5-7 10-4-1.5-7-5.5-7-10V6l7-3z" />
      <path d="M9 12l2 2 4-4" />
    </IconBase>
  );
}

function IconChevronDown(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M6 9l6 6 6-6" />
    </IconBase>
  );
}

function IconArrowRight(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M5 12h14M13 6l6 6-6 6" />
    </IconBase>
  );
}

function IconFlask(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M9 3h6" />
      <path d="M10 3v5l-5 9a2 2 0 0 0 1.7 3h10.6a2 2 0 0 0 1.7-3l-5-9V3" />
      <path d="M7.5 14h9" />
    </IconBase>
  );
}

/* ========================================================================== */
/* KONSTANTA & PEMETAAN BAHASA BISNIS                                         */
/* ========================================================================== */

const PRIMARY_BUTTON =
  'inline-flex items-center justify-center gap-2 rounded-lg bg-[#0F3D75] px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-[#0B2E59] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3D75]/40 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60';

const SECONDARY_BUTTON =
  'inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-800 shadow-sm transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3D75]/30 focus-visible:ring-offset-2';

const INPUT_BASE =
  'w-full rounded-lg border bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 shadow-sm transition focus:outline-none focus:ring-2';

const INPUT_OK = 'border-slate-200 focus:border-[#0F3D75] focus:ring-[#0F3D75]/15';
const INPUT_ERROR = 'border-rose-300 focus:border-rose-500 focus:ring-rose-500/15';

const TARGET_DATA_OPTIONS: ReadonlyArray<{
  value: string;
  label: string;
  shortLabel: string;
}> = [
  {
    value: 'master_tenant.nama_tenant',
    label: 'Master Tenant — Nama Perusahaan',
    shortLabel: 'Master Tenant • Nama Perusahaan',
  },
  {
    value: 'master_lokasi.kode_kavling',
    label: 'Master Lokasi — Kode Kavling',
    shortLabel: 'Master Lokasi • Kode Kavling',
  },
  {
    value: 'master_tenant.nib_npwp',
    label: 'Master Tenant — NIB / NPWP',
    shortLabel: 'Master Tenant • NIB / NPWP',
  },
  {
    value: 'master_utilitas.meter_number',
    label: 'Master Utilitas — Layanan & Meter',
    shortLabel: 'Master Utilitas • Layanan & Meter',
  },
  {
    value: 'Sistem Global',
    label: 'Keamanan Lintas Divisi',
    shortLabel: 'Keamanan Lintas Divisi',
  },
];

function getFriendlyTargetLabel(targetSchema: string): string {
  const found = TARGET_DATA_OPTIONS.find((opt) => opt.value === targetSchema);
  if (found) return found.shortLabel;
  return targetSchema;
}

type NoCodeStandardKind =
  | 'PREFIX'
  | 'CODE_RANGE'
  | 'DUPLICATE_CHECK'
  | 'CUSTOM_REGEX';

const NO_CODE_KIND_OPTIONS: ReadonlyArray<{
  value: NoCodeStandardKind;
  label: string;
  helper: string;
}> = [
  {
    value: 'CODE_RANGE',
    label: 'Format Kode & Rentang Nomor',
    helper: 'Contoh: Awalan "K-" dengan nomor urut 1 s.d. 99 atau tanpa batas.',
  },
  {
    value: 'PREFIX',
    label: 'Wajib Awalan Teks',
    helper: 'Contoh: Nama perusahaan wajib diawali kata "PT ".',
  },
  {
    value: 'DUPLICATE_CHECK',
    label: 'Cegah Duplikasi Data',
    helper: 'Menolak data ganda berdasarkan NIB/NPWP dan kemiripan nama.',
  },
  {
    value: 'CUSTOM_REGEX',
    label: 'Mode Lanjutan (Regex Kustom)',
    helper: 'Untuk tim IT menyusun atau mengubah pola ekspresi reguler langsung.',
  },
];

function escapeRegexLiteral(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function formatTwoDigitNum(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

/**
 * Menghasilkan sub-pola regex untuk rentang angka positif [min..max]
 * (dengan zero-padding 2 digit untuk angka 1..9, mis. 01..09).
 */
function buildRangeNumberPattern(
  minNum: number,
  maxNum: number,
  unlimited: boolean,
): string {
  const safeMin = Math.max(1, Math.floor(minNum));
  if (unlimited) {
    if (safeMin <= 1) return '(0[1-9]|[1-9][0-9]+)';
    if (safeMin < 10) return `(0[${safeMin}-9]|[1-9][0-9]+)`;
    const tens = Math.floor(safeMin / 10);
    const ones = safeMin % 10;
    if (safeMin < 100) {
      if (ones === 0) return `([${tens}-9][0-9]|[1-9][0-9]{2,})`;
      const nextTenPart = tens < 9 ? `|[${tens + 1}-9][0-9]` : '';
      return `(${tens}[${ones}-9]${nextTenPart}|[1-9][0-9]{2,})`;
    }
    return '[1-9][0-9]{2,}';
  }

  const safeMax = Math.max(safeMin, Math.floor(maxNum));
  if (safeMin === 1 && safeMax === 99) return '(0[1-9]|[1-9][0-9])';
  if (safeMin === 1 && safeMax === 12) return '(0[1-9]|1[0-2])';

  // Untuk rentang praktis hingga 500 nomor, gabungkan per puluhan secara ringkas
  if (safeMax <= 99) {
    const parts: string[] = [];
    if (safeMin <= 9) {
      const upperSingle = Math.min(9, safeMax);
      parts.push(
        safeMin === upperSingle
          ? `0${safeMin}`
          : `0[${safeMin}-${upperSingle}]`,
      );
    }
    if (safeMax >= 10) {
      const startTen = Math.max(10, safeMin);
      const minT = Math.floor(startTen / 10);
      const maxT = Math.floor(safeMax / 10);
      for (let t = minT; t <= maxT; t++) {
        const lo = t === minT ? startTen % 10 : 0;
        const hi = t === maxT ? safeMax % 10 : 9;
        parts.push(lo === hi ? `${t}${lo}` : `${t}[${lo}-${hi}]`);
      }
    }
    return `(${parts.join('|')})`;
  }

  const tokens: string[] = [];
  const cap = Math.min(safeMax, safeMin + 250);
  for (let i = safeMin; i <= cap; i++) {
    tokens.push(formatTwoDigitNum(i));
  }
  return `(${tokens.join('|')})`;
}

function buildCodeRangeRegexString(
  prefix: string,
  minNum: number,
  maxNum: number,
  unlimited: boolean,
): string {
  const cleanPrefix = prefix.trim() || 'K-';
  const escaped = escapeRegexLiteral(cleanPrefix);
  const numPattern = buildRangeNumberPattern(minNum, maxNum, unlimited);
  return `^${escaped}${numPattern}$`;
}

function buildPrefixRegexString(prefixText: string): string {
  const trimmed = prefixText.trim() || 'PT';
  return `^${escapeRegexLiteral(trimmed)}\\s+`;
}

function buildAutoDescription(
  kind: NoCodeStandardKind,
  opts: {
    prefixText: string;
    codePrefix: string;
    minNum: number;
    maxNum: number;
    unlimited: boolean;
    duplicateMode: string;
  },
): string {
  if (kind === 'PREFIX') {
    const clean = opts.prefixText.trim() || 'PT';
    return `Wajib diawali "${clean} " dan menolak penulisan tanpa awalan standar.`;
  }
  if (kind === 'CODE_RANGE') {
    const p = opts.codePrefix.trim() || 'K-';
    const startStr = `${p}${formatTwoDigitNum(Math.max(1, opts.minNum))}`;
    if (opts.unlimited) {
      return `Kode baku berformat ${p} diikuti nomor urut (${startStr} ke atas tanpa batas maksimal).`;
    }
    const endStr = `${p}${formatTwoDigitNum(Math.max(opts.minNum, opts.maxNum))}`;
    return `Kode baku berformat ${p} dengan rentang nomor urut ${startStr} s.d. ${endStr}.`;
  }
  if (kind === 'DUPLICATE_CHECK') {
    return opts.duplicateMode === 'STRICT_UNIQUE_CODE_ONLY'
      ? 'Mencegah duplikasi kode identitas yang sama persis lintas divisi.'
      : 'Memeriksa kesamaan NIB/NPWP serta kemiripan nama entitas lintas divisi.';
  }
  return 'Aturan validasi pola khusus yang dikonfigurasi oleh Divisi IT.';
}

interface ParsedNoCodeRule {
  kind: NoCodeStandardKind;
  prefixText: string;
  codePrefix: string;
  minNum: number;
  maxNum: number;
  unlimited: boolean;
  duplicateMode: string;
  customRegex: string;
}

function parseRuleToNoCodeState(rule: ValidationRuleDTO): ParsedNoCodeRule {
  const base: ParsedNoCodeRule = {
    kind: 'CUSTOM_REGEX',
    prefixText: 'PT ',
    codePrefix: 'K-',
    minNum: 1,
    maxNum: 99,
    unlimited: true,
    duplicateMode: 'STRICT_UNIQUE_NIB_AND_FUZZY_NAME',
    customRegex: rule.pattern,
  };

  if (rule.rule_type === 'DUPLICATE_CHECK') {
    return {
      ...base,
      kind: 'DUPLICATE_CHECK',
      duplicateMode:
        rule.pattern === 'STRICT_UNIQUE_CODE_ONLY'
          ? 'STRICT_UNIQUE_CODE_ONLY'
          : 'STRICT_UNIQUE_NIB_AND_FUZZY_NAME',
    };
  }

  if (rule.rule_type === 'PREFIX') {
    const match = rule.pattern.match(/^\^(.+?)\\s\+$/);
    if (match) {
      return {
        ...base,
        kind: 'PREFIX',
        prefixText: `${match[1].replace(/\\(.)/g, '$1')} `,
      };
    }
    return {
      ...base,
      kind: 'PREFIX',
      prefixText: rule.pattern.replace(/^\^/, ''),
    };
  }

  if (rule.rule_type === 'REGEX') {
    const unlimitedMatch = rule.pattern.match(
      /^\^([A-Za-z0-9_-]+?)\\?-?\(0\[1-9\]\|\[1-9\]\[0-9\]\+\)\$$/,
    );
    const simpleUnlimited = rule.pattern.match(
      /^\^([A-Za-z0-9_-]+?)\(0\[1-9\]\|\[1-9\]\[0-9\]\+\)\$$/,
    );
    if (simpleUnlimited || unlimitedMatch) {
      const rawPrefix = (simpleUnlimited ?? unlimitedMatch)![1].replace(
        /\\(.)/g,
        '$1',
      );
      return {
        ...base,
        kind: 'CODE_RANGE',
        codePrefix: rawPrefix,
        minNum: 1,
        maxNum: 99,
        unlimited: true,
      };
    }

    const fixed99 = rule.pattern.match(
      /^\^([A-Za-z0-9_-]+?)\(0\[1-9\]\|\[1-9\]\[0-9\]\)\$$/,
    );
    if (fixed99) {
      return {
        ...base,
        kind: 'CODE_RANGE',
        codePrefix: fixed99[1].replace(/\\(.)/g, '$1'),
        minNum: 1,
        maxNum: 99,
        unlimited: false,
      };
    }

    const fixed12 = rule.pattern.match(
      /^\^([A-Za-z0-9_-]+?)\(0\[1-9\]\|1\[0-2\]\)\$$/,
    );
    if (fixed12) {
      return {
        ...base,
        kind: 'CODE_RANGE',
        codePrefix: fixed12[1].replace(/\\(.)/g, '$1'),
        minNum: 1,
        maxNum: 12,
        unlimited: false,
      };
    }
  }

  return base;
}

/**
 * Menghasilkan contoh konkret lolos & ditolak secara dinamis untuk baris tabel.
 */
function buildConcreteExamples(rule: ValidationRuleDTO): {
  passLabel: string;
  failLabel: string;
} {
  if (rule.rule_type === 'SYSTEM_LOCK') {
    return {
      passLabel: 'Data Operasional',
      failLabel: 'Kolom Gaji / Rekening',
    };
  }

  if (rule.rule_type === 'DUPLICATE_CHECK') {
    return {
      passLabel: 'NIB & Nama Unik',
      failLabel: 'NIB / Nama Ganda',
    };
  }

  if (rule.rule_type === 'PREFIX') {
    const parsed = parseRuleToNoCodeState(rule);
    const cleanPrefix = parsed.prefixText.trim() || 'PT';
    const altPrefix = cleanPrefix.toUpperCase() === 'PT' ? 'CV' : 'TANPA';
    return {
      passLabel: `${cleanPrefix} Maju Jaya`,
      failLabel:
        altPrefix === 'CV' ? 'CV Maju Jaya' : 'Maju Jaya Ind.',
    };
  }

  // REGEX: evaluasi kandidat terhadap pola RegExp aktif di database
  try {
    const regex = new RegExp(rule.pattern, 'i');
    const parsed = parseRuleToNoCodeState(rule);
    const p =
      parsed.kind === 'CODE_RANGE' ? parsed.codePrefix || 'K-' : 'K-';
    const candidates = [
      `${p}01`,
      `${p}15`,
      `${p}25`,
      `${p}99`,
      `${p}105`,
      'A-01',
      'KAV-1',
      `${p}00`,
      '1234',
    ];
    const passing = candidates.filter((c) => regex.test(c));
    const failing = candidates.filter((c) => !regex.test(c));

    return {
      passLabel:
        passing.length > 0
          ? passing.slice(0, 2).join(', ')
          : `${p}01`,
      failLabel:
        failing.length > 0 ? failing[0] : 'FORMAT-SALAH',
    };
  } catch {
    return {
      passLabel: 'Format Sesuai Standar',
      failLabel: 'Di luar Pola Baku',
    };
  }
}

/* ========================================================================== */
/* TOAST                                                                      */
/* ========================================================================== */

interface ToastState {
  id: number;
  tone: 'success' | 'info' | 'error';
  message: string;
}

function Toast({
  toast,
  onDismiss,
}: {
  toast: ToastState | null;
  onDismiss: () => void;
}) {
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(onDismiss, 4000);
    return () => window.clearTimeout(timer);
  }, [toast, onDismiss]);

  return (
    <div
      aria-live="polite"
      role="status"
      className="pointer-events-none fixed inset-x-4 bottom-4 z-[60] flex justify-end sm:inset-x-auto sm:right-6 sm:bottom-6"
    >
      {toast ? (
        <div
          key={toast.id}
          className={cn(
            'pointer-events-auto flex max-w-sm items-start gap-3 rounded-xl border bg-white px-4 py-3 text-sm shadow-lg',
            toast.tone === 'success'
              ? 'border-emerald-200'
              : toast.tone === 'error'
                ? 'border-rose-200'
                : 'border-slate-200',
          )}
        >
          <span
            className={cn(
              'mt-0.5 flex h-6 w-6 items-center justify-center rounded-full',
              toast.tone === 'success'
                ? 'bg-emerald-50 text-emerald-600'
                : toast.tone === 'error'
                  ? 'bg-rose-50 text-rose-600'
                  : 'bg-slate-100 text-slate-600',
            )}
          >
            <IconCheck className="h-3.5 w-3.5" />
          </span>
          <p className="flex-1 leading-snug text-slate-700">{toast.message}</p>
          <button
            type="button"
            onClick={onDismiss}
            className="rounded-md p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
            aria-label="Tutup notifikasi"
          >
            <IconClose className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}
    </div>
  );
}

/* ========================================================================== */
/* MODAL NO-CODE TAMBAH / EDIT ATURAN + LIVE TESTER                           */
/* ========================================================================== */

interface RuleModalProps {
  mode: 'create' | 'edit';
  initialRule?: ValidationRuleDTO | null;
  adminName: string;
  onClose: () => void;
  onSaved: (saved: ValidationRuleDTO, mode: 'create' | 'edit') => void;
}

type FormErrors = Partial<
  Record<'name' | 'target_schema' | 'pattern' | 'description', string>
>;

function RuleFormModal({
  mode,
  initialRule,
  adminName,
  onClose,
  onSaved,
}: RuleModalProps) {
  const titleId = useId();
  const nameId = useId();
  const targetId = useId();
  const kindId = useId();
  const descId = useId();
  const testerId = useId();
  const firstInputRef = useRef<HTMLInputElement>(null);

  const initialParsed = useMemo(
    () => (initialRule ? parseRuleToNoCodeState(initialRule) : null),
    [initialRule],
  );

  const initialIsPresetTarget = initialRule
    ? TARGET_DATA_OPTIONS.some((opt) => opt.value === initialRule.target_schema)
    : true;

  const [name, setName] = useState(initialRule?.name ?? '');
  const [targetChoice, setTargetChoice] = useState<string>(
    initialRule
      ? initialIsPresetTarget
        ? initialRule.target_schema
        : 'CUSTOM'
      : 'master_lokasi.kode_kavling',
  );
  const [customTarget, setCustomTarget] = useState(
    initialRule && !initialIsPresetTarget ? initialRule.target_schema : '',
  );

  const [standardKind, setStandardKind] = useState<NoCodeStandardKind>(
    initialParsed?.kind ?? 'CODE_RANGE',
  );
  const [prefixText, setPrefixText] = useState(
    initialParsed?.prefixText ?? 'PT ',
  );
  const [codePrefix, setCodePrefix] = useState(
    initialParsed?.codePrefix ?? 'K-',
  );
  const [minNum, setMinNum] = useState(initialParsed?.minNum ?? 1);
  const [maxNum, setMaxNum] = useState(initialParsed?.maxNum ?? 99);
  const [unlimitedMax, setUnlimitedMax] = useState(
    initialParsed?.unlimited ?? true,
  );
  const [duplicateMode, setDuplicateMode] = useState(
    initialParsed?.duplicateMode ?? 'STRICT_UNIQUE_NIB_AND_FUZZY_NAME',
  );
  const [customRegex, setCustomRegex] = useState(
    initialParsed?.customRegex ?? '^K-(0[1-9]|[1-9][0-9]+)$',
  );
  const [showAdvancedRegex, setShowAdvancedRegex] = useState(
    initialParsed?.kind === 'CUSTOM_REGEX',
  );

  const [description, setDescription] = useState(() => {
    if (initialRule?.description) return initialRule.description;
    return buildAutoDescription('CODE_RANGE', {
      prefixText: 'PT ',
      codePrefix: 'K-',
      minNum: 1,
      maxNum: 99,
      unlimited: true,
      duplicateMode: 'STRICT_UNIQUE_NIB_AND_FUZZY_NAME',
    });
  });
  const [descEditedManually, setDescEditedManually] = useState(false);

  const [testInput, setTestInput] = useState('');
  const [errors, setErrors] = useState<FormErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    firstInputRef.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKey);
    };
  }, [onClose]);

  const effectiveTargetSchema =
    targetChoice === 'CUSTOM' ? customTarget.trim() : targetChoice;

  // Hitung tipe backend & pattern string dari input visual No-Code
  const compiledConfig = useMemo<{
    ruleType: ValidationRuleType;
    pattern: string;
    regexError: string | null;
  }>(() => {
    if (standardKind === 'PREFIX') {
      const p = buildPrefixRegexString(prefixText);
      return { ruleType: 'PREFIX', pattern: p, regexError: null };
    }
    if (standardKind === 'CODE_RANGE') {
      const p = showAdvancedRegex
        ? customRegex.trim()
        : buildCodeRangeRegexString(codePrefix, minNum, maxNum, unlimitedMax);
      try {
        new RegExp(p);
        return { ruleType: 'REGEX', pattern: p, regexError: null };
      } catch (err) {
        return {
          ruleType: 'REGEX',
          pattern: p,
          regexError:
            err instanceof Error ? err.message : 'Format pola tidak valid.',
        };
      }
    }
    if (standardKind === 'DUPLICATE_CHECK') {
      return {
        ruleType: 'DUPLICATE_CHECK',
        pattern: duplicateMode,
        regexError: null,
      };
    }
    const p = customRegex.trim();
    try {
      new RegExp(p);
      return { ruleType: 'REGEX', pattern: p, regexError: null };
    } catch (err) {
      return {
        ruleType: 'REGEX',
        pattern: p,
        regexError:
          err instanceof Error ? err.message : 'Sintaks RegExp tidak valid.',
      };
    }
  }, [
    standardKind,
    prefixText,
    codePrefix,
    minNum,
    maxNum,
    unlimitedMax,
    duplicateMode,
    customRegex,
    showAdvancedRegex,
  ]);

  // Sinkronkan deskripsi otomatis saat pengguna mengubah parameter visual
  const syncAutoDescription = (
    nextKind: NoCodeStandardKind,
    overrides?: Partial<{
      prefixText: string;
      codePrefix: string;
      minNum: number;
      maxNum: number;
      unlimited: boolean;
      duplicateMode: string;
    }>,
  ) => {
    if (descEditedManually) return;
    setDescription(
      buildAutoDescription(nextKind, {
        prefixText: overrides?.prefixText ?? prefixText,
        codePrefix: overrides?.codePrefix ?? codePrefix,
        minNum: overrides?.minNum ?? minNum,
        maxNum: overrides?.maxNum ?? maxNum,
        unlimited: overrides?.unlimited ?? unlimitedMax,
        duplicateMode: overrides?.duplicateMode ?? duplicateMode,
      }),
    );
  };

  // Evaluasi Live Tester real-time
  const liveTestResult = useMemo<{
    state: 'idle' | 'pass' | 'fail';
    detail: string;
  }>(() => {
    const sample = testInput.trim();
    if (!sample) {
      return {
        state: 'idle',
        detail: 'Ketik contoh data untuk menguji aturan ini secara langsung.',
      };
    }

    if (standardKind === 'DUPLICATE_CHECK') {
      const looksDuplicate = /duplikat|ganda|sama|kembar/i.test(sample);
      return looksDuplicate
        ? {
            state: 'fail',
            detail: 'Ditolak karena terdeteksi sebagai data duplikat.',
          }
        : {
            state: 'pass',
            detail: 'Lolos pemeriksaan keunikan lintas divisi.',
          };
    }

    if (compiledConfig.regexError || !compiledConfig.pattern) {
      return {
        state: 'fail',
        detail: 'Pola aturan belum valid untuk diuji.',
      };
    }

    try {
      const regex = new RegExp(compiledConfig.pattern, 'i');
      const ok = regex.test(sample);
      return ok
        ? {
            state: 'pass',
            detail: `"${sample}" memenuhi standar aturan ini.`,
          }
        : {
            state: 'fail',
            detail: `"${sample}" tidak memenuhi standar aturan ini.`,
          };
    } catch {
      return {
        state: 'fail',
        detail: 'Pola tidak dapat dievaluasi.',
      };
    }
  }, [testInput, standardKind, compiledConfig]);

  const validate = (): boolean => {
    const nextErrors: FormErrors = {};
    if (!name.trim()) {
      nextErrors.name = 'Nama aturan wajib diisi.';
    }
    if (!effectiveTargetSchema) {
      nextErrors.target_schema = 'Target data wajib dipilih atau diisi.';
    }
    if (!compiledConfig.pattern) {
      nextErrors.pattern = 'Standar validasi tidak boleh kosong.';
    } else if (compiledConfig.regexError) {
      nextErrors.pattern = `Pola validasi tidak valid: ${compiledConfig.regexError}`;
    }
    if (!description.trim()) {
      nextErrors.description = 'Deskripsi aturan wajib diisi.';
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setServerError(null);
    if (!validate()) return;

    setSubmitting(true);
    try {
      if (mode === 'create') {
        const generatedCode =
          name
            .trim()
            .toUpperCase()
            .replace(/[^A-Z0-9]+/g, '_')
            .replace(/^_+|_+$/g, '')
            .slice(0, 28) || `RULE_${Date.now()}`;

        const created = await createValidationRule({
          code: `${generatedCode}_${String(Date.now()).slice(-3)}`,
          name: name.trim(),
          target_schema: effectiveTargetSchema,
          rule_type: compiledConfig.ruleType,
          pattern: compiledConfig.pattern,
          description: description.trim(),
          is_active: true,
        });
        onSaved(created, 'create');
      } else if (initialRule) {
        const updated = await updateValidationRule(initialRule.id, {
          name: name.trim(),
          target_schema: effectiveTargetSchema,
          rule_type: compiledConfig.ruleType,
          pattern: compiledConfig.pattern,
          description: description.trim(),
        });
        onSaved(updated, 'edit');
      }
    } catch (err) {
      setServerError(
        err instanceof Error ? err.message : 'Gagal menyimpan aturan Kamus Data.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const testerPlaceholder =
    standardKind === 'PREFIX'
      ? `Contoh: ${prefixText.trim() || 'PT'} Maju Jaya`
      : standardKind === 'CODE_RANGE'
        ? `Contoh: ${codePrefix.trim() || 'K-'}01 atau ${codePrefix.trim() || 'K-'}15`
        : standardKind === 'DUPLICATE_CHECK'
          ? 'Ketik contoh NIB / nama perusahaan...'
          : 'Ketik teks uji coba...';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div>
            <h2 id={titleId} className="text-base font-bold text-slate-900">
              {mode === 'create'
                ? 'Tambah Aturan Standar Kamus Data'
                : `Sesuaikan Aturan: ${initialRule?.name}`}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Atur standar validasi tanpa perlu menulis kode teknis. Perubahan langsung aktif pada impor Excel.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            aria-label="Tutup modal"
          >
            <IconClose className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate>
          <div className="max-h-[72vh] space-y-4 overflow-y-auto px-6 py-5">
            {serverError ? (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
                {serverError}
              </div>
            ) : null}

            {/* Nama Aturan & Target Data */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor={nameId}
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Nama Aturan <span className="text-rose-600">*</span>
                </label>
                <input
                  ref={firstInputRef}
                  id={nameId}
                  type="text"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (errors.name) setErrors((p) => ({ ...p, name: undefined }));
                  }}
                  placeholder="Misal: Format Kode Kavling Baku"
                  className={cn(INPUT_BASE, errors.name ? INPUT_ERROR : INPUT_OK)}
                />
                {errors.name ? (
                  <p className="mt-1 text-xs text-rose-600">{errors.name}</p>
                ) : null}
              </div>

              <div>
                <label
                  htmlFor={targetId}
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Target Data <span className="text-rose-600">*</span>
                </label>
                <div className="relative">
                  <select
                    id={targetId}
                    value={targetChoice}
                    onChange={(e) => {
                      setTargetChoice(e.target.value);
                      if (errors.target_schema) {
                        setErrors((p) => ({ ...p, target_schema: undefined }));
                      }
                    }}
                    className={cn(INPUT_BASE, INPUT_OK, 'appearance-none pr-9')}
                  >
                    {TARGET_DATA_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                    <option value="CUSTOM">Lainnya (Tentukan Manual)</option>
                  </select>
                  <IconChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                </div>
                {targetChoice === 'CUSTOM' ? (
                  <input
                    type="text"
                    value={customTarget}
                    onChange={(e) => setCustomTarget(e.target.value)}
                    placeholder="Contoh: master_lokasi.zone_block"
                    className={cn(
                      INPUT_BASE,
                      'mt-2 font-mono text-xs',
                      errors.target_schema ? INPUT_ERROR : INPUT_OK,
                    )}
                  />
                ) : null}
                {errors.target_schema ? (
                  <p className="mt-1 text-xs text-rose-600">
                    {errors.target_schema}
                  </p>
                ) : null}
              </div>
            </div>

            {/* Jenis Standar Validasi */}
            <div>
              <label
                htmlFor={kindId}
                className="mb-1 block text-xs font-semibold text-slate-700"
              >
                Jenis Standar Validasi
              </label>
              <div className="relative">
                <select
                  id={kindId}
                  value={standardKind}
                  onChange={(e) => {
                    const nextKind = e.target.value as NoCodeStandardKind;
                    setStandardKind(nextKind);
                    setShowAdvancedRegex(nextKind === 'CUSTOM_REGEX');
                    syncAutoDescription(nextKind);
                  }}
                  className={cn(INPUT_BASE, INPUT_OK, 'appearance-none pr-9')}
                >
                  {NO_CODE_KIND_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <IconChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              </div>
              <p className="mt-1 text-[11px] text-slate-500">
                {
                  NO_CODE_KIND_OPTIONS.find((o) => o.value === standardKind)
                    ?.helper
                }
              </p>
            </div>

            {/* Panel Parameter Visual No-Code */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
              {standardKind === 'PREFIX' && (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Teks Awalan Wajib
                  </label>
                  <input
                    type="text"
                    value={prefixText}
                    onChange={(e) => {
                      const val = e.target.value;
                      setPrefixText(val);
                      syncAutoDescription('PREFIX', { prefixText: val });
                    }}
                    placeholder="Contoh: PT "
                    className={cn(INPUT_BASE, INPUT_OK)}
                  />
                  <p className="mt-1 text-[11px] text-slate-500">
                    Setiap entri wajib diawali teks tersebut diikuti spasi (contoh:{' '}
                    <span className="font-semibold text-slate-700">
                      {prefixText.trim() || 'PT'} Surya Makmur
                    </span>
                    ).
                  </p>
                </div>
              )}

              {standardKind === 'CODE_RANGE' && (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Awalan Kode
                      </label>
                      <input
                        type="text"
                        value={codePrefix}
                        onChange={(e) => {
                          const val = e.target.value.toUpperCase();
                          setCodePrefix(val);
                          syncAutoDescription('CODE_RANGE', {
                            codePrefix: val,
                          });
                        }}
                        placeholder="K-"
                        className={cn(INPUT_BASE, INPUT_OK, 'font-mono')}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Nomor Awal
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={999}
                        value={minNum}
                        onChange={(e) => {
                          const val = Math.max(1, Number(e.target.value) || 1);
                          setMinNum(val);
                          syncAutoDescription('CODE_RANGE', { minNum: val });
                        }}
                        className={cn(INPUT_BASE, INPUT_OK)}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Nomor Akhir
                      </label>
                      <input
                        type="number"
                        min={minNum}
                        max={999}
                        disabled={unlimitedMax}
                        value={maxNum}
                        onChange={(e) => {
                          const val = Math.max(
                            minNum,
                            Number(e.target.value) || minNum,
                          );
                          setMaxNum(val);
                          syncAutoDescription('CODE_RANGE', { maxNum: val });
                        }}
                        className={cn(
                          INPUT_BASE,
                          INPUT_OK,
                          unlimitedMax && 'bg-slate-100 text-slate-400',
                        )}
                      />
                    </div>
                  </div>

                  <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={unlimitedMax}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setUnlimitedMax(checked);
                        syncAutoDescription('CODE_RANGE', {
                          unlimited: checked,
                        });
                      }}
                      className="h-4 w-4 rounded accent-[#0F3D75]"
                    />
                    <span>
                      Tanpa batas maksimal ({codePrefix.trim() || 'K-'}
                      {formatTwoDigitNum(minNum)} ke atas)
                    </span>
                  </label>

                  <div className="border-t border-slate-200 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (!showAdvancedRegex) {
                          setCustomRegex(
                            buildCodeRangeRegexString(
                              codePrefix,
                              minNum,
                              maxNum,
                              unlimitedMax,
                            ),
                          );
                        }
                        setShowAdvancedRegex((prev) => !prev);
                      }}
                      className="text-[11px] font-semibold text-[#0F3D75] hover:underline"
                    >
                      {showAdvancedRegex
                        ? 'Sembunyikan Mode Lanjutan (Regex)'
                        : 'Tampilkan Mode Lanjutan (Regex Teknis)'}
                    </button>
                    {showAdvancedRegex ? (
                      <input
                        type="text"
                        value={customRegex}
                        onChange={(e) => setCustomRegex(e.target.value)}
                        className={cn(
                          INPUT_BASE,
                          'mt-2 font-mono text-xs',
                          errors.pattern ? INPUT_ERROR : INPUT_OK,
                        )}
                      />
                    ) : null}
                  </div>
                </div>
              )}

              {standardKind === 'DUPLICATE_CHECK' && (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Metode Deteksi Duplikasi
                  </label>
                  <select
                    value={duplicateMode}
                    onChange={(e) => {
                      const val = e.target.value;
                      setDuplicateMode(val);
                      syncAutoDescription('DUPLICATE_CHECK', {
                        duplicateMode: val,
                      });
                    }}
                    className={cn(INPUT_BASE, INPUT_OK)}
                  >
                    <option value="STRICT_UNIQUE_NIB_AND_FUZZY_NAME">
                      Cek Keunikan NIB/NPWP &amp; Kemiripan Nama Entitas
                    </option>
                    <option value="STRICT_UNIQUE_CODE_ONLY">
                      Cek Keunikan Kode Identitas Saja
                    </option>
                  </select>
                </div>
              )}

              {standardKind === 'CUSTOM_REGEX' && (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Pola Ekspresi Reguler (RegExp)
                  </label>
                  <input
                    type="text"
                    value={customRegex}
                    onChange={(e) => setCustomRegex(e.target.value)}
                    placeholder="^K-(0[1-9]|[1-9][0-9]+)$"
                    className={cn(
                      INPUT_BASE,
                      'font-mono text-xs',
                      errors.pattern ? INPUT_ERROR : INPUT_OK,
                    )}
                  />
                </div>
              )}

              {errors.pattern ? (
                <p className="text-xs text-rose-600">{errors.pattern}</p>
              ) : null}
            </div>

            {/* Deskripsi Bahasa Bisnis */}
            <div>
              <label
                htmlFor={descId}
                className="mb-1 block text-xs font-semibold text-slate-700"
              >
                Penjelasan Aturan untuk Pengguna{' '}
                <span className="text-rose-600">*</span>
              </label>
              <textarea
                id={descId}
                rows={2}
                value={description}
                onChange={(e) => {
                  setDescEditedManually(true);
                  setDescription(e.target.value);
                  if (errors.description) {
                    setErrors((p) => ({ ...p, description: undefined }));
                  }
                }}
                placeholder="Ringkasan aturan yang mudah dipahami seluruh divisi..."
                className={cn(
                  INPUT_BASE,
                  'resize-y leading-relaxed',
                  errors.description ? INPUT_ERROR : INPUT_OK,
                )}
              />
              {errors.description ? (
                <p className="mt-1 text-xs text-rose-600">
                  {errors.description}
                </p>
              ) : null}
            </div>

            {/* Live Tester */}
            <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-4">
              <div className="flex items-center gap-2">
                <IconFlask className="h-4 w-4 text-[#0F3D75]" />
                <label
                  htmlFor={testerId}
                  className="text-xs font-bold text-[#0F3D75]"
                >
                  Uji Coba Aturan Langsung (Live Tester)
                </label>
              </div>
              <p className="mt-0.5 text-[11px] text-slate-600">
                Uji coba input sekarang sebelum menyimpan perubahan aturan.
              </p>
              <div className="mt-2.5 flex flex-col gap-2 sm:flex-row sm:items-center">
                <input
                  id={testerId}
                  type="text"
                  value={testInput}
                  onChange={(e) => setTestInput(e.target.value)}
                  placeholder={testerPlaceholder}
                  className={cn(INPUT_BASE, INPUT_OK, 'sm:flex-1')}
                />
                <div className="shrink-0">
                  {liveTestResult.state === 'idle' ? (
                    <span className="inline-flex items-center rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-500">
                      Menunggu input...
                    </span>
                  ) : liveTestResult.state === 'pass' ? (
                    <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700">
                      ✓ Lolos Validasi
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                      ✕ Ditolak oleh Aturan Ini
                    </span>
                  )}
                </div>
              </div>
              {liveTestResult.state !== 'idle' ? (
                <p
                  className={cn(
                    'mt-1.5 text-[11px] font-medium',
                    liveTestResult.state === 'pass'
                      ? 'text-emerald-700'
                      : 'text-rose-700',
                  )}
                >
                  {liveTestResult.detail}
                </p>
              ) : null}
            </div>
          </div>

          <div className="flex flex-col gap-3 border-t border-slate-200 bg-slate-50 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-slate-500">
              Ditetapkan oleh:{' '}
              <span className="font-semibold text-slate-800">{adminName}</span>{' '}
              (Divisi IT)
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={submitting}
                onClick={onClose}
                className={SECONDARY_BUTTON}
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={submitting}
                className={PRIMARY_BUTTON}
              >
                {submitting
                  ? 'Menyimpan...'
                  : mode === 'create'
                    ? 'Simpan Aturan Baru'
                    : 'Simpan Perubahan'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

/* ========================================================================== */
/* PANEL KANAN — REST API GATEWAY (PRATINJAU)                                 */
/* ========================================================================== */

function GatewayPreviewPanel({
  onOpenGatewayTab,
}: {
  onOpenGatewayTab?: (endpointId: GatewayEndpointId) => void;
}) {
  const [selected, setSelected] = useState<GatewayEndpointId>('locations');
  const [copiedId, setCopiedId] = useState<GatewayEndpointId | null>(null);

  useEffect(() => {
    if (!copiedId) return;
    const timer = window.setTimeout(() => setCopiedId(null), 1600);
    return () => window.clearTimeout(timer);
  }, [copiedId]);

  const selectedDef = GATEWAY_ENDPOINTS[selected];
  const resolvedPath = selectedDef.buildPath(selectedDef.previewParam ?? '');

  const tokens = useMemo(() => {
    const sample = buildSampleResponse(selected, selectedDef.previewParam);
    return tokenizeJson(JSON.stringify(sample.body, null, 2));
  }, [selected, selectedDef.previewParam]);

  const handleCopy = async (id: GatewayEndpointId) => {
    const def = GATEWAY_ENDPOINTS[id];
    const path = def.buildPath(def.previewParam ?? '');
    const ok = await copyToClipboard(`${window.location.origin}${path}`);
    if (ok) setCopiedId(id);
  };

  return (
    <section className="flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <h2 className="text-lg font-semibold text-slate-900">
        REST API Gateway (Read-Only JSON untuk SIER-09)
      </h2>
      <div className="mt-3">
        <span className="inline-flex max-w-full items-center gap-2 rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800 ring-1 ring-inset ring-emerald-200">
          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
          <span className="truncate">
            API Gateway Aktif • Terhubung ke Dashboard Kawasan (SIER-09)
          </span>
        </span>
      </div>

      <hr className="my-5 border-slate-200" />

      <p className="mb-2.5 text-sm font-medium text-slate-600">
        Endpoint Aktif (Read-Only)
      </p>
      <ul className="divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200">
        {GATEWAY_ORDER_TAB_KAMUS.map((id) => {
          const def = GATEWAY_ENDPOINTS[id];
          const isSelected = id === selected;
          return (
            <li
              key={id}
              className={cn(
                'flex items-center gap-2 pr-2 transition',
                isSelected
                  ? 'bg-blue-50/60'
                  : 'bg-slate-50/60 hover:bg-slate-100/70',
              )}
            >
              <button
                type="button"
                onClick={() => setSelected(id)}
                aria-pressed={isSelected}
                className={cn(
                  'flex min-w-0 flex-1 items-center gap-2 border-l-2 py-2.5 pl-3 text-left font-mono text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0F3D75]/40',
                  isSelected
                    ? 'border-[#0F3D75] text-[#0F3D75]'
                    : 'border-transparent text-slate-700',
                )}
              >
                <span className="shrink-0 font-semibold">{def.method}</span>
                <span className="truncate" title={def.templatePath}>
                  {def.templatePath}
                </span>
              </button>
              <span className="shrink-0 rounded-md bg-emerald-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200">
                200 OK
              </span>
              <button
                type="button"
                onClick={() => void handleCopy(id)}
                className="shrink-0 rounded-md p-1.5 text-slate-500 transition hover:bg-white hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3D75]/30"
                aria-label={`Salin URL ${def.templatePath}`}
                title={copiedId === id ? 'Tersalin!' : 'Salin URL endpoint'}
              >
                {copiedId === id ? (
                  <IconCheck className="h-3.5 w-3.5 text-emerald-600" />
                ) : (
                  <IconCopy className="h-3.5 w-3.5" />
                )}
              </button>
            </li>
          );
        })}
      </ul>

      <div className="mt-5 mb-2 flex items-center justify-between gap-3">
        <p className="text-sm font-medium text-slate-600">
          Pratinjau Payload JSON Langsung
        </p>
        <span className="shrink-0 font-mono text-xs text-slate-500">
          application/json
        </span>
      </div>
      <div
        className="mb-2 truncate rounded-lg bg-slate-100 px-3 py-1.5 font-mono text-[11px] text-slate-600"
        title={resolvedPath}
      >
        <span className="font-semibold text-slate-800">GET</span> {resolvedPath}
      </div>
      <pre className="max-h-[420px] overflow-auto rounded-xl bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-100">
        <code>
          {tokens.map((token, index) => (
            <span key={index} className={JSON_TOKEN_CLASS[token.kind]}>
              {token.text}
            </span>
          ))}
        </code>
      </pre>
      <p className="mt-2 flex items-start gap-1.5 text-xs text-slate-500">
        <IconShield className="mt-px h-3.5 w-3.5 text-slate-400" />
        Contoh payload sesuai struktur respons live REST API Gateway (Many-to-Many). Kolom Keuangan &amp; SDM tidak pernah diekspos.
      </p>

      {onOpenGatewayTab ? (
        <button
          type="button"
          onClick={() => onOpenGatewayTab(selected)}
          className="mt-4 inline-flex items-center justify-center gap-2 self-start rounded-lg border border-[#0F3D75]/20 bg-white px-3 py-2 text-sm font-semibold text-[#0F3D75] transition hover:bg-blue-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3D75]/30"
        >
          Uji endpoint ini di REST API Gateway
          <IconArrowRight className="h-4 w-4" />
        </button>
      ) : null}
    </section>
  );
}

/* ========================================================================== */
/* TAB KAMUS DATA DINAMIS (BAHASA BISNIS)                                     */
/* ========================================================================== */

export interface KamusDataTabProps {
  currentUser?: CurrentUser | null;
  onOpenGatewayTab?: (endpointId: GatewayEndpointId) => void;
}

export default function KamusDataTab({
  currentUser = null,
  onOpenGatewayTab,
}: KamusDataTabProps) {
  const [rules, setRules] = useState<ValidationRuleDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [modalState, setModalState] = useState<{
    mode: 'create' | 'edit';
    rule?: ValidationRuleDTO | null;
  } | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);

  const dismissToast = useCallback(() => setToast(null), []);
  const closeModal = useCallback(() => setModalState(null), []);

  const isItAdmin = currentUser?.role === 'IT_ADMIN';
  const adminName = currentUser?.full_name?.trim() || 'Administrator IT';

  const showToast = useCallback(
    (message: string, tone: ToastState['tone'] = 'success') => {
      setToast({ id: Date.now(), message, tone });
    },
    [],
  );

  const fetchRules = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await getValidationRules();
      setRules(data);
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : 'Gagal memuat konfigurasi Kamus Data dari server.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchRules();
  }, [fetchRules]);

  const stats = useMemo(
    () => ({
      total: rules.length,
      active: rules.filter((r) => r.is_active).length,
      locked: rules.filter((r) => r.is_locked).length,
    }),
    [rules],
  );

  const handleToggleActive = async (rule: ValidationRuleDTO) => {
    if (!isItAdmin || rule.is_locked) return;
    setTogglingId(rule.id);
    try {
      const updated = await updateValidationRule(rule.id, {
        is_active: !rule.is_active,
      });
      setRules((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item)),
      );
      showToast(
        updated.is_active
          ? `Aturan "${updated.name}" kembali aktif diterapkan.`
          : `Aturan "${updated.name}" dinonaktifkan sementara.`,
        updated.is_active ? 'success' : 'info',
      );
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : 'Gagal mengubah status aturan Kamus Data.',
        'error',
      );
    } finally {
      setTogglingId(null);
    }
  };

  const handleModalSaved = (
    saved: ValidationRuleDTO,
    mode: 'create' | 'edit',
  ) => {
    setRules((prev) =>
      mode === 'create'
        ? [...prev, saved]
        : prev.map((item) => (item.id === saved.id ? saved : item)),
    );
    setModalState(null);
    showToast(
      mode === 'create'
        ? `Aturan "${saved.name}" berhasil ditambahkan ke Kamus Data.`
        : `Aturan "${saved.name}" berhasil diperbarui dan langsung berlaku.`,
      'success',
    );
  };

  return (
    <>
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* ===== Panel kiri: Konfigurasi Kamus Data ===== */}
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm xl:col-span-7 xl:self-start min-w-0">
          <div className="flex flex-col gap-4 px-5 pt-5 pb-4 sm:flex-row sm:items-start sm:justify-between sm:px-6">
            <div className="min-w-0">
              <h2 className="text-lg font-semibold text-slate-900">
                Konfigurasi Kamus Data Standar
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Standar kualitas data yang otomatis menjaga konsistensi seluruh divisi saat impor &amp; input data.
              </p>
            </div>
            {isItAdmin ? (
              <button
                type="button"
                onClick={() => setModalState({ mode: 'create' })}
                className={cn(PRIMARY_BUTTON, 'shrink-0 self-start')}
              >
                <IconPlus className="h-4 w-4" />
                Tambah Aturan Baku
              </button>
            ) : (
              <span className="shrink-0 self-start rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-600">
                Mode Read-Only • Dikelola Divisi IT
              </span>
            )}
          </div>

          {loadError ? (
            <div className="mx-5 mb-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800 sm:mx-6">
              {loadError}
            </div>
          ) : null}

          <div className="w-full overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-y border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th scope="col" className="w-[30%] px-5 py-3 font-medium sm:px-6">
                    Aturan &amp; Target Data
                  </th>
                  <th scope="col" className="w-[44%] px-4 py-3 font-medium">
                    Standar &amp; Contoh Validasi
                  </th>
                  <th scope="col" className="w-[26%] px-5 py-3 text-right font-medium sm:px-6">
                    Status &amp; Aksi
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {loading ? (
                  <tr>
                    <td
                      colSpan={3}
                      className="px-6 py-10 text-center text-sm text-slate-500"
                    >
                      Memuat konfigurasi Kamus Data...
                    </td>
                  </tr>
                ) : rules.length === 0 ? (
                  <tr>
                    <td
                      colSpan={3}
                      className="px-6 py-10 text-center text-sm text-slate-500"
                    >
                      Belum ada aturan Kamus Data terdaftar.
                    </td>
                  </tr>
                ) : (
                  rules.map((rule) => {
                    const examples = buildConcreteExamples(rule);
                    const targetLabel = getFriendlyTargetLabel(
                      rule.target_schema,
                    );

                    return (
                      <tr
                        key={rule.id}
                        className={cn(
                          'align-top transition-colors',
                          rule.is_locked
                            ? 'bg-slate-50/80'
                            : 'bg-white hover:bg-slate-50/50',
                          !rule.is_active && !rule.is_locked && 'opacity-70',
                        )}
                      >
                        <td className="px-5 py-4 sm:px-6">
                          <div className="font-semibold text-slate-900 leading-snug">
                            {rule.name}
                          </div>
                          <span className="mt-1.5 inline-block rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-[#0F3D75] ring-1 ring-inset ring-blue-100">
                            {targetLabel}
                          </span>
                        </td>

                        <td className="px-4 py-4">
                          <p className="text-xs leading-relaxed text-slate-700 break-words">
                            {rule.description}
                          </p>
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            <span className="inline-flex items-center rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 ring-1 ring-inset ring-emerald-200">
                              ✓ Lolos: {examples.passLabel}
                            </span>
                            <span className="inline-flex items-center rounded-md bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-700 ring-1 ring-inset ring-rose-200">
                              ✕ Ditolak: {examples.failLabel}
                            </span>
                          </div>
                        </td>

                        <td className="px-5 py-4 text-right sm:px-6">
                          <div className="flex flex-col items-end gap-2">
                            {rule.is_locked ? (
                              <span
                                className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 ring-1 ring-inset ring-slate-200"
                                title="Aturan sistem terkunci dan tidak dapat dimatikan"
                              >
                                <IconLock className="h-3 w-3" />
                                Terkunci Sistem
                              </span>
                            ) : rule.is_active ? (
                              <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200">
                                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                                Aktif
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600 ring-1 ring-inset ring-slate-200">
                                <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
                                Nonaktif
                              </span>
                            )}

                            {isItAdmin && !rule.is_locked ? (
                              <div className="flex flex-wrap justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setModalState({ mode: 'edit', rule })
                                  }
                                  className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-[#0F3D75] transition hover:bg-blue-100"
                                >
                                  <IconEdit className="h-3 w-3" />
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  disabled={togglingId === rule.id}
                                  onClick={() => void handleToggleActive(rule)}
                                  className={cn(
                                    'inline-flex items-center rounded-md border px-2.5 py-1 text-xs font-semibold transition disabled:opacity-50',
                                    rule.is_active
                                      ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                                      : 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100',
                                  )}
                                >
                                  {togglingId === rule.id
                                    ? '...'
                                    : rule.is_active
                                      ? 'Nonaktifkan'
                                      : 'Aktifkan'}
                                </button>
                              </div>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-slate-200 bg-slate-50/60 px-5 py-3 text-xs text-slate-500 sm:px-6">
            <span>
              <span className="font-semibold text-slate-700">{stats.total}</span>{' '}
              aturan terdaftar
            </span>
            <span className="inline-flex items-center gap-1">
              <IconCheckCircle className="h-3.5 w-3.5 text-emerald-600" />
              <span className="font-semibold text-slate-700">{stats.active}</span>{' '}
              aktif
            </span>
            <span className="inline-flex items-center gap-1">
              <IconLock className="h-3.5 w-3.5 text-slate-400" />
              <span className="font-semibold text-slate-700">{stats.locked}</span>{' '}
              terkunci
            </span>
          </div>
        </section>

        {/* ===== Panel kanan: REST API Gateway ===== */}
        <div className="xl:col-span-5 min-w-0">
          <GatewayPreviewPanel onOpenGatewayTab={onOpenGatewayTab} />
        </div>
      </div>

      {modalState ? (
        <RuleFormModal
          mode={modalState.mode}
          initialRule={modalState.rule}
          adminName={adminName}
          onClose={closeModal}
          onSaved={handleModalSaved}
        />
      ) : null}

      <Toast toast={toast} onDismiss={dismissToast} />
    </>
  );
}
