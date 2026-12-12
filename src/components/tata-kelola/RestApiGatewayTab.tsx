'use client';

/**
 * src/components/tata-kelola/RestApiGatewayTab.tsx
 *
 * Layar 5 — Tab "3. REST API Gateway (JSON)"
 * - Kredensial integrasi (API Key) yang dapat ditempel dari REST_API_KEY (.env / Vercel)
 * - Live tester GET /api/v1/* dengan header x-api-key + pengukuran latensi
 * - Mode "Gunakan Data Contoh Offline" bila API Key belum tersedia
 */

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type SVGProps,
} from 'react';
import {
  GATEWAY_ENDPOINTS,
  GATEWAY_ORDER_TAB_TESTER,
  JSON_TOKEN_CLASS,
  KAVLING_PATTERN,
  buildSampleResponse,
  callGatewayEndpoint,
  cn,
  copyToClipboard,
  getHttpStatusText,
  getHttpStatusTone,
  tokenizeJson,
  type GatewayEndpointId,
  type HttpStatusTone,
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

function IconKey(props: IconProps) {
  return (
    <IconBase {...props}>
      <circle cx="8" cy="15" r="4" />
      <path d="M11 12l8-8M16 7l2 2M14 9l2 2" />
    </IconBase>
  );
}

function IconEye(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
      <circle cx="12" cy="12" r="2.8" />
    </IconBase>
  );
}

