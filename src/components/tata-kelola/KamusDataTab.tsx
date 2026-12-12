'use client';

/**
 * src/components/tata-kelola/KamusDataTab.tsx
 *
 * Tab "1. Aturan Kamus Data" — CRUD dinamis Validation Rules Engine terhubung
 * ke /api/validation-rules dan /api/validation-rules/[id], serta pratinjau
 * REST API Gateway.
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
  RULE_TARGET_OPTIONS,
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

/* ========================================================================== */
/* KONSTANTA GAYA & OPSI                                                      */
/* ========================================================================== */

const PRIMARY_BUTTON =
  'inline-flex items-center justify-center gap-2 rounded-lg bg-[#0F3D75] px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-[#0B2E59] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3D75]/40 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60';

const SECONDARY_BUTTON =
  'inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-800 shadow-sm transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3D75]/30 focus-visible:ring-offset-2';

const INPUT_BASE =
  'w-full rounded-lg border bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 shadow-sm transition focus:outline-none focus:ring-2';

const INPUT_OK = 'border-slate-200 focus:border-[#0F3D75] focus:ring-[#0F3D75]/15';
const INPUT_ERROR = 'border-rose-300 focus:border-rose-500 focus:ring-rose-500/15';

const RULE_TYPE_OPTIONS: ReadonlyArray<{
  value: ValidationRuleType;
  label: string;
  placeholder: string;
}> = [
  {
    value: 'REGEX',
    label: 'Pola RegExp (REGEX)',
    placeholder: '^K-(0[1-9]|[1-9][0-9]+)$',
  },
  {
    value: 'PREFIX',
    label: 'Validasi Awalan (PREFIX)',
    placeholder: '^PT\\s+',
  },
  {
    value: 'DUPLICATE_CHECK',
    label: 'Cek Duplikasi (DUPLICATE_CHECK)',
    placeholder: 'STRICT_UNIQUE_NIB_AND_FUZZY_NAME',
  },
  {
    value: 'SYSTEM_LOCK',
    label: 'Kunci Keamanan Sistem (SYSTEM_LOCK)',
    placeholder: 'BLOCK_SENSITIVE_FINANCE_HR',
  },
];

/* ========================================================================== */
/* TOAST                                                                      */
/* ========================================================================== */

interface ToastState {
  id: number;
  tone: 'success' | 'info' | 'error';
  message: string;
}

