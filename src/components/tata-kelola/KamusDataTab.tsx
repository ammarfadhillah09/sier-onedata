'use client';

/**
 * src/components/tata-kelola/KamusDataTab.tsx
 *
 * Layar 1 — Tab "1. Aturan Kamus Data"
 * Layar 2 — Modal "Tambah Aturan Standar Kamus Data"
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
  DEFAULT_VALIDATION_RULES,
  GATEWAY_ENDPOINTS,
  GATEWAY_ORDER_TAB_KAMUS,
  JSON_TOKEN_CLASS,
  RULE_ACTION_OPTIONS,
  RULE_TARGET_OPTIONS,
  VALIDATION_KIND_OPTIONS,
  buildSampleResponse,
  cn,
  copyToClipboard,
  createLocalId,
  tokenizeJson,
  type CurrentUser,
  type GatewayEndpointId,
  type RuleTarget,
  type RuleViolationAction,
  type ValidationKind,
  type ValidationRule,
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

function IconWarning(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M12 4l9 16H3l9-16z" />
      <path d="M12 10v4M12 17h.01" />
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
/* KONSTANTA GAYA                                                             */
/* ========================================================================== */

const PRIMARY_BUTTON =
  'inline-flex items-center justify-center gap-2 rounded-lg bg-[#0F3D75] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#0B2E59] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3D75]/40 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60';

const SECONDARY_BUTTON =
  'inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 shadow-sm transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3D75]/30 focus-visible:ring-offset-2';

const INPUT_BASE =
  'w-full rounded-lg border bg-white px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 shadow-sm transition focus:outline-none focus:ring-2';

const INPUT_OK = 'border-slate-200 focus:border-[#0F3D75] focus:ring-[#0F3D75]/15';
const INPUT_ERROR = 'border-rose-300 focus:border-rose-500 focus:ring-rose-500/15';

const PARAMETER_PLACEHOLDER: Record<ValidationKind, string> = {
  REGEX_REFERENCE: '^K-(0[1-9]|[1-9][0-9])$ (Contoh valid: K-01 s.d. K-99)',
  PREFIX_FORMAT: "Wajib diawali 'PT ', tolak imbuhan 'Cabang' / 'Tbk.' tanpa spasi",
  UNIQUE_FUZZY: 'Strict Unique Constraint + Fuzzy Name Check > 85%',
  BLOCK_SENSITIVE: 'Blokir kolom gaji, rekening & data SDM dari impor dan API',
};

const GUIDANCE_PLACEHOLDER =
  'Kode kavling wajib diawali huruf kapital K- diikuti 2 hingga 3 digit nomor urut resmi kawasan.';

/* ========================================================================== */
/* TOAST                                                                      */
/* ========================================================================== */

interface ToastState {
  id: number;
  tone: 'success' | 'info';
  message: string;
}