function IconEyeOff(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M4 4l16 16" />
      <path d="M10.6 6.1A9.6 9.6 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a17 17 0 0 1-3 3.8" />
      <path d="M6.3 7.6A16.6 16.6 0 0 0 2.5 12S6 18.5 12 18.5c1.6 0 3-.4 4.2-1" />
      <path d="M9.9 10a2.8 2.8 0 0 0 4 4" />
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

function IconRotate(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M20 11a8 8 0 0 0-14.6-4.5L4 8" />
      <path d="M4 4v4h4" />
      <path d="M4 13a8 8 0 0 0 14.6 4.5L20 16" />
      <path d="M20 20v-4h-4" />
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

function IconPlay(props: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
      className={cn('h-4 w-4 shrink-0', props.className)}
    >
      <path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" />
    </svg>
  );
}

function IconClose(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M6 6l12 12M18 6L6 18" />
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

function IconInfo(props: IconProps) {
  return (
    <IconBase {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5M12 8h.01" />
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

function IconSpinner({ className, ...rest }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      focusable="false"
      className={cn('h-4 w-4 shrink-0 animate-spin', className)}
      {...rest}
    >
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

/* ========================================================================== */
/* KONSTANTA & TIPE LOKAL                                                     */
/* ========================================================================== */

const PRIMARY_BUTTON =
  'inline-flex items-center justify-center gap-2 rounded-lg bg-[#0F3D75] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#0B2E59] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3D75]/40 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60';

const SECONDARY_BUTTON =
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-800 shadow-sm transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3D75]/30 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50';

const TONE_BADGE: Record<HttpStatusTone, { badge: string; dot: string }> = {
  success: { badge: 'bg-emerald-50 text-emerald-700 ring-emerald-200', dot: 'bg-emerald-500' },
  warning: { badge: 'bg-amber-50 text-amber-800 ring-amber-200', dot: 'bg-amber-500' },
  error: { badge: 'bg-rose-50 text-rose-700 ring-rose-200', dot: 'bg-rose-500' },
  neutral: { badge: 'bg-slate-100 text-slate-600 ring-slate-200', dot: 'bg-slate-400' },
};

type KeyStatus = 'empty' | 'unverified' | 'verified' | 'rejected';

const KEY_STATUS_META: Record<KeyStatus, { label: string; className: string; title: string }> = {
  empty: {
    label: 'Belum diisi',
    className: 'bg-slate-100 text-slate-600',
    title: 'Tempel REST_API_KEY untuk menguji endpoint asli.',
  },
  unverified: {
    label: 'Belum diuji',
    className: 'bg-amber-50 text-amber-800',
    title: 'Jalankan simulasi request untuk memverifikasi kunci.',
  },
  verified: {
    label: 'Aktif',
    className: 'bg-emerald-50 text-emerald-700',
    title: 'Kunci diterima server pada request terakhir.',
  },
  rejected: {
    label: 'Ditolak',
    className: 'bg-rose-50 text-rose-700',
    title: 'Server menolak kunci ini (401/403).',
  },
};

interface SimulationResult {
  mode: 'live' | 'offline';
  path: string;
  url: string;
  status: number;
  statusText: string;
  latencyMs: number;
  body: unknown;
  contentType: string | null;
  receivedAt: string;
}

type ParamState = Record<GatewayEndpointId, string>;

function createDefaultParams(): ParamState {
  return {
    tenants: GATEWAY_ENDPOINTS.tenants.defaultParam ?? '',
    locations: GATEWAY_ENDPOINTS.locations.defaultParam ?? 'K-01',
    mapping: GATEWAY_ENDPOINTS.mapping.defaultParam ?? 'AST-04',
    utilities: GATEWAY_ENDPOINTS.utilities.defaultParam ?? 'K-01',
  };
}

const PLACEHOLDER_JSON =
  '// Pilih endpoint lalu klik "Jalankan Simulasi Request API".\n// Respons JSON asli dari server akan tampil di sini.';

const noopSubscribe = () => () => {};

/** Origin browser tanpa risiko hydration mismatch. */
function useOrigin(): string {
  return useSyncExternalStore(
    noopSubscribe,
    () => window.location.origin,
    () => '',
  );
}

function generateCandidateKey(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return `sier_live_${Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')}`;
}

function formatTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '-';
  return new Intl.DateTimeFormat('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    timeZone: 'Asia/Jakarta',
  }).format(date);
}

/* ========================================================================== */
/* DIALOG ROTASI KEY                                                          */
/* ========================================================================== */

function RotateKeyDialog({ onClose }: { onClose: () => void }) {
  const titleId = useId();
  const descId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const [candidate] = useState(() => generateCandidateKey());
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    closeRef.current?.focus();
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

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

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
        className="flex max-h-[calc(100vh-2rem)] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-slate-200"
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-5">
          <div className="flex min-w-0 items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-50 text-amber-600 ring-1 ring-amber-200">
              <IconRotate className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h2 id={titleId} className="text-base font-semibold text-slate-900">
                Rotasi Production API Key
              </h2>
              <p id={descId} className="mt-1 text-sm leading-relaxed text-slate-500">
                Kunci produksi tidak diubah dari halaman ini. Rotasi dilakukan dengan mengganti nilai{' '}
                <code className="font-mono text-[13px] text-slate-800">REST_API_KEY</code> di Environment
                Variables, lalu melakukan redeploy.
              </p>
            </div>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            className="shrink-0 rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3D75]/30"
            aria-label="Tutup"
          >
            <IconClose className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5 text-sm">
          <div>
            <p className="mb-1.5 font-medium text-slate-800">Kunci kandidat baru</p>
            <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 py-1.5 pr-1.5 pl-3">
              <code className="min-w-0 flex-1 truncate font-mono text-xs text-slate-800" title={candidate}>
                {candidate}
              </code>
              <button
                type="button"
                onClick={() => {
                  void copyToClipboard(candidate).then((ok) => setCopied(ok));
                }}
                className={cn(
                  'inline-flex shrink-0 items-center gap-1.5 rounded-md border bg-white px-2.5 py-1.5 text-xs font-semibold transition',
                  copied
                    ? 'border-emerald-200 text-emerald-700'
                    : 'border-slate-200 text-slate-700 hover:bg-slate-50',
                )}
              >
                {copied ? <IconCheck className="h-3.5 w-3.5" /> : <IconCopy className="h-3.5 w-3.5" />}
                {copied ? 'Tersalin!' : 'Salin'}
              </button>
            </div>
            <p className="mt-1.5 text-xs text-slate-500">
              Dibuat acak di browser Anda dan tidak dikirim ke server mana pun.
            </p>
          </div>

          <div>
            <p className="mb-2 font-medium text-slate-800">Langkah rotasi</p>
            <ol className="space-y-2 text-slate-600">
              <li className="flex gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[11px] font-semibold text-slate-700">
                  1
                </span>
                <span>Salin kunci kandidat di atas.</span>
              </li>
              <li className="flex gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[11px] font-semibold text-slate-700">
                  2
                </span>
                <span>
                  Ganti nilai <code className="font-mono text-xs">REST_API_KEY</code> di file{' '}
                  <code className="font-mono text-xs">.env</code> lokal atau Vercel Environment Variables.
                </span>
              </li>
              <li className="flex gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[11px] font-semibold text-slate-700">
                  3
                </span>
                <span>
                  Redeploy aplikasi, beri tahu tim SIER-09, lalu tempel kunci baru di panel uji untuk memastikan
                  respons 200 OK.
                </span>
              </li>
            </ol>
          </div>

          <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs leading-relaxed text-amber-900">
            <IconWarning className="mt-px h-4 w-4 text-amber-600" />
            <p>
              Setelah redeploy, kunci lama langsung ditolak (401). Koordinasikan jadwal rotasi dengan pengelola
              Dashboard Kawasan SIER-09 agar integrasi tidak terputus.
            </p>
          </div>
        </div>

        <div className="flex justify-end border-t border-slate-200 bg-slate-50 px-6 py-4">
          <button type="button" onClick={onClose} className={SECONDARY_BUTTON}>
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}

/* ========================================================================== */
/* LAYAR 5 — TAB REST API GATEWAY                                             */
/* ========================================================================== */

export interface RestApiGatewayTabProps {
  /** Endpoint terpilih (mode terkontrol, mis. dari tombol cepat di Tab 1). */
  selectedEndpoint?: GatewayEndpointId;
  /** Dipanggil saat admin memilih kartu endpoint lain. */
  onSelectEndpoint?: (endpointId: GatewayEndpointId) => void;
  /** Endpoint awal untuk mode tidak terkontrol. */
  initialEndpoint?: GatewayEndpointId;
  /** Nilai awal kolom API Key (opsional). Jangan isi dari variabel NEXT_PUBLIC_*. */
  defaultApiKey?: string;
}

export default function RestApiGatewayTab({
  selectedEndpoint,
  onSelectEndpoint,
  initialEndpoint = 'locations',
  defaultApiKey = '',
}: RestApiGatewayTabProps) {
  const origin = useOrigin();
  const apiKeyInputId = useId();
  const offlineId = useId();

  /* ----- Kredensial ----- */
  const [apiKey, setApiKey] = useState(defaultApiKey);
  const [showKey, setShowKey] = useState(false);
  const [keyCopied, setKeyCopied] = useState(false);
  const [keyCheck, setKeyCheck] = useState<{ key: string; result: 'verified' | 'rejected' } | null>(null);
  const [rotateOpen, setRotateOpen] = useState(false);

  /* ----- Endpoint & simulasi ----- */
  const [internalSelected, setInternalSelected] = useState<GatewayEndpointId>(initialEndpoint);
  const selected = selectedEndpoint ?? internalSelected;
  const [params, setParams] = useState<ParamState>(() => createDefaultParams());
  const [offline, setOffline] = useState(false);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<SimulationResult | null>(null);
  const [jsonCopied, setJsonCopied] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const runCounterRef = useRef(0);

  useEffect(() => {
    return () => abortRef.current?.abort();
  }, []);

  useEffect(() => {
    if (!keyCopied) return;
    const timer = window.setTimeout(() => setKeyCopied(false), 1800);
    return () => window.clearTimeout(timer);
  }, [keyCopied]);

  useEffect(() => {
    if (!jsonCopied) return;
    const timer = window.setTimeout(() => setJsonCopied(false), 1800);
    return () => window.clearTimeout(timer);
  }, [jsonCopied]);

  const closeRotate = useCallback(() => setRotateOpen(false), []);

  const trimmedKey = apiKey.trim();
  const keyStatus: KeyStatus = !trimmedKey
    ? 'empty'
    : keyCheck && keyCheck.key === trimmedKey
      ? keyCheck.result
      : 'unverified';
  const keyMeta = KEY_STATUS_META[keyStatus];

  const selectedDef = GATEWAY_ENDPOINTS[selected];
  const selectedPath = selectedDef.buildPath(params[selected]);

  const selectEndpoint = (id: GatewayEndpointId) => {
    if (selectedEndpoint === undefined) setInternalSelected(id);
    onSelectEndpoint?.(id);
  };

  const updateParam = (id: GatewayEndpointId, value: string) => {
    setParams((prev) => ({ ...prev, [id]: value.toUpperCase().replace(/\s+/g, '') }));
  };

  const handleCopyKey = async () => {
    if (!trimmedKey) return;
    const ok = await copyToClipboard(trimmedKey);
    setKeyCopied(ok);
  };

  const handleRun = async () => {
    const def = GATEWAY_ENDPOINTS[selected];
    const param = params[selected];
    const path = def.buildPath(param);
    const runId = runCounterRef.current + 1;
    runCounterRef.current = runId;
    abortRef.current?.abort();
    setRunning(true);

    if (offline) {
      const started = performance.now();
      const sample = buildSampleResponse(selected, def.paramLabel ? param : null);
      const latency = Math.round(performance.now() - started);
      setResult({
        mode: 'offline',
        path,
        url: `${origin}${path}`,
        status: sample.status,
        statusText: getHttpStatusText(sample.status),
        latencyMs: latency,
        body: sample.body,
        contentType: 'application/json',
        receivedAt: new Date().toISOString(),
      });
      setRunning(false);
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    const response = await callGatewayEndpoint(path, apiKey, controller.signal);
    if (runId !== runCounterRef.current) return;

    setResult({
      mode: 'live',
      path,
      url: response.url,
      status: response.status,
      statusText: response.statusText,
      latencyMs: response.latencyMs,
      body: response.body,
      contentType: response.contentType,
      receivedAt: new Date().toISOString(),
    });

    const sentKey = apiKey.trim();
    if (sentKey) {
      if (response.status === 401 || response.status === 403) {
        setKeyCheck({ key: sentKey, result: 'rejected' });
      } else if (response.ok) {
        setKeyCheck({ key: sentKey, result: 'verified' });
      }
    }
    setRunning(false);
  };

  const jsonText = useMemo(() => {
    if (!result) return null;
    if (result.body === null || result.body === undefined) return null;
    return JSON.stringify(result.body, null, 2);
  }, [result]);

  const tokens = useMemo(() => (jsonText ? tokenizeJson(jsonText) : []), [jsonText]);

  const handleCopyJson = async () => {
    if (!jsonText) return;
    const ok = await copyToClipboard(jsonText);
    setJsonCopied(ok);
  };

  const statusTone: HttpStatusTone = result ? getHttpStatusTone(result.status) : 'neutral';
  const statusLabel = result
    ? result.status === 0
      ? 'Network Error'
      : `HTTP ${result.status} ${result.statusText}`
    : 'Belum ada request';
  const contentTypeLabel = result?.contentType?.split(';')[0]?.trim() || 'application/json';
  const addressUrl = result ? result.url : `${origin}${selectedPath}`;
  const isAuthRejected = result?.mode === 'live' && (result.status === 401 || result.status === 403);

  /* ========================================================================== */
  /* RENDER                                                                     */
  /* ========================================================================== */

  return (
    <>
      <div className="space-y-6">
        {/* ===== Kartu kredensial ===== */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <h2 className="text-lg font-semibold text-slate-900">
            Kredensial Integrasi Sistem Eksternal (Read-Only Access)
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Kredensial khusus untuk integrasi aplikasi SIER-09 dan sistem eksisting PT SIER tanpa eksposur data
            Keuangan atau SDM.
          </p>

          <div className="mt-5 grid grid-cols-1 gap-5 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:p-5 lg:grid-cols-[minmax(0,1fr)_auto]">
            {/* Kiri: API Key */}
            <div className="min-w-0">
              <label htmlFor={apiKeyInputId} className="mb-2 block text-sm font-medium text-slate-600">
                Production API Key (SIER-09 Dashboard)
              </label>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <div className="flex min-w-0 flex-1 items-center rounded-lg border border-slate-200 bg-white shadow-sm transition focus-within:border-[#0F3D75] focus-within:ring-2 focus-within:ring-[#0F3D75]/15">
                  <IconKey className="ml-3 h-4 w-4 text-slate-400" />
                  <input
                    id={apiKeyInputId}
                    type={showKey ? 'text' : 'password'}
                    value={apiKey}
                    onChange={(event) => setApiKey(event.target.value)}
                    placeholder="Tempel REST_API_KEY di sini"
                    autoComplete="off"
                    spellCheck={false}
                    className="min-w-0 flex-1 bg-transparent px-2.5 py-2.5 font-mono text-[13px] text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:outline-none"
                  />
                  <span
                    className={cn(
                      'mr-1 shrink-0 whitespace-nowrap rounded-md px-2 py-0.5 text-[11px] font-semibold',
                      keyMeta.className,
                    )}
                    title={keyMeta.title}
                  >
                    {keyMeta.label}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowKey((value) => !value)}
                    className="mr-1.5 shrink-0 rounded-md p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3D75]/30"
                    aria-label={showKey ? 'Sembunyikan API Key' : 'Tampilkan API Key'}
                    aria-pressed={showKey}
                  >
                    {showKey ? <IconEyeOff className="h-4 w-4" /> : <IconEye className="h-4 w-4" />}
                  </button>
                </div>
                <div className="flex shrink-0 gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopyKey()}
                    disabled={!trimmedKey}
                    className={cn(SECONDARY_BUTTON, 'flex-1 sm:flex-none', keyCopied && 'border-emerald-200 text-emerald-700')}
                  >
                    {keyCopied ? <IconCheck className="h-4 w-4" /> : <IconCopy className="h-4 w-4" />}
                    {keyCopied ? 'Tersalin!' : 'Salin Key'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setRotateOpen(true)}
                    className={cn(SECONDARY_BUTTON, 'flex-1 sm:flex-none')}
                  >
                    <IconRotate className="h-4 w-4" />
                    Rotasi Key
                  </button>
                </div>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-slate-500">
                Kunci hanya disimpan di memori tab ini dan dikirim sebagai header{' '}
                <code className="font-mono text-slate-700">x-api-key</code> saat simulasi berjalan.
              </p>
            </div>

            {/* Kanan: Kebijakan akses */}
            <div className="border-t border-slate-200 pt-4 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-6">
              <p className="mb-2 text-sm font-medium text-slate-600">Kebijakan Akses Gateway</p>
              <div className="flex flex-wrap gap-2 lg:flex-col lg:items-start">
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  HTTP GET Only (Read-Only)
                </span>
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700 ring-1 ring-inset ring-slate-200">
                  <IconLock className="h-3.5 w-3.5" />
                  Isolasi Keuangan/SDM: Terkunci
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* ===== Bagian bawah: tester ===== */}
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          {/* Kiri: pilih endpoint */}
          <section className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 xl:col-span-5">
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 className="text-lg font-semibold text-slate-900">Pilih Endpoint Uji Coba</h2>
              <span className="shrink-0 text-xs font-semibold text-slate-500">
                {GATEWAY_ORDER_TAB_TESTER.length} Endpoint Aktif
              </span>
            </div>

            <div className="space-y-3" role="radiogroup" aria-label="Endpoint uji coba">
              {GATEWAY_ORDER_TAB_TESTER.map((id) => {
                const def = GATEWAY_ENDPOINTS[id];
                const isSelected = id === selected;
                const param = params[id];
                const path = def.buildPath(param);
                const needsKavling = id === 'locations' || id === 'utilities';
                const paramOutOfStandard = needsKavling && param.length > 0 && !KAVLING_PATTERN.test(param);
                return (
                  <div
                    key={id}
                    className={cn(
                      'rounded-xl border transition',
                      isSelected
                        ? 'border-[#0F3D75] bg-blue-50/40 ring-1 ring-[#0F3D75]'
                        : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60',
                    )}
                  >
                    <button
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      onClick={() => selectEndpoint(id)}
                      className="block w-full rounded-xl px-4 py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3D75]/40"
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <span className="shrink-0 rounded-md bg-emerald-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200">
                          {def.method}
                        </span>
                        <span
                          className={cn(
                            'truncate font-mono text-[13px]',
                            isSelected ? 'font-semibold text-[#0F3D75]' : 'text-slate-800',
                          )}
                          title={path}
                        >
                          {path}
                        </span>
                      </span>
                      <span className="mt-1.5 block text-xs leading-relaxed text-slate-500">{def.description}</span>
                    </button>

                    {isSelected && def.paramLabel ? (
                      <div className="border-t border-[#0F3D75]/15 px-4 pt-2.5 pb-3">
                        <label className="flex items-center gap-2 text-xs text-slate-600">
                          <span className="shrink-0 font-medium">{def.paramLabel}</span>
                          <input
                            type="text"
                            value={param}
                            onChange={(event) => updateParam(id, event.target.value)}
                            placeholder={def.defaultParam ?? ''}
                            spellCheck={false}
                            autoComplete="off"
                            className="w-32 rounded-md border border-slate-200 bg-white px-2 py-1 font-mono text-xs text-slate-900 focus:border-[#0F3D75] focus:outline-none focus:ring-2 focus:ring-[#0F3D75]/15"
                          />
                          {param !== (def.defaultParam ?? '') ? (
                            <button
                              type="button"
                              onClick={() => updateParam(id, def.defaultParam ?? '')}
                              className="text-xs font-medium text-[#0F3D75] hover:underline"
                            >
                              Reset
                            </button>
                          ) : null}
                        </label>
                        {paramOutOfStandard ? (
                          <p className="mt-1.5 text-[11px] text-amber-700">
                            Di luar format baku K-01 s.d. K-99. Server kemungkinan menolak permintaan ini.
                          </p>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>

            <div className="mt-auto pt-5">
              <div className="mb-3 flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5">
                <label htmlFor={offlineId} className="min-w-0 text-xs text-slate-600">
                  <span className="block font-semibold text-slate-800">Gunakan Data Contoh Offline</span>
                  Pratinjau respons tanpa memanggil server.
                </label>
                <button
                  id={offlineId}
                  type="button"
                  role="switch"
                  aria-checked={offline}
                  onClick={() => setOffline((value) => !value)}
                  className={cn(
                    'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3D75]/40 focus-visible:ring-offset-2',
                    offline ? 'bg-[#0F3D75]' : 'bg-slate-300',
                  )}
                >
                  <span
                    className={cn(
                      'inline-block h-5 w-5 rounded-full bg-white shadow transition-transform',
                      offline ? 'translate-x-5' : 'translate-x-0.5',
                    )}
                  />
                </button>
              </div>

              {!offline && !trimmedKey ? (
                <p className="mb-3 flex items-start gap-1.5 text-xs leading-relaxed text-amber-800">
                  <IconInfo className="mt-px h-3.5 w-3.5 text-amber-600" />
                  API Key masih kosong, jadi server akan merespons 401 Unauthorized. Tempel REST_API_KEY atau
                  aktifkan data contoh offline.
                </p>
              ) : null}

              <button
                type="button"
                onClick={() => void handleRun()}
                disabled={running}
                className={cn(PRIMARY_BUTTON, 'w-full py-3')}
              >
                {running ? <IconSpinner className="h-4 w-4" /> : <IconPlay className="h-4 w-4" />}
                {running ? 'Mengirim request…' : 'Jalankan Simulasi Request API'}
              </button>
            </div>
          </section>

          {/* Kanan: respons */}
          <section className="flex min-w-0 flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 xl:col-span-7">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex min-w-0 flex-wrap items-center gap-2.5">
                <h2 className="text-lg font-semibold text-slate-900">Respons Server Langsung</h2>
                <span
                  className={cn(
                    'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset',
                    TONE_BADGE[statusTone].badge,
                  )}
                  aria-live="polite"
                >
                  {running ? (
                    <IconSpinner className="h-3 w-3" />
                  ) : (
                    <span className={cn('h-1.5 w-1.5 rounded-full', TONE_BADGE[statusTone].dot)} />
                  )}
                  {running ? 'Mengirim…' : statusLabel}
                </span>
                {result && !running ? (
                  <span className="font-mono text-xs text-slate-500">{result.latencyMs} ms</span>
                ) : null}
                {result?.mode === 'offline' && !running ? (
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                    Data contoh offline
                  </span>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => void handleCopyJson()}
                disabled={!jsonText}
                className={cn(
                  'inline-flex shrink-0 items-center gap-1.5 rounded-lg border bg-white px-3 py-1.5 text-xs font-semibold shadow-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3D75]/30 disabled:cursor-not-allowed disabled:opacity-50',
                  jsonCopied ? 'border-emerald-200 text-emerald-700' : 'border-slate-200 text-slate-800 hover:bg-slate-50',
                )}
              >
                {jsonCopied ? <IconCheck className="h-3.5 w-3.5" /> : <IconCopy className="h-3.5 w-3.5" />}
                {jsonCopied ? 'Tersalin!' : 'Salin JSON'}
              </button>
            </div>

            <div className="mb-3 flex min-w-0 items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
              <span className="shrink-0 rounded-md bg-emerald-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200">
                GET
              </span>
              <span className="min-w-0 flex-1 truncate font-mono text-xs text-slate-800" title={addressUrl}>
                {addressUrl}
              </span>
              <span className="hidden shrink-0 font-mono text-[11px] text-slate-500 sm:inline">
                {contentTypeLabel}
              </span>
            </div>

            <pre
              className={cn(
                'max-h-[440px] min-h-[280px] flex-1 overflow-auto rounded-xl bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-100 transition-opacity',
                running && 'opacity-60',
              )}
            >
              <code>
                {!result ? (
                  <span className="text-slate-500">{PLACEHOLDER_JSON}</span>
                ) : jsonText ? (
                  tokens.map((token, index) => (
                    <span key={index} className={JSON_TOKEN_CLASS[token.kind]}>
                      {token.text}
                    </span>
                  ))
                ) : (
                  <span className="text-slate-500">{'// Server tidak mengirim body respons.'}</span>
                )}
              </code>
            </pre>

            {isAuthRejected ? (
              <div className="mt-3 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs leading-relaxed text-rose-800">
                <IconWarning className="mt-px h-4 w-4 text-rose-600" />
                <p>
                  Server menolak kredensial. Tempel nilai <code className="font-mono">REST_API_KEY</code> yang
                  sama dengan konfigurasi server (.env lokal atau Vercel) ke kolom Production API Key, lalu jalankan
                  ulang.
                </p>
              </div>
            ) : result && result.status === 0 ? (
              <div className="mt-3 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs leading-relaxed text-rose-800">
                <IconWarning className="mt-px h-4 w-4 text-rose-600" />
                <p>Request tidak sampai ke server. Periksa apakah aplikasi berjalan dan rute /api/v1/* tersedia.</p>
              </div>
            ) : null}

            <p className="mt-3 flex items-start gap-1.5 text-xs text-slate-500">
              <IconShield className="mt-px h-3.5 w-3.5 text-slate-400" />
              {result
                ? `Diterima pukul ${formatTime(result.receivedAt)} WIB${
                    result.mode === 'live' ? ' dari server asli.' : ' dari data contoh (tanpa request jaringan).'
                  }`
                : 'Gateway hanya melayani GET. Kolom Keuangan & SDM tidak pernah disertakan dalam respons.'}
            </p>
          </section>
        </div>
      </div>

      {rotateOpen ? <RotateKeyDialog onClose={closeRotate} /> : null}
    </>
  );
}