function Toast({ toast, onDismiss }: { toast: ToastState | null; onDismiss: () => void }) {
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
/* MODAL TAMBAH / EDIT ATURAN KAMUS DATA                                      */
/* ========================================================================== */

interface RuleModalProps {
  mode: 'create' | 'edit';
  initialRule?: ValidationRuleDTO | null;
  adminName: string;
  onClose: () => void;
  onSaved: (saved: ValidationRuleDTO, mode: 'create' | 'edit') => void;
}

type FormErrors = Partial<
  Record<'code' | 'name' | 'target_schema' | 'pattern' | 'description', string>
>;

function RuleFormModal({
  mode,
  initialRule,
  adminName,
  onClose,
  onSaved,
}: RuleModalProps) {
  const titleId = useId();
  const codeId = useId();
  const nameId = useId();
  const targetId = useId();
  const typeId = useId();
  const patternId = useId();
  const descId = useId();
  const firstInputRef = useRef<HTMLInputElement>(null);

  const [code, setCode] = useState(initialRule?.code ?? '');
  const [name, setName] = useState(initialRule?.name ?? '');
  const [targetSchema, setTargetSchema] = useState(
    initialRule?.target_schema ?? 'master_lokasi.kode_kavling',
  );
  const [ruleType, setRuleType] = useState<ValidationRuleType>(
    initialRule?.rule_type ?? 'REGEX',
  );
  const [pattern, setPattern] = useState(initialRule?.pattern ?? '');
  const [description, setDescription] = useState(initialRule?.description ?? '');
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

  const validate = (): boolean => {
    const nextErrors: FormErrors = {};
    if (mode === 'create' && !code.trim()) {
      nextErrors.code = 'Kode aturan wajib diisi (mis. KAVLING_FORMAT).';
    }
    if (!name.trim()) {
      nextErrors.name = 'Nama aturan wajib diisi.';
    }
    if (!targetSchema.trim()) {
      nextErrors.target_schema = 'Target skema wajib diisi.';
    }
    if (!pattern.trim()) {
      nextErrors.pattern = 'Pola / parameter validasi wajib diisi.';
    } else if (ruleType === 'REGEX') {
      try {
        new RegExp(pattern.trim());
      } catch (err) {
        nextErrors.pattern = `Sintaks RegExp tidak valid: ${
          err instanceof Error ? err.message : 'periksa kembali pola Anda.'
        }`;
      }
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
        const created = await createValidationRule({
          code: code.trim().toUpperCase().replace(/\s+/g, '_'),
          name: name.trim(),
          target_schema: targetSchema.trim(),
          rule_type: ruleType,
          pattern: pattern.trim(),
          description: description.trim(),
          is_active: true,
        });
        onSaved(created, 'create');
      } else if (initialRule) {
        const updated = await updateValidationRule(initialRule.id, {
          name: name.trim(),
          target_schema: targetSchema.trim(),
          rule_type: ruleType,
          pattern: pattern.trim(),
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

  const currentTypeOption = RULE_TYPE_OPTIONS.find((o) => o.value === ruleType);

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
      <div className="w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div>
            <h2 id={titleId} className="text-base font-bold text-slate-900">
              {mode === 'create'
                ? 'Tambah Aturan Standar Kamus Data'
                : `Edit Aturan: ${initialRule?.code}`}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Perubahan langsung tersimpan ke PostgreSQL dan berlaku pada validator impor Excel.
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
          <div className="max-h-[70vh] space-y-4 overflow-y-auto px-6 py-5">
            {serverError ? (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
                {serverError}
              </div>
            ) : null}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor={codeId}
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Kode Aturan <span className="text-rose-600">*</span>
                </label>
                <input
                  ref={mode === 'create' ? firstInputRef : undefined}
                  id={codeId}
                  type="text"
                  value={code}
                  disabled={mode === 'edit'}
                  onChange={(e) => {
                    setCode(e.target.value.toUpperCase());
                    if (errors.code) setErrors((p) => ({ ...p, code: undefined }));
                  }}
                  placeholder="KAVLING_ZONE_FORMAT"
                  className={cn(
                    INPUT_BASE,
                    'font-mono text-xs',
                    mode === 'edit' && 'bg-slate-100 text-slate-500',
                    errors.code ? INPUT_ERROR : INPUT_OK,
                  )}
                />
                {errors.code ? (
                  <p className="mt-1 text-xs text-rose-600">{errors.code}</p>
                ) : null}
              </div>

              <div>
                <label
                  htmlFor={typeId}
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Tipe Aturan
                </label>
                <div className="relative">
                  <select
                    id={typeId}
                    value={ruleType}
                    onChange={(e) =>
                      setRuleType(e.target.value as ValidationRuleType)
                    }
                    className={cn(INPUT_BASE, INPUT_OK, 'appearance-none pr-9')}
                  >
                    {RULE_TYPE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <IconChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                </div>
              </div>
            </div>

            <div>
              <label
                htmlFor={nameId}
                className="mb-1 block text-xs font-semibold text-slate-700"
              >
                Nama Aturan <span className="text-rose-600">*</span>
              </label>
              <input
                ref={mode === 'edit' ? firstInputRef : undefined}
                id={nameId}
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (errors.name) setErrors((p) => ({ ...p, name: undefined }));
                }}
                placeholder="Format Kode Kavling Baku"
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
                Target Skema / Kolom <span className="text-rose-600">*</span>
              </label>
              <input
                id={targetId}
                type="text"
                list="target-schema-suggestions"
                value={targetSchema}
                onChange={(e) => {
                  setTargetSchema(e.target.value);
                  if (errors.target_schema) {
                    setErrors((p) => ({ ...p, target_schema: undefined }));
                  }
                }}
                placeholder="master_lokasi.kode_kavling"
                className={cn(
                  INPUT_BASE,
                  'font-mono text-xs',
                  errors.target_schema ? INPUT_ERROR : INPUT_OK,
                )}
              />
              <datalist id="target-schema-suggestions">
                {RULE_TARGET_OPTIONS.map((opt) => (
                  <option key={opt} value={opt} />
                ))}
              </datalist>
              {errors.target_schema ? (
                <p className="mt-1 text-xs text-rose-600">{errors.target_schema}</p>
              ) : null}
            </div>

            <div>
              <label
                htmlFor={patternId}
                className="mb-1 block text-xs font-semibold text-slate-700"
              >
                Pola / Parameter Validasi <span className="text-rose-600">*</span>
              </label>
              <input
                id={patternId}
                type="text"
                value={pattern}
                onChange={(e) => {
                  setPattern(e.target.value);
                  if (errors.pattern) {
                    setErrors((p) => ({ ...p, pattern: undefined }));
                  }
                }}
                placeholder={currentTypeOption?.placeholder ?? '^K-(0[1-9]|[1-9][0-9]+)$'}
                className={cn(
                  INPUT_BASE,
                  'font-mono text-xs',
                  errors.pattern ? INPUT_ERROR : INPUT_OK,
                )}
              />
              {errors.pattern ? (
                <p className="mt-1 text-xs text-rose-600">{errors.pattern}</p>
              ) : null}
            </div>

            <div>
              <label
                htmlFor={descId}
                className="mb-1 block text-xs font-semibold text-slate-700"
              >
                Deskripsi &amp; Panduan Operasional{' '}
                <span className="text-rose-600">*</span>
              </label>
              <textarea
                id={descId}
                rows={3}
                value={description}
                onChange={(e) => {
                  setDescription(e.target.value);
                  if (errors.description) {
                    setErrors((p) => ({ ...p, description: undefined }));
                  }
                }}
                placeholder="Jelaskan kriteria validasi yang harus dipenuhi oleh PIC divisi..."
                className={cn(
                  INPUT_BASE,
                  'resize-y leading-relaxed',
                  errors.description ? INPUT_ERROR : INPUT_OK,
                )}
              />
              {errors.description ? (
                <p className="mt-1 text-xs text-rose-600">{errors.description}</p>
              ) : null}
            </div>
          </div>

          <div className="flex flex-col gap-3 border-t border-slate-200 bg-slate-50 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-slate-500">
              Ditetapkan oleh:{' '}
              <span className="font-semibold text-slate-800">{adminName}</span> (Divisi IT)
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
                isSelected ? 'bg-blue-50/60' : 'bg-slate-50/60 hover:bg-slate-100/70',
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
/* TAB KAMUS DATA DINAMIS                                                     */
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
          ? `Aturan "${updated.name}" diaktifkan kembali di Validation Rules Engine.`
          : `Aturan "${updated.name}" dinonaktifkan sementara (soft-delete).`,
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
        ? `Aturan "${saved.name}" (${saved.code}) berhasil ditambahkan.`
        : `Aturan "${saved.name}" berhasil diperbarui dan langsung berlaku.`,
      'success',
    );
  };

  return (
    <>
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* ===== Panel kiri: Konfigurasi Kamus Data ===== */}
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm xl:col-span-7 xl:self-start">
          <div className="flex flex-col gap-4 px-5 pt-5 pb-4 sm:flex-row sm:items-start sm:justify-between sm:px-6">
            <div className="min-w-0">
              <h2 className="text-lg font-semibold text-slate-900">
                Konfigurasi Kamus Data Standar (Validation Rules)
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Aturan baku dinamis dari database yang dievaluasi pada validator impor Excel &amp; Gate.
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

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-y border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th scope="col" className="px-5 py-3 font-medium sm:px-6">
                    Aturan &amp; Target Skema
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Pola / Parameter
                  </th>
                  <th scope="col" className="w-28 px-4 py-3 font-medium">
                    Status
                  </th>
                  <th scope="col" className="w-40 px-5 py-3 text-right font-medium sm:px-6">
                    Aksi
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {loading ? (
                  <tr>
                    <td
                      colSpan={4}
                      className="px-6 py-10 text-center text-sm text-slate-500"
                    >
                      Memuat aturan Kamus Data dari PostgreSQL...
                    </td>
                  </tr>
                ) : rules.length === 0 ? (
                  <tr>
                    <td
                      colSpan={4}
                      className="px-6 py-10 text-center text-sm text-slate-500"
                    >
                      Belum ada aturan Kamus Data terdaftar.
                    </td>
                  </tr>
                ) : (
                  rules.map((rule) => (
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
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-slate-900">
                            {rule.name}
                          </span>
                        </div>
                        <p className="mt-0.5 font-mono text-[11px] font-semibold text-slate-500">
                          {rule.code} &bull; {rule.rule_type}
                        </p>
                        <p
                          className={cn(
                            'mt-1 font-mono text-xs break-all',
                            rule.target_schema === 'Sistem Global'
                              ? 'text-slate-500'
                              : 'text-[#0F3D75]',
                          )}
                        >
                          {rule.target_schema}
                        </p>
                      </td>
                      <td className="px-4 py-4">
                        <p className="font-mono text-xs font-medium text-slate-800 break-all">
                          {rule.pattern}
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-slate-500 break-words">
                          {rule.description}
                        </p>
                      </td>
                      <td className="px-4 py-4 whitespace-nowrap">
                        {rule.is_locked ? (
                          <span
                            className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 ring-1 ring-inset ring-slate-200"
                            title="Aturan sistem terkunci dan tidak dapat dimatikan"
                          >
                            <IconLock className="h-3 w-3" />
                            Terkunci
                          </span>
                        ) : rule.is_active ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                            Aktif
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600 ring-1 ring-inset ring-slate-200">
                            <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
                            Nonaktif
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-4 text-right whitespace-nowrap sm:px-6">
                        {!isItAdmin ? (
                          <span className="text-xs text-slate-400">Read-Only</span>
                        ) : rule.is_locked ? (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-400">
                            <IconLock className="h-3.5 w-3.5" />
                            Sistem
                          </span>
                        ) : (
                          <div className="inline-flex items-center justify-end gap-1.5">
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
                        )}
                      </td>
                    </tr>
                  ))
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
        <div className="xl:col-span-5">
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