function Toast({ toast, onDismiss }: { toast: ToastState | null; onDismiss: () => void }) {
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(onDismiss, 3800);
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
            toast.tone === 'success' ? 'border-emerald-200' : 'border-slate-200',
          )}
        >
          <span
            className={cn(
              'mt-0.5 flex h-6 w-6 items-center justify-center rounded-full',
              toast.tone === 'success' ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-100 text-slate-600',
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
/* KONTROL STATUS ATURAN                                                      */
/* ========================================================================== */

function RuleStatusControl({
  rule,
  onToggle,
}: {
  rule: ValidationRule;
  onToggle: (id: string) => void;
}) {
  if (rule.locked) {
    return (
      <span
        className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600 ring-1 ring-inset ring-slate-200"
        title="Aturan sistem terkunci dan tidak dapat dimatikan"
      >
        <IconLock className="h-3.5 w-3.5" />
        Locked ON
      </span>
    );
  }

  return (
    <button
      type="button"
      role="switch"
      aria-checked={rule.enabled}
      aria-label={`${rule.enabled ? 'Matikan' : 'Aktifkan'} aturan ${rule.name}`}
      onClick={() => onToggle(rule.id)}
      className={cn(
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3D75]/40',
        rule.enabled
          ? 'bg-emerald-50 text-emerald-700 ring-emerald-200 hover:bg-emerald-100'
          : 'bg-slate-100 text-slate-500 ring-slate-200 hover:bg-slate-200',
      )}
    >
      <span
        className={cn('h-1.5 w-1.5 rounded-full', rule.enabled ? 'bg-emerald-500' : 'bg-slate-400')}
      />
      {rule.enabled ? 'ON' : 'OFF'}
    </button>
  );
}

/* ========================================================================== */
/* LAYAR 2 — MODAL TAMBAH ATURAN                                              */
/* ========================================================================== */

interface AddRuleModalProps {
  adminName: string;
  existingNames: readonly string[];
  onClose: () => void;
  onSubmit: (rule: ValidationRule) => void;
}

type FormErrors = Partial<Record<'name' | 'parameter', string>>;

function AddRuleModal({ adminName, existingNames, onClose, onSubmit }: AddRuleModalProps) {
  const titleId = useId();
  const descId = useId();
  const nameId = useId();
  const targetId = useId();
  const kindId = useId();
  const parameterId = useId();
  const guidanceId = useId();
  const nameInputRef = useRef<HTMLInputElement>(null);

  const [name, setName] = useState('');
  const [target, setTarget] = useState<RuleTarget>('master_lokasi.kode_kavling');
  const [kind, setKind] = useState<ValidationKind>('REGEX_REFERENCE');
  const [parameter, setParameter] = useState('');
  const [action, setAction] = useState<RuleViolationAction>('HOLD_AND_NOTIFY');
  const [guidance, setGuidance] = useState('');
  const [errors, setErrors] = useState<FormErrors>({});

  useEffect(() => {
    nameInputRef.current?.focus();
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

  const handleKindChange = (value: ValidationKind) => {
    setKind(value);
    if (value === 'BLOCK_SENSITIVE') setTarget('Sistem Global');
    setErrors((prev) => ({ ...prev, parameter: undefined }));
  };

  const validate = (): FormErrors => {
    const next: FormErrors = {};
    const trimmedName = name.trim();
    const trimmedParameter = parameter.trim();

    if (trimmedName.length < 3) {
      next.name = 'Isi nama kategori aturan (minimal 3 karakter).';
    } else if (existingNames.some((n) => n.toLowerCase() === trimmedName.toLowerCase())) {
      next.name = 'Nama aturan ini sudah ada di Kamus Data. Gunakan nama lain.';
    }

    if (!trimmedParameter) {
      next.parameter = 'Isi nilai baku atau pola regex yang akan diperiksa.';
    } else if (kind === 'REGEX_REFERENCE') {
      const pattern = trimmedParameter.replace(/^regex:\s*/i, '').split(/\s+/)[0] ?? '';
      try {
        // Validasi bahwa pola dapat dikompilasi sebelum disimpan.
        new RegExp(pattern);
      } catch {
        next.parameter = `Pola regex "${pattern}" tidak valid. Periksa tanda kurung dan karakter escape.`;
      }
    }
    return next;
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextErrors = validate();
    setErrors(nextErrors);
    if (nextErrors.name || nextErrors.parameter) return;

    const trimmedParameter = parameter.trim();
    const displayParameter =
      kind === 'REGEX_REFERENCE' && !/^regex:/i.test(trimmedParameter)
        ? `Regex: ${trimmedParameter}`
        : trimmedParameter;

    onSubmit({
      id: createLocalId('rule'),
      name: name.trim(),
      target,
      kind,
      parameter: displayParameter,
      action,
      guidance: guidance.trim(),
      enabled: true,
      locked: kind === 'BLOCK_SENSITIVE',
      isCustom: true,
      createdBy: adminName,
      createdAt: new Date().toISOString(),
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        className="flex max-h-[calc(100vh-2rem)] w-full max-w-xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-slate-200"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-5">
          <div className="min-w-0">
            <h2 id={titleId} className="text-lg font-semibold text-slate-900">
              Tambah Aturan Standar Kamus Data
            </h2>
            <p id={descId} className="mt-1 text-sm text-slate-500">
              Aturan baru akan langsung diterapkan pada mesin Validation &amp; Conflict Gate.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3D75]/30"
            aria-label="Tutup modal"
          >
            <IconClose className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="flex min-h-0 flex-1 flex-col">
          {/* Body */}
          <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
            {/* Nama kategori */}
            <div>
              <label htmlFor={nameId} className="mb-1.5 block text-sm font-medium text-slate-800">
                Nama Kategori Aturan
              </label>
              <input
                ref={nameInputRef}
                id={nameId}
                type="text"
                value={name}
                onChange={(event) => {
                  setName(event.target.value);
                  if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
                }}
                placeholder="Format Kode Kavling Kawasan (SIER & PIER)"
                aria-invalid={Boolean(errors.name)}
                aria-describedby={errors.name ? `${nameId}-error` : undefined}
                className={cn(INPUT_BASE, errors.name ? INPUT_ERROR : INPUT_OK)}
              />
              {errors.name ? (
                <p id={`${nameId}-error`} className="mt-1.5 text-xs text-rose-600">
                  {errors.name}
                </p>
              ) : null}
            </div>

            {/* Target & Jenis */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="min-w-0">
                <label htmlFor={targetId} className="mb-1.5 block text-sm font-medium text-slate-800">
                  Target Tabel &amp; Kolom Skema
                </label>
                <div className="relative">
                  <select
                    id={targetId}
                    value={target}
                    onChange={(event) => setTarget(event.target.value as RuleTarget)}
                    className={cn(
                      INPUT_BASE,
                      INPUT_OK,
                      'appearance-none truncate pr-9 font-mono text-[13px] text-[#0F3D75]',
                    )}
                  >
                    {RULE_TARGET_OPTIONS.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                  <IconChevronDown className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-slate-500" />
                </div>
              </div>

              <div className="min-w-0">
                <label htmlFor={kindId} className="mb-1.5 block text-sm font-medium text-slate-800">
                  Jenis Validasi
                </label>
                <div className="relative">
                  <select
                    id={kindId}
                    value={kind}
                    onChange={(event) => handleKindChange(event.target.value as ValidationKind)}
                    className={cn(INPUT_BASE, INPUT_OK, 'appearance-none truncate pr-9')}
                  >
                    {VALIDATION_KIND_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                  <IconChevronDown className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-slate-500" />
                </div>
              </div>
            </div>

            {/* Nilai baku / regex */}
            <div>
              <label htmlFor={parameterId} className="mb-1.5 block text-sm font-medium text-slate-800">
                Nilai Baku / Pola Regex
              </label>
              <input
                id={parameterId}
                type="text"
                value={parameter}
                onChange={(event) => {
                  setParameter(event.target.value);
                  if (errors.parameter) setErrors((prev) => ({ ...prev, parameter: undefined }));
                }}
                placeholder={PARAMETER_PLACEHOLDER[kind]}
                spellCheck={false}
                aria-invalid={Boolean(errors.parameter)}
                aria-describedby={errors.parameter ? `${parameterId}-error` : `${parameterId}-hint`}
                className={cn(
                  INPUT_BASE,
                  errors.parameter ? INPUT_ERROR : INPUT_OK,
                  'bg-slate-50 font-mono text-[13px]',
                )}
              />
              {errors.parameter ? (
                <p id={`${parameterId}-error`} className="mt-1.5 text-xs text-rose-600">
                  {errors.parameter}
                </p>
              ) : (
                <p id={`${parameterId}-hint`} className="mt-1.5 text-xs text-slate-500">
                  {kind === 'REGEX_REFERENCE'
                    ? 'Pola regex ditulis di awal; keterangan contoh di belakangnya boleh ditambahkan setelah spasi.'
                    : kind === 'BLOCK_SENSITIVE'
                      ? 'Aturan blokir kolom sensitif otomatis terkunci (Locked ON) setelah disimpan.'
                      : 'Tuliskan parameter yang akan dibaca mesin validasi.'}
                </p>
              )}
            </div>

            {/* Tindakan */}
            <fieldset>
              <legend className="mb-2 block text-sm font-medium text-slate-800">
                Tindakan Jika Tidak Sesuai
              </legend>
              <div className="space-y-2.5">
                {RULE_ACTION_OPTIONS.map((option) => {
                  const checked = action === option.value;
                  return (
                    <label
                      key={option.value}
                      className={cn(
                        'flex cursor-pointer items-center gap-3 rounded-lg border px-4 py-3 text-sm transition',
                        checked
                          ? 'border-[#0F3D75] bg-blue-50/40 font-medium text-slate-900 ring-1 ring-[#0F3D75]'
                          : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50',
                      )}
                    >
                      <input
                        type="radio"
                        name="rule-action"
                        value={option.value}
                        checked={checked}
                        onChange={() => setAction(option.value)}
                        className="h-4 w-4 shrink-0 accent-[#0F3D75]"
                      />
                      <span className="leading-snug">{option.label}</span>
                    </label>
                  );
                })}
              </div>
            </fieldset>

            {/* Keterangan */}
            <div>
              <label htmlFor={guidanceId} className="mb-1.5 block text-sm font-medium text-slate-800">
                Keterangan Panduan untuk PIC
              </label>
              <textarea
                id={guidanceId}
                value={guidance}
                onChange={(event) => setGuidance(event.target.value)}
                rows={3}
                placeholder={GUIDANCE_PLACEHOLDER}
                className={cn(INPUT_BASE, INPUT_OK, 'resize-y leading-relaxed')}
              />
            </div>
          </div>

          {/* Footer */}
          <div className="flex flex-col gap-3 border-t border-slate-200 bg-slate-50 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-slate-500">
              Ditetapkan oleh: <span className="font-semibold text-slate-800">{adminName}</span>{' '}
              (Divisi IT)
            </p>
            <div className="flex items-center justify-end gap-2">
              <button type="button" onClick={onClose} className={SECONDARY_BUTTON}>
                Batal
              </button>
              <button type="submit" className={PRIMARY_BUTTON}>
                Simpan Aturan ke Kamus Data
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

      <p className="mb-2.5 text-sm font-medium text-slate-600">Endpoint Aktif (Read-Only)</p>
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
                  isSelected ? 'border-[#0F3D75] text-[#0F3D75]' : 'border-transparent text-slate-700',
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
        <p className="text-sm font-medium text-slate-600">Pratinjau Payload JSON Langsung</p>
        <span className="shrink-0 font-mono text-xs text-slate-500">application/json</span>
      </div>
      <div className="mb-2 truncate rounded-lg bg-slate-100 px-3 py-1.5 font-mono text-[11px] text-slate-600" title={resolvedPath}>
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
/* LAYAR 1 — TAB ATURAN KAMUS DATA                                            */
/* ========================================================================== */

export interface KamusDataTabProps {
  /** Profil dari GET /api/auth/me (nama dipakai di footer modal). */
  currentUser?: CurrentUser | null;
  /** Aturan awal; default = 4 aturan baku dari types.ts. */
  initialRules?: readonly ValidationRule[];
  /** Dipanggil setiap daftar aturan berubah (opsional, untuk mengangkat state ke page). */
  onRulesChange?: (rules: ValidationRule[]) => void;
  /** Tombol cepat ke Tab 3 dengan endpoint yang sedang dipratinjau. */
  onOpenGatewayTab?: (endpointId: GatewayEndpointId) => void;
}

export default function KamusDataTab({
  currentUser = null,
  initialRules,
  onRulesChange,
  onOpenGatewayTab,
}: KamusDataTabProps) {
  const [rules, setRules] = useState<ValidationRule[]>(() =>
    (initialRules ?? DEFAULT_VALIDATION_RULES).map((rule) => ({ ...rule })),
  );
  const [isModalOpen, setModalOpen] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  const dismissToast = useCallback(() => setToast(null), []);
  const closeModal = useCallback(() => setModalOpen(false), []);

  const adminName = currentUser?.full_name?.trim() || 'Administrator IT';

  const stats = useMemo(
    () => ({
      total: rules.length,
      active: rules.filter((rule) => rule.enabled).length,
      locked: rules.filter((rule) => rule.locked).length,
    }),
    [rules],
  );

  const commitRules = (next: ValidationRule[]) => {
    setRules(next);
    onRulesChange?.(next);
  };

  const showToast = (message: string, tone: ToastState['tone'] = 'success') => {
    setToast({ id: Date.now(), message, tone });
  };

  const handleToggle = (id: string) => {
    const target = rules.find((rule) => rule.id === id);
    if (!target || target.locked) return;
    const nextEnabled = !target.enabled;
    commitRules(rules.map((rule) => (rule.id === id ? { ...rule, enabled: nextEnabled } : rule)));
    showToast(
      nextEnabled
        ? `Aturan "${target.name}" diaktifkan di Validation & Conflict Gate.`
        : `Aturan "${target.name}" dimatikan sementara.`,
      nextEnabled ? 'success' : 'info',
    );
  };

  const handleAddRule = (rule: ValidationRule) => {
    commitRules([...rules, rule]);
    setModalOpen(false);
    showToast(`Aturan "${rule.name}" tersimpan dan langsung diterapkan pada Validation & Conflict Gate.`);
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
                Aturan baku yang dijalankan otomatis pada Validation &amp; Conflict Gate.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className={cn(PRIMARY_BUTTON, 'shrink-0 self-start')}
            >
              <IconPlus className="h-4 w-4" />
              Tambah Aturan Baku
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-y border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th scope="col" className="w-[38%] px-5 py-3 font-medium sm:px-6">
                    Aturan &amp; Target Skema
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Parameter Validasi
                  </th>
                  <th scope="col" className="w-32 px-5 py-3 text-right font-medium sm:px-6">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {rules.map((rule) => {
                  const actionLabel =
                    RULE_ACTION_OPTIONS.find((option) => option.value === rule.action)?.shortLabel ?? '';
                  return (
                    <tr
                      key={rule.id}
                      className={cn(
                        'align-top transition-colors',
                        rule.locked ? 'bg-slate-50/80' : 'bg-white hover:bg-slate-50/50',
                        !rule.enabled && !rule.locked && 'opacity-70',
                      )}
                    >
                      <td className="px-5 py-4 sm:px-6">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-slate-900">{rule.name}</span>
                          {rule.isCustom ? (
                            <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-[#0F3D75] ring-1 ring-inset ring-blue-200">
                              Baru
                            </span>
                          ) : null}
                        </div>
                        <p
                          className={cn(
                            'mt-1 font-mono text-xs break-all',
                            rule.target === 'Sistem Global' ? 'text-slate-500' : 'text-[#0F3D75]',
                          )}
                        >
                          {rule.target}
                        </p>
                      </td>
                      <td className="px-4 py-4">
                        <p
                          className={cn(
                            'leading-relaxed text-slate-700 break-words',
                            rule.kind === 'REGEX_REFERENCE' && 'font-mono text-xs',
                          )}
                        >
                          {rule.parameter}
                        </p>
                        {rule.isCustom ? (
                          <div className="mt-2 space-y-1">
                            <span
                              className={cn(
                                'inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium ring-1 ring-inset',
                                rule.action === 'AUTO_REJECT'
                                  ? 'bg-rose-50 text-rose-700 ring-rose-200'
                                  : 'bg-amber-50 text-amber-800 ring-amber-200',
                              )}
                            >
                              <IconWarning className="h-3 w-3" />
                              {actionLabel}
                            </span>
                            {rule.guidance ? (
                              <p className="line-clamp-2 text-xs text-slate-500" title={rule.guidance}>
                                {rule.guidance}
                              </p>
                            ) : null}
                          </div>
                        ) : null}
                      </td>
                      <td className="px-5 py-4 text-right sm:px-6">
                        <RuleStatusControl rule={rule} onToggle={handleToggle} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-slate-200 bg-slate-50/60 px-5 py-3 text-xs text-slate-500 sm:px-6">
            <span>
              <span className="font-semibold text-slate-700">{stats.total}</span> aturan terdaftar
            </span>
            <span className="inline-flex items-center gap-1">
              <IconCheckCircle className="h-3.5 w-3.5 text-emerald-600" />
              <span className="font-semibold text-slate-700">{stats.active}</span> aktif
            </span>
            <span className="inline-flex items-center gap-1">
              <IconLock className="h-3.5 w-3.5 text-slate-400" />
              <span className="font-semibold text-slate-700">{stats.locked}</span> terkunci
            </span>
          </div>
        </section>

        {/* ===== Panel kanan: REST API Gateway ===== */}
        <div className="xl:col-span-5">
          <GatewayPreviewPanel onOpenGatewayTab={onOpenGatewayTab} />
        </div>
      </div>

      {isModalOpen ? (
        <AddRuleModal
          adminName={adminName}
          existingNames={rules.map((rule) => rule.name)}
          onClose={closeModal}
          onSubmit={handleAddRule}
        />
      ) : null}

      <Toast toast={toast} onDismiss={dismissToast} />
    </>
  );
}
